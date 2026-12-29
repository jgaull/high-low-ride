{
  const $ = (id) => document.getElementById(id);
  const deg = (n) => `${Math.round(n)}°`;
  const clock = (iso) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' }).replace('AM', 'a.m.').replace('PM', 'p.m.');
  const weekday = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' });

  // What's wrong with a night, in plain words: "the low is only 47°", "there's a 52% chance of rain".
  const and = (list) => (list.length < 3 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
  const faults = (n) => and(n.problems.map((p) => ({
    low: `the low is only ${deg(n.low)}`,
    rain: `there’s a ${Math.round(n.rain)}% chance of rain`,
    wind: 'it’s too windy',
  })[p]));

  function words(s) {
    const n = s.tonight;
    if (s.state === 'on') return ['Tonight we ride', 'Meet up at Duboce Park, 7:30 p.m.\nRoll out at 8 p.m.'];
    if (s.state === 'off') return ['Not tonight', 'There’s no High Low ride tonight.'];
    if (s.late) return ['Hang tight', 'The weather service is slow this morning. We’ll make the call as soon as it answers, by noon at the latest.'];
    return ['We’ll know at 8 a.m.', !n ? 'The forecast hasn’t come in yet.' : n.problems.length ? `Right now it doesn’t look good: ${faults(n)}.` : `Right now it looks like a ride, with a low of ${deg(n.low)}.`];
  }

  function show(s) {
    document.body.dataset.state = s.state;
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
    $('warm').textContent = `Tomorrow’s low is ${s.minLow}° or warmer (a High Low)`;
    $('calm').textContent = `Steady wind of ${s.maxWind} mph or less`;

    // A note only appears when it's warm enough. Rain outranks wind.
    const note = (n, tonight) => {
      if (n.problems.includes('low')) return null;
      if (n.problems.includes('rain')) return ['🌧️', 'Rainy'];
      if (n.problems.includes('wind')) return ['💨', 'Windy'];
      return tonight && s.state === 'on' ? ['🚴', 'We’re riding'] : ['🤞', 'High Low possible'];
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
    if (rows.length) $('outlook').replaceChildren(...rows);
    else $('outlook').textContent = 'No forecast yet. Check back soon.';
    $('updated').textContent = s.forecastAt ? `Forecast from the National Weather Service and Open-Meteo, checked at ${clock(s.forecastAt)}` : '';
  }

  let last = null;
  const render = () => show(window.previewStatus?.(last) ?? last);
  async function load() {
    try {
      const r = await fetch('/api/status');
      if (!r.ok) throw new Error(r.status);
      last = await r.json();
      render();
    } catch {
      if (last) return;
      $('headline').textContent = 'Can’t tell yet';
      $('detail').textContent = 'We couldn’t load today’s call. Check your connection and try again.';
      $('outlook').textContent = 'The forecast didn’t load.';
    }
  }
  document.addEventListener('previewchange', () => last && render());
  load();
  setInterval(load, 300_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  // From stations/compare.py, the (58, 8) column: 2016-2025 nights that pass the temperature, rain and wind rules, by month of the ride.
  const years = 10;
  const months = [['Jan', 0], ['Feb', 0], ['Mar', 0], ['Apr', 5], ['May', 0], ['Jun', 3], ['Jul', 1], ['Aug', 11], ['Sep', 51], ['Oct', 38], ['Nov', 10], ['Dec', 0]];
  $('months').innerHTML = `<div class="bars">${
    months.map(([m, n]) => `<div>${n ? (n / years).toFixed(1) : 0}<i style="height:${(n / 51) * 74}%${n ? "" : ";min-height:0"}"></i>${m}</div>`).join('')}</div>`;
}
