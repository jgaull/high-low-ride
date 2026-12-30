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
  // Without wind the night stays incomplete, so it can't be used for the call.
  return addWind(longer, wind?.hourly ?? { time: [], wind_speed_10m: [] });
}

const readForecast = async (db) => {
  const saved = await db.prepare('SELECT * FROM forecast WHERE id = 1').first();
  return { nights: saved ? JSON.parse(saved.nights) : {}, fetchedAt: saved?.fetched_at ?? null };
};

// A night we can make a call on: every number is there and it was fetched recently enough.
const usable = (night, fetchedAt, now) => complete(night) && now - new Date(night.at ?? fetchedAt) < RIDE.trustHours * 3600000;

// Makes the day's call from the last forecast fetched before 8 a.m. Without a usable one there's no call and
// no ride that day, even if a forecast comes in later. Safe to run any number of times.
async function decide(db, now) {
  const { date, hour } = localTime(now);
  if (hour < RIDE.decideHour) return;
  const { nights, fetchedAt } = await readForecast(db);
  const night = nights[date];
  if (!usable(night, fetchedAt, now)) return;
  const fetched = localTime(new Date(night.at ?? fetchedAt));
  if (fetched.date === date && fetched.hour >= RIDE.decideHour) return;

  // The first decision of the day wins; every later one is ignored.
  await db.prepare(
    'INSERT INTO decisions (date, ride, low_f, rain_pct, wind_mph, decided_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(date) DO NOTHING',
  ).bind(date, problems(night).length ? 0 : 1, night.low, night.rain, night.wind, now.toISOString()).run();
}

// Keeps the 8 a.m. forecast for every night ahead, even on days without enough of one to make the call.
// Like the call, it only uses forecasts from before 8, and the first save of the day wins.
async function remember(db, now) {
  const { date, hour } = localTime(now);
  if (hour < RIDE.decideHour) return;
  const { nights, fetchedAt } = await readForecast(db);
  const rows = Object.entries(nights).flatMap(([night, { low = null, rain = null, wind = null, at = fetchedAt }]) => {
    const fetched = localTime(new Date(at));
    const late = fetched.date === date && fetched.hour >= RIDE.decideHour;
    const stale = now - new Date(at) >= RIDE.trustHours * 3600000;
    const empty = low == null && rain == null && wind == null;
    return night < date || late || stale || empty ? [] : [{ night, low, rain, wind, at }];
  });
  if (!rows.length) return;
  await db.prepare(
    `INSERT INTO forecast_history (date, night, low_f, rain_pct, wind_mph, fetched_at)
     SELECT ?, value->>'night', value->>'low', value->>'rain', value->>'wind', value->>'at' FROM json_each(?) WHERE true
     ON CONFLICT(date, night) DO NOTHING`,
  ).bind(date, JSON.stringify(rows)).run();
}

// Runs every 10 minutes. Safe to run any number of times.
export async function tick(db, now = new Date(), getNights = fetchNights) {
  await decide(db, now); // before fetching, because a forecast from after 8 can't make the call
  // Also before fetching, for the same reason. A failure here must never stop the forecast or the emails.
  await remember(db, now).catch((e) => console.error('Saving the forecast history failed, so today’s may be missing:', e.message));
  try {
    const nights = await getNights();
    for (const [date, night] of Object.entries(nights)) if (complete(night)) nights[date] = { ...night, at: now.toISOString() };
    // If part of the new forecast is missing, a recent complete one for the same night is better.
    const old = await readForecast(db);
    for (const [date, night] of Object.entries(old.nights)) {
      if (date >= localTime(now).date && !complete(nights[date]) && usable(night, old.fetchedAt, now)) nights[date] = { ...night, at: night.at ?? old.fetchedAt };
    }
    await db.prepare(
      'INSERT INTO forecast (id, nights, fetched_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET nights = excluded.nights, fetched_at = excluded.fetched_at',
    ).bind(JSON.stringify(nights), now.toISOString()).run();
  } catch (e) {
    console.error('Forecast failed, will retry:', e.message);
  }
}

export async function status(db, now = new Date()) {
  const { date, hour } = localTime(now);
  const find = () => db.prepare('SELECT * FROM decisions WHERE date = ?').bind(date).first();
  let decision = await find();
  if (!decision && hour >= RIDE.decideHour) {
    // The first visitor after 8 can get here before the next tick, so make the call now.
    await decide(db, now);
    decision = await find();
  }
  const { nights, fetchedAt } = await readForecast(db);
  if (decision) nights[date] = { low: decision.low_f, rain: decision.rain_pct, wind: decision.wind_mph };
  const outlook = [];
  for (let i = 0; i < 8; i++) {
    const d = addDays(date, i);
    const { low, rain, wind } = nights[d] ?? {};
    if (low != null) outlook.push({ date: d, low, rain, wind, problems: problems(nights[d]) });
  }
  return {
    date,
    // 'error' means there was no forecast to make the call with at 8. It lasts until midnight, with no ride.
    state: decision ? (decision.ride ? 'on' : 'off') : hour < RIDE.decideHour ? 'pending' : 'error',
    tonight: complete(nights[date]) ? outlook[0] : null,
    minLow: RIDE.minLowF,
    maxWind: RIDE.maxWindMph,
    maxRain: RIDE.maxRainPct,
    decidedAt: decision?.decided_at ?? null,
    forecastAt: fetchedAt,
    outlook,
  };
}
