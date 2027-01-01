{
  const $ = (id) => document.getElementById(id);
  const deg = (n) => `${Math.round(n)}°`;
  const clock = (iso) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' }).replace('AM', 'a.m.').replace('PM', 'p.m.');
  const weekday = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' });

  function tick() {
    if (last && lastPeriod !== period()) load(); // it just turned 8 a.m. or midnight
  }

  // From Phosphor Icons, copyright (c) 2023 Phosphor Icons. The crossed fingers are from Fluent Emoji,
  // copyright (c) Microsoft Corporation, and drawn on a smaller grid. Both MIT License, see icons-license.txt.
  const icons = {
    bike: 'M164 80a28 28 0 1 0-28-28a28 28 0 0 0 28 28m0-40a12 12 0 1 1-12 12a12 12 0 0 1 12-12m36 96a40 40 0 1 0 40 40a40 40 0 0 0-40-40m0 64a24 24 0 1 1 24-24a24 24 0 0 1-24 24M56 136a40 40 0 1 0 40 40a40 40 0 0 0-40-40m0 64a24 24 0 1 1 24-24a24 24 0 0 1-24 24m136-80h-40a8 8 0 0 1-5.66-2.34L120 91.31L99.31 112l34.35 34.34A8 8 0 0 1 136 152v48a8 8 0 0 1-16 0v-44.69l-37.66-37.65a8 8 0 0 1 0-11.32l32-32a8 8 0 0 1 11.32 0L155.31 104H192a8 8 0 0 1 0 16',
    fingers: 'M26.75 16.675a20.2 20.2 0 0 0-2.061-7.906c-.075-.157-.148-.3-.222-.45q.26-.311.55-.594a3.74 3.74 0 0 0 1.241-3.183a4 4 0 0 0-1.542-2.8l-.085-.054a3.63 3.63 0 0 0-4.615.231c-.071-.054-.137-.124-.209-.174A4.07 4.07 0 0 0 17.819 1a3.43 3.43 0 0 0-2.123.561a3.72 3.72 0 0 0-1.8 2.71A4.97 4.97 0 0 0 14.9 7.562a3.58 3.58 0 0 0-2.794-.581c-.074.014-.145.035-.218.054a4 4 0 0 0-.449.148c-.075.03-.149.058-.221.093q-.24.116-.459.265c-.04.027-.083.047-.122.075q-.266.196-.494.434c-.047.048-.088.1-.133.151s-.1.111-.15.171c-.077-.035-.15-.076-.229-.107a4 4 0 0 0-.459-.133c-.078-.02-.151-.048-.23-.063A4 4 0 0 0 8.211 8a3.69 3.69 0 0 0-3.789 3.579v2.373c0 .093.008.184.016.275v1.49l.188 5.114l.001-.003A10.25 10.25 0 0 0 15.2 31c3.849 0 8.36-2.322 10.22-5.985c1.38-2.709 1.408-5.493 1.33-8.34m-7.722 1.737h-.39c-.206-.006-.639-.021-1.547-.055a1.87 1.87 0 0 1-1.518-1.551a1.78 1.78 0 0 1 .876-2.055c2.272-.932 5.762 0 6.83 1.427a6.82 6.82 0 0 1 .7 5.716a2.72 2.72 0 0 1-.855 1.5c-.407-.067-1.468-1.527-2.2-3.664l-.07-.158a1.96 1.96 0 0 0-1.826-1.16m-2.693-9.054A22 22 0 0 1 18.28 12c.078.131.13.234.188.344q-.343.008-.736.038q-.556.048-1.1.182v-1.678c0-.524-.102-1.042-.297-1.528m7.231-5.974l.085.054c.364.37.584.856.623 1.373a1.79 1.79 0 0 1-.634 1.464c-.062.058-.126.131-.188.194l-.089-.149a21 21 0 0 0-.439-.683c-.054-.08-.1-.142-.127-.185l-.021-.03q-.568-1.096-1.321-2.074a1.6 1.6 0 0 1 2.111.036M17.67 3c.365.042.713.18 1.007.4a8.4 8.4 0 0 1 2.373 3.03q.034.066.078.126v.007l.026.037l.106.154c.093.138.229.346.394.613q.672 1.096 1.221 2.257a20 20 0 0 1 1.631 4.93a7.7 7.7 0 0 0-3.778-1.92A6.4 6.4 0 0 0 20 10.971A27.3 27.3 0 0 0 17.214 7.3c-1.2-1.381-1.39-2.287-1.333-2.8a1.73 1.73 0 0 1 .892-1.243c.262-.184.578-.275.897-.257m-3.042 7.889v2.761c-.492.47-.84 1.07-1.006 1.731a1.66 1.66 0 0 1-.808.231a1.81 1.81 0 0 1-1.59-1.043a3 3 0 0 1-.224-.991c0-.593.017-1.145.033-1.647c.013-.439.026-.842.026-1.2q0-.253.051-.5c.012-.035.019-.072.032-.106a2 2 0 0 1 .321-.544q.138-.173.313-.307c.016-.012.029-.028.045-.039a1.8 1.8 0 0 1 .528-.25q.227-.071.465-.076a1.9 1.9 0 0 1 1.814 1.977zm-8.206.693A1.693 1.693 0 0 1 8.211 10q.186 0 .369.035c.04.007.076.021.115.031q.114.026.224.065q.063.027.123.058l.024.012a4 4 0 0 0-.066.685v2.743c0 .029.008.056.008.085c.026.502.127.998.3 1.47a1.9 1.9 0 0 1-1.1.347a1.693 1.693 0 0 1-1.789-1.579zM15.2 29a8.254 8.254 0 0 1-8.579-8.243l-.133-3.635a3.89 3.89 0 0 0 4.023-.333a3.55 3.55 0 0 0 3.182.7a4.16 4.16 0 0 0 1.407 2.134a7.9 7.9 0 0 0-2.756 1.739a1.002 1.002 0 0 0 1.433 1.4a6.7 6.7 0 0 1 2.844-1.549a9.8 9.8 0 0 1 2.559-.408c.536 1.433 1.818 4.275 3.614 4.567A10.35 10.35 0 0 1 15.2 29',
    rain: 'm158.66 196.44l-32 48a8 8 0 1 1-13.32-8.88l32-48a8 8 0 0 1 13.32 8.88M232 92a76.08 76.08 0 0 1-76 76h-23.72l-29.62 44.44a8 8 0 1 1-13.32-8.88L113.05 168H76a52 52 0 0 1 0-104a53 53 0 0 1 8.92.76A76.08 76.08 0 0 1 232 92m-16 0a60.06 60.06 0 0 0-120-3.54a8 8 0 0 1-16-.92q.21-3.66.77-7.23A38 38 0 0 0 76 80a36 36 0 0 0 0 72h80a60.07 60.07 0 0 0 60-60',
    wind: 'M184 184a32 32 0 0 1-32 32c-13.7 0-26.95-8.93-31.5-21.22a8 8 0 0 1 15-5.56C137.74 195.27 145 200 152 200a16 16 0 0 0 0-32H40a8 8 0 0 1 0-16h112a32 32 0 0 1 32 32m-64-80a32 32 0 0 0 0-64c-13.7 0-26.95 8.93-31.5 21.22a8 8 0 0 0 15 5.56C105.74 60.73 113 56 120 56a16 16 0 0 1 0 32H24a8 8 0 0 0 0 16Zm88-32c-13.7 0-26.95 8.93-31.5 21.22a8 8 0 0 0 15 5.56C193.74 92.73 201 88 208 88a16 16 0 0 1 0 32H32a8 8 0 0 0 0 16h176a32 32 0 0 0 0-64',
  };

  function words(s) {
    if (s.state === 'on') return ['Tonight we ride', 'Meet up at Duboce Park, 7:30 p.m.\nRoll out at 8 p.m.'];
    // Same reason as the background. Wind counts as cold.
    if (s.state === 'off') return ['Not tonight', sky(s) === 'rain' ? 'It’s too rainy.' : 'It’s too cold.'];
    if (s.state === 'error') return ['Uh-oh', 'The weather service is down, so there’s no ride tonight.'];
    return ['Will we ride?', 'We’ll let you know at 8\u00a0a.m.'];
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
      }
    }

    $('when').hidden = s.state === 'on';
    showRsvp(s);
    showTexts(s);
    $('when').textContent = waiting ? 'What’s the forecast?' : 'When is the next ride?';
    $('warm').textContent = `Tomorrow’s low is ${s.minLow}° or warmer (a high low)`;
    $('calm').textContent = `Steady wind of ${s.maxWind} mph or less`;

    // A note only appears when it's warm enough. Rain outranks wind.
    const note = (n, tonight) => {
      if (n.problems.includes('low')) return null;
      if (n.problems.includes('rain')) return ['rain', 'Rainy'];
      if (n.problems.includes('wind')) return ['wind', 'Windy'];
      if (tonight && s.state === 'error') return null; // too late for tonight
      return tonight && s.state === 'on' ? ['bike', 'We are riding!'] : ['fingers', '<a href="#what">High Low</a> possible'];
    };
    // Bars run from 34° to 66°, which puts the 58° line three quarters of the way across.
    const across = (t) => `${Math.max(3, Math.min(100, ((t - 34) / 32) * 100))}%`;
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
      // Phones show "Thu", to leave more room for the bar.
      const name = tonight ? 'Tonight' : weekday(n.date);
      row.querySelector('.day b').innerHTML = tonight ? name : `${name.slice(0, 3)}<span>${name.slice(3)}</span>`;
      // The straight part of the bar ends at the temperature; the rounded end goes past it.
      row.querySelector('.track i').style.width = `calc(${across(n.low)} + var(--cap))`;
      row.querySelector('.temps').textContent = deg(n.low);
      if (text) row.querySelector('.track').insertAdjacentHTML('beforeend', `<span class="note"><svg viewBox="0 0 ${text[0] === 'fingers' ? '32 32' : '256 256'}" aria-hidden="true"><path d="${icons[text[0]]}"></path></svg> <span>${text[1]}</span></span>`);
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

  function showRsvp(s) {
    $('rsvp').hidden = s.state !== 'on';
    $('imgoing').classList.toggle('yes', s.imGoing);
    $('going').textContent = !s.going ? 'Be the first to say you’re in.' : s.going === 1 ? '1 person is going' : `${s.going.toLocaleString('en-US')} people are going`;
  }

  // Hidden until texts are set up. The link opens a text with JOIN RIDE already typed.
  function showTexts({ textNumber }) {
    $('texts').hidden = !textNumber;
    if (!textNumber) return;
    $('textlink').href = `sms:${textNumber}?&body=JOIN%20RIDE`; // iPhones need the &, Android needs the ?
    $('textlink').textContent = textNumber.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1)\u00a0$2-$3');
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
    $('rsvp').hidden = true;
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

  // Press once to RSVP, again to take it back.
  let saving = false;
  $('imgoing').addEventListener('click', async () => {
    if (saving || !last) return;
    saving = true;
    $('rsvperror').textContent = '';
    const going = !$('imgoing').classList.contains('yes');
    try {
      if (!window.previewRsvp?.(going)) {
        const r = await fetch('/api/rsvp', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ going }), signal: AbortSignal.timeout(15_000),
        });
        if (r.status === 409) load(); // the ride isn't on anymore, probably because it's past midnight
        if (!r.ok) throw new Error(r.status);
        const { going: count, imGoing } = await r.json();
        newest++; // a status check from before the press would undo it
        if (last) Object.assign(last, { going: count, imGoing });
      }
      if (last) render();
    } catch {
      $('rsvperror').textContent = 'That didn’t go through. Try again.';
    }
    saving = false;
  });

  $('subscribe').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const button = form.querySelector('button');
    const say = (text) => { $('subscribed').textContent = text; };
    const captcha = window.turnstile?.getResponse(); // it's below the cards, outside the form, because it can be wider than a card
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
        $('fields').remove();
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
