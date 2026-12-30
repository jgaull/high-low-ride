{
  const $ = (id) => document.getElementById(id);
  const deg = (n) => `${Math.round(n)}°`;
  const clock = (iso) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' }).replace('AM', 'a.m.').replace('PM', 'p.m.');
  const weekday = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' });

  // Milliseconds until the next 8 a.m. in San Francisco. The second pass corrects for a clock change overnight.
  const untilEight = () => {
    const now = Date.now();
    const past = (t) => {
      const [h, m, sec] = new Date(t).toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles' }).split(':').map(Number);
      return ((h - 8) * 60 + m) * 60_000 + sec * 1000;
    };
    const guess = now - past(now);
    return guess - past(guess) - now;
  };
  let callAt = null; // only the preview switch sets this
  function countdown() {
    const left = Math.max(1, Math.ceil((callAt ? callAt - Date.now() : untilEight()) / 60_000));
    const some = (n, unit) => n && `${n} ${unit}${n === 1 ? '' : 's'}`;
    return [some(Math.floor(left / 60), 'hour'), some(left % 60, 'minute')].filter(Boolean).join(' and ');
  }
  function tick() {
    if (last && lastPeriod !== period()) load(); // it just turned 8 a.m. or midnight
    const el = $('countdown');
    if (el && el.textContent !== countdown()) el.textContent = countdown();
  }

  function words(s) {
    if (s.state === 'on') return ['Tonight we ride', 'Meet up at Duboce Park, 7:30 p.m.\nRoll out at 8 p.m.'];
    if (s.state === 'off') return ['Not tonight', 'There’s no High Low ride tonight.'];
    if (s.state === 'error') return ['Uh-oh', 'The weather service is down, so there’s no ride tonight.'];
    return ['Will we ride?', `We’ll let you know in ${countdown()}, at 8\u00a0a.m.`];
  }

  // While we wait, or when there's no ride, the background shows tonight's forecast: the ride hours' rain and
  // wind, and tomorrow's low. Rain outranks the rest. Without a full forecast, waiting looks nice and no ride looks foggy.
  function sky(s) {
    if (s.state === 'on') return 'sunset';
    if (s.state === 'error') return 'fire';
    if (s.tonight?.problems.includes('rain')) return 'rain';
    return s.state === 'off' || s.tonight?.problems.length ? 'fog' : 'dawn';
  }

  function paint(s) {
    document.body.dataset.state = s.state;
    document.body.dataset.sky = sky(s);
    // Browsers that use theme-color for their top bar get the top of the sky too.
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--sky1').trim();
  }

  function show(s) {
    paint(s);
    callAt = s.callAt;
    tick();
    const waiting = s.state === 'pending';
    const [head, detail] = words(s);
    if ($('headline').textContent !== head) $('headline').textContent = head;
    if ($('detail').textContent !== detail) {
      $('detail').textContent = detail;
      if (s.state === 'on') {
        // Same map link as the Meet card.
        const link = $('spot').cloneNode(true);
        link.removeAttribute('id');
        const [before, after] = detail.split(link.textContent);
        $('detail').replaceChildren(before, link, after);
      } else if (waiting) {
        // Screen readers can read the countdown, but don't announce it every minute.
        const time = document.createElement('span');
        time.id = 'countdown';
        time.setAttribute('role', 'timer');
        time.setAttribute('aria-live', 'off');
        time.textContent = countdown();
        const [before, after] = detail.split(time.textContent);
        $('detail').replaceChildren(before, time, after);
      }
    }

    $('when').hidden = s.state === 'on';
    $('when').textContent = waiting ? 'What’s the forecast?' : 'When is the next ride?';
    $('warm').textContent = `Tomorrow’s low is ${s.minLow}° or warmer (a high low)`;
    $('calm').textContent = `Steady wind of ${s.maxWind} mph or less`;

    // A note only appears when it's warm enough. Rain outranks wind.
    const note = (n, tonight) => {
      if (n.problems.includes('low')) return null;
      if (n.problems.includes('rain')) return ['🌧️', 'Rainy'];
      if (n.problems.includes('wind')) return ['💨', 'Windy'];
      if (tonight && s.state === 'error') return null; // too late for tonight
      return tonight && s.state === 'on' ? ['🚴', 'We are riding!'] : ['🤞', '<a href="#what">High Low</a> possible'];
    };
    // Bars run from 40° to 70°.
    const across = (t) => `${Math.max(3, Math.min(100, ((t - 40) / 30) * 100))}%`;
    const make = (cls, html) => {
      const row = document.createElement('div');
      row.className = cls;
      row.style.setProperty('--low', across(s.minLow));
      row.innerHTML = html;
      return row;
    };
    const rows = s.outlook.flatMap((n, i) => {
      const tonight = i === 0 && n.date === s.date;
      const text = note(n, tonight);
      const row = make(`night${n.problems.length ? '' : ' yes'}`, '<div class="day"><b></b></div><div class="track"><i></i></div><b class="temps"></b>');
      row.querySelector('.day b').textContent = tonight ? 'Tonight' : weekday(n.date);
      // The straight part of the bar ends at the temperature; the round cap goes past it.
      row.querySelector('.track i').style.width = `calc(${across(n.low)} + var(--cap))`;
      row.querySelector('.temps').textContent = deg(n.low);
      if (text) row.querySelector('.day').insertAdjacentHTML('beforeend', `<span><i aria-hidden="true">${text[0]}</i> ${text[1]}</span>`);
      if (i) return [row];
      const scale = make('night scale', `<div></div><div class="track"><span>${s.minLow}°</span></div>`);
      return [scale, row];
    });
    // Only redraw when something changed, so a refresh can't pull a link out from under someone.
    const same = rows.map((r) => r.outerHTML).join('') === $('outlook').innerHTML;
    if (rows.length && !same) $('outlook').replaceChildren(...rows);
    else if (!rows.length) $('outlook').textContent = 'No forecast yet. Check back soon.';
    const checkedOn = s.forecastAt && new Date(s.forecastAt).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
    $('updated').textContent = s.forecastAt ? `Forecast from the National Weather Service and Open-Meteo, checked ${checkedOn === s.date ? '' : `${weekday(checkedOn)} `}at ${clock(s.forecastAt)}` : '';
  }

  // An answer is only good until the next 8 a.m. or midnight in San Francisco. A phone can keep the page
  // asleep past either one, so an expired answer is taken down until a new one arrives.
  const period = () => {
    const [date, hour] = new Date().toLocaleString('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).split(', ');
    return `${date} ${Number(hour) < 8 ? 'before' : 'after'}`;
  };
  let last = null;
  let lastPeriod = null;
  let newest = 0;
  const render = () => show(window.previewStatus?.(last) ?? last);
  function expire() {
    if (!last || lastPeriod === period()) return;
    last = null;
    paint({ state: 'pending' });
    $('headline').textContent = 'Is it warm enough?';
    $('detail').textContent = 'Checking the forecast for Duboce Park.';
    $('when').hidden = true;
    $('outlook').textContent = 'Loading the forecast.';
    $('updated').textContent = '';
  }
  async function load() {
    expire();
    const mine = ++newest;
    const asked = period();
    try {
      const r = await fetch('/api/status', { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(r.status);
      const s = await r.json();
      if (mine !== newest) return; // a later check has taken over
      if (asked !== period()) return load(); // 8 a.m. or midnight passed while waiting
      last = s;
      lastPeriod = asked;
      render();
    } catch {
      if (last || mine !== newest) return;
      $('headline').textContent = 'Can’t tell yet';
      $('detail').textContent = 'We couldn’t load today’s call. Check your connection and try again.';
      $('outlook').textContent = 'The forecast didn’t load.';
    }
  }
  document.addEventListener('previewchange', () => last && render());
  load();
  setInterval(() => { if (!document.hidden) load(); }, 60_000);
  setInterval(tick, 1000);
  window.addEventListener('pageshow', (e) => { if (e.persisted) load(); }); // back button
  window.addEventListener('online', load);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  $('subscribe').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const button = form.querySelector('button');
    const say = (text) => { $('subscribed').textContent = text; };
    const captcha = new FormData(form).get('cf-turnstile-response');
    if (!captcha) return say('Still checking that you’re not a robot. Try again in a few seconds.');
    button.disabled = true;
    say('Signing you up.');
    try {
      const r = await fetch('/api/subscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: form.email.value, captcha }),
      });
      if (r.ok) {
        // Only the message stays, so it's clear there's nothing left to fill in.
        window.turnstile?.remove();
        form.replaceChildren($('subscribed'));
        return say('Check your inbox and confirm your address. If it’s not there, look in spam.');
      }
      say(r.status === 400 ? 'That email address doesn’t look right.'
        : r.status === 403 ? 'We couldn’t check that you’re not a robot. Try again.'
        : 'That didn’t go through. Try again in a few minutes.');
    } catch {
      say('That didn’t go through. Check your connection and try again.');
    }
    window.turnstile?.reset(); // each check only works once
    button.disabled = false;
  });

  // From stations/compare.py, the (58, 8) column: 2016-2025 nights that pass the temperature, rain and wind rules, by month of the ride.
  const years = 10;
  const months = [['Jan', 0], ['Feb', 0], ['Mar', 0], ['Apr', 5], ['May', 0], ['Jun', 3], ['Jul', 1], ['Aug', 11], ['Sep', 51], ['Oct', 38], ['Nov', 10], ['Dec', 0]];
  $('months').innerHTML = `<div class="bars">${
    months.map(([m, n]) => `<div>${n ? (n / years).toFixed(1) : 0}<i style="height:${(n / 51) * 74}%${n ? "" : ";min-height:0"}"></i>${m}</div>`).join('')}</div>`;
}
