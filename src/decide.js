import { RIDE } from './config.js';

export function localTime(now) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: RIDE.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

export function addDays(date, n) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Hourly NWS periods -> { '2026-09-04': { low, rain }, ... }, keyed by the evening of the ride.
// low is the next day's low; rain is the worst hour while we're riding.
export function nightsFrom(periods) {
  const days = {};
  for (const p of periods) {
    const f = p.temperatureUnit === 'C' ? p.temperature * 1.8 + 32 : p.temperature;
    (days[p.startTime.slice(0, 10)] ??= {})[Number(p.startTime.slice(11, 13))] = { f, rain: p.probabilityOfPrecipitation?.value };
  }
  const nights = {};
  for (const [date, hours] of Object.entries(days)) {
    const next = Object.values(days[addDays(date, 1)] ?? {}).map((h) => h.f).filter(Number.isFinite);
    const evening = RIDE.rideHours.map((h) => hours[h]);
    const worst = (key) => (evening.every((h) => Number.isFinite(h?.[key])) ? Math.max(...evening.map((h) => h[key])) : null);
    nights[date] = { low: next.length >= 23 ? Math.min(...next) : null, rain: worst('rain') };
  }
  return nights;
}

// The hourly forecast stops about six nights out. NWS's raw grid goes further, so it fills in the
// last nights of the outlook. It never touches tonight or tomorrow, so it can't affect a call.
export function extend(nights, grid) {
  const first = Object.keys(nights).sort()[0];
  const each = (layer, use) => {
    for (const { validTime, value } of grid[layer]?.values ?? []) {
      if (value == null) continue;
      const [start, span] = validTime.split('/');
      const [, days = 0, hours = 0] = span.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/);
      use(new Date(start), Number(days) * 24 + Number(hours), value);
    }
  };
  const extra = {};
  // Each minimum starts on the evening of the ride and runs to the next morning.
  each('minTemperature', (start, hours, c) => {
    const at = localTime(start);
    if (hours >= 10 && at.hour >= 16) (extra[at.date] ??= {}).low = Math.round(c * 1.8 + 32);
  });
  const evenings = (layer, key, convert) => each(layer, (start, hours, value) => {
    for (let h = 0; h < hours; h++) {
      const at = localTime(new Date(start.getTime() + h * 3600000));
      if (RIDE.rideHours.includes(at.hour)) (extra[at.date] ??= {})[key] = Math.max(extra[at.date][key] ?? 0, convert(value));
    }
  });
  evenings('probabilityOfPrecipitation', 'rain', (v) => v);
  const out = { ...nights };
  for (const [date, more] of Object.entries(extra)) {
    if (date <= addDays(first, 1)) continue;
    const have = out[date] ?? {};
    out[date] = { low: have.low ?? more.low ?? null, rain: have.rain ?? more.rain ?? null };
  }
  return out;
}

// Wind comes from the same NOAA model the limits were tested against (see stations/fogwind.py). The Weather
// Service's own wind numbers can run differently, and at 8 mph a small difference matters.
export function addWind(nights, hourly) {
  const speeds = {};
  hourly.time.forEach((t, i) => {
    if (RIDE.rideHours.includes(Number(t.slice(11, 13)))) (speeds[t.slice(0, 10)] ??= []).push(hourly.wind_speed_10m[i]);
  });
  const worst = (v) => (v?.length === RIDE.rideHours.length && v.every(Number.isFinite) ? Math.max(...v) : null);
  return Object.fromEntries(Object.entries(nights).map(([date, n]) => [date, { ...n, wind: worst(speeds[date]) }]));
}

export const complete = (n) => n != null && n.low != null && n.rain != null && n.wind != null;

// What rules a night out. An empty list means we ride.
export function problems(night) {
  return [
    night.low < RIDE.minLowF && 'low',
    night.rain > RIDE.maxRainPct && 'rain',
    night.wind > RIDE.maxWindMph && 'wind',
  ].filter(Boolean);
}

export async function fetchNights() {
  const get = async (url) => {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'high-low-ride', Accept: 'application/geo+json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
    return r.json();
  };
  const windUrl = `https://api.open-meteo.com/v1/forecast?latitude=${RIDE.lat}&longitude=${RIDE.lon}&hourly=wind_speed_10m&wind_speed_unit=mph&timezone=${RIDE.timeZone}&forecast_days=9&models=gfs_seamless`;
  const point = await get(`https://api.weather.gov/points/${RIDE.lat},${RIDE.lon}`);
  const [hourly, grid, wind] = await Promise.all([
    get(point.properties.forecastHourly),
    get(point.properties.forecastGridData).catch(() => null), // nice to have, never required
    get(windUrl).catch((e) => (console.error('Wind forecast failed, will retry:', e.message), null)),
  ]);
  const nights = nightsFrom(hourly.properties.periods);
  const longer = grid ? extend(nights, grid.properties) : nights;
  // Without wind the night stays incomplete, so the call waits and tries again.
  return addWind(longer, wind?.hourly ?? { time: [], wind_speed_10m: [] });
}

// Runs every 10 minutes. Safe to run any number of times.
export async function tick(db, now = new Date(), getNights = fetchNights) {
  const { date, hour } = localTime(now);
  let nights = null;
  try {
    nights = await getNights();
    await db.prepare(
      'INSERT INTO forecast (id, nights, fetched_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET nights = excluded.nights, fetched_at = excluded.fetched_at',
    ).bind(JSON.stringify(nights), now.toISOString()).run();
  } catch (e) {
    console.error('Forecast failed, will retry:', e.message);
  }

  if (hour < RIDE.decideHour) return;
  const night = nights?.[date];
  if (!complete(night) && hour < RIDE.giveUpHour) return;
  const ride = complete(night) && problems(night).length === 0;

  // The first decision of the day wins; every later one is ignored.
  await db.prepare(
    'INSERT INTO decisions (date, ride, low_f, rain_pct, wind_mph, decided_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(date) DO NOTHING',
  ).bind(date, ride ? 1 : 0, night?.low ?? null, night?.rain ?? null, night?.wind ?? null, now.toISOString()).run();
}

export async function status(db, now = new Date()) {
  const { date, hour } = localTime(now);
  const decision = await db.prepare('SELECT * FROM decisions WHERE date = ?').bind(date).first();
  const saved = await db.prepare('SELECT * FROM forecast WHERE id = 1').first();
  const nights = saved ? JSON.parse(saved.nights) : {};
  if (decision) nights[date] = { low: decision.low_f, rain: decision.rain_pct, wind: decision.wind_mph };
  const outlook = [];
  for (let i = 0; i < 8; i++) {
    const d = addDays(date, i);
    if (nights[d]?.low != null) outlook.push({ date: d, ...nights[d], problems: problems(nights[d]) });
  }
  return {
    date,
    state: decision ? (decision.ride ? 'on' : 'off') : 'pending',
    late: !decision && hour >= RIDE.decideHour,
    tonight: complete(nights[date]) ? outlook[0] : null,
    minLow: RIDE.minLowF,
    maxWind: RIDE.maxWindMph,
    maxRain: RIDE.maxRainPct,
    decidedAt: decision?.decided_at ?? null,
    forecastAt: saved?.fetched_at ?? null,
    outlook,
  };
}
