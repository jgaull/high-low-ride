// A switch for seeing the page on a ride day, on a no-ride day, before the 8 a.m. call and when there's no forecast to call it with.
// Only dev.mjs adds it to the page. It sits outside public/, so it never goes online.
if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  const asked = new URLSearchParams(location.search).get('preview');
  let mode = ['on', 'off', 'pending', 'error'].includes(asked) ? asked : 'live';
  // Tonight's made-up weather, for the two looks that show it. No ride always has a reason, so it can't be nice.
  const kinds = { nice: [61, 10, 5], foggy: [53, 0, 9], rainy: [51, 100, 13] };
  let weather = new URLSearchParams(location.search).get('weather');
  const settle = () => { if (!kinds[weather] || (mode === 'off' && weather === 'nice')) weather = mode === 'off' ? 'foggy' : 'nice'; };
  settle();

  // Made-up riders, so the button works on the made-up ride day. Real RSVPs only work when the real ride is on.
  let imGoing = false;
  window.previewRsvp = (going) => {
    if (mode === 'live') return false;
    imGoing = going;
    return true;
  };

  // app.js passes every real status through here before showing it.
  window.previewStatus = (s) => {
    if (mode === 'live') return s;
    // Made-up weather, judged by the real limits.
    const first = { on: kinds.nice, error: kinds.rainy }[mode] ?? kinds[weather];
    // One night of every kind: possible, rainy and windy, just windy, and too cold.
    const made = [first, [59, 20, 6], [60, 60, 14], [59, 5, 12], [55, 0, 6], [52, 70, 8], [54, 0, 8], [58, 10, 5]];
    const outlook = made.map(([low, rain, wind], i) => {
      const date = new Date(Date.parse(`${s.date}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
      return { date, low, rain, wind, problems: [low < s.minLow && 'low', rain > s.maxRain && 'rain', wind > s.maxWind && 'wind'].filter(Boolean) };
    });
    return { ...s, state: mode, tonight: outlook[0], outlook, going: 11 + imGoing, imGoing };
  };

  document.head.insertAdjacentHTML('beforeend', `<style>
    #switch { position:fixed; z-index:9; left:50%; bottom:max(14px,env(safe-area-inset-bottom)); transform:translateX(-50%); display:grid; justify-items:center; gap:6px; }
    #switch fieldset { display:flex; gap:4px; margin:0; padding:5px; border:0; border-radius:12px; background:#fff; box-shadow:0 3px 16px rgb(20 25 60 / .45); }
    #switch label { position:relative; cursor:pointer; }
    #switch input { position:absolute; inset:0; opacity:0; margin:0; cursor:pointer; }
    #switch span { display:flex; align-items:center; min-height:44px; padding:0 clamp(9px,3vw,15px); border-radius:8px; color:#331631; font:600 15px Figtree,system-ui,sans-serif; white-space:nowrap; }
    #switch input:checked + span { background:#331631; color:#fff; }
    #switch input:focus-visible + span { outline:3px solid #ffc36b; outline-offset:1px; }
    @media (max-width:480px) { #switch fieldset { gap:2px; } #switch span { padding:0 8px; font-size:13px; } }
    #switch [hidden] { display:none; }
    footer { padding-bottom:150px; }
    @media (min-width:800px) { #switch { left:auto; right:20px; bottom:auto; top:16px; transform:none; justify-items:end; } }
  </style>`);
  const options = (name, label, list, now) => `<fieldset id="${name}" aria-label="${label}">${
    list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${v === now ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
  document.body.insertAdjacentHTML('beforeend', `<div id="switch">${
    options('preview', 'Preview the page', [['live', 'Real'], ['on', 'Ride day'], ['off', 'No ride'], ['pending', 'Undecided'], ['error', 'Uh-oh']], mode)}${
    options('weather', 'Tonight’s forecast', [['nice', 'Nice'], ['foggy', 'Foggy'], ['rainy', 'Rainy']], weather)}</div>`);
  const row = document.getElementById('weather');
  const sync = () => {
    row.hidden = !['off', 'pending'].includes(mode);
    row.querySelector('[value=nice]').parentElement.hidden = mode === 'off';
    row.querySelector(`[value=${weather}]`).checked = true;
  };
  sync();
  document.getElementById('switch').addEventListener('change', (e) => {
    if (e.target.name === 'weather') weather = e.target.value;
    else mode = e.target.value;
    settle();
    sync();
    // Keep the choice in the address so a refresh doesn't lose it.
    history.replaceState(null, '', mode === 'live' ? location.pathname : `?preview=${mode}${row.hidden ? '' : `&weather=${weather}`}`);
    document.dispatchEvent(new Event('previewchange'));
  });
}
