// The view: Sutro Tower, the Golden Gate, a row of Victorians, and riders on the street below.
{
  // Drawn extra wide: phones see the middle 460 units, desktops see all of it.
  const L = -360, R = 1560, H = 1000;
  const road = (x) => 905 - 26 * Math.sin((x - 180) / 190) - x * 0.012;
  const line = (f, a = L, b = R, s = 20) => {
    let d = '';
    for (let x = a; x <= b; x += s) d += `${x === a ? 'M' : 'L'}${x} ${f(x).toFixed(1)}`;
    return d;
  };
  // Land runs past the bottom of the picture. Ending on it left a soft edge on every layer, and the lighter ones showed through as a thin line.
  const land = (f, fill) => `<path fill="${fill}" d="${line(f)}L${R} ${H + 40}L${L} ${H + 40}Z"/>`;

  const sutro = `<g transform="translate(478 596)" fill="none" stroke="var(--near)" stroke-linecap="round">
    <path stroke-width="5" d="M-25 8L-11-78L-17-122V-172M25 8L11-78L17-122V-172M0 8V-168"/>
    <path stroke-width="4" d="M-20-22H20M-14-62H14M-13-94H13M-18-124H18"/>
    <path stroke-width="2.5" d="M-20-22L14-62M20-22L-14-62M-14-62L13-94M14-62L-13-94M-17-172V-192M17-172V-192M0-168V-184"/></g>`;

  const deck = 664, top = 548, cable = (x) => {
    if (x < 770) return deck - 8 - ((x - 690) / 80) ** 2 * (deck - top - 8);
    if (x > 1040) return deck - 8 - ((1130 - x) / 90) ** 2 * (deck - top - 8);
    return deck - 10 - ((x - 905) / 135) ** 2 * (deck - top - 10);
  };
  let ropes = '';
  for (let x = 698; x < 1130; x += 9) ropes += `M${x} ${cable(x).toFixed(1)}V${deck}`;
  const tower = (x) => `<path fill="var(--bridge)" d="M${x - 7} 706V612H${x - 5.5}V578H${x - 4}V${top - 6}H${x + 4}V578H${x + 5.5}V612H${x + 7}V706Z"/>`;
  const bridge = `<g fill="none" stroke="var(--bridge)"><path stroke-width="1" opacity=".75" d="${ropes}"/>
    <path stroke-width="3" d="${line(cable, 690, 1130, 5)}"/><path stroke-width="6" d="M660 ${deck}H${R}"/></g>${tower(770)}${tower(1040)}`;

  // Victorians step up the street with it, as they do here.
  const w = 76, tall = (i) => [150, 172, 142, 164, 156][i % 5];
  const eaves = (x, i) => Math.max(road(x), road(x + w)) - 10 - tall(i);
  const house = (x, i) => {
    const h = tall(i), t = eaves(x, i), col = `var(--h${(i * 3 + (i >> 2)) % 4 + 1})`;
    const lit = (n) => ((i * 7 + n * 5) % 3 ? 1 : 0.28);
    const win = (wx, wy, ww, wh, n) => `<path fill="var(--trim)" d="M${wx - 2.5} ${wy - 3}h${ww + 5}v${wh + 6}h-${ww + 5}z"/><path fill="var(--near)" d="M${wx} ${wy}h${ww}v${wh}h-${ww}z"/><path fill="var(--win)" opacity="${lit(n)}" d="M${wx} ${wy}h${ww}v${wh}h-${ww}z"/><path fill="var(--trim)" d="M${wx} ${wy + wh / 2 - 1}h${ww}v2h-${ww}z"/>`;
    const roof = i % 3 === 1
      ? `<path fill="${col}" d="M${x} ${t + 1}V${t - 12}H${x + w}V${t + 1}z"/><path fill="var(--trim)" d="M${x - 3} ${t - 17}h${w + 6}v6h-${w + 6}z"/>`
      : `<path fill="var(--trim)" d="M${x - 4} ${t + 2}L${x + w / 2} ${t - 43}L${x + w + 4} ${t + 2}z"/><path fill="${col}" d="M${x + 5} ${t + 1}L${x + w / 2} ${t - 34}L${x + w - 5} ${t + 1}z"/><circle cx="${x + w / 2}" cy="${t - 13}" r="6" fill="var(--win)"/>`;
    return `<g><path fill="${col}" d="M${x} ${t}h${w}v${h + 40}h-${w}z"/>${roof}
      <path fill="var(--trim)" d="M${x - 2} ${t}h${w + 4}v5h-${w + 4}z"/>
      <path fill="#fff" opacity=".12" d="M${x + 7} ${t + 13}h36v${h}h-36z"/>
      ${win(x + 12, t + 21, 10, 28, 1)}${win(x + 28, t + 21, 10, 28, 2)}${win(x + 53, t + 21, 12, 28, 3)}
      <path fill="var(--trim)" d="M${x + 5} ${t + 61}h40v4h-40z"/>
      ${win(x + 12, t + 76, 10, 30, 4)}${win(x + 28, t + 76, 10, 30, 5)}
      <path fill="var(--trim)" d="M${x + 49} ${t + 74}h20v${h}h-20z"/><path fill="var(--near)" d="M${x + 52} ${t + 79}h14v${h}h-14z"/>
      <path fill="#1a1030" opacity=".2" d="M${x + w - 6} ${t + 5}h6v${h + 40}h-6z"/></g>`;
  };
  let houses = '';
  for (let i = 0; i < 26; i++) houses += house(i * 77 - 399, i);

  const fog = (y, r) => {
    let s = `<path d="M-460 ${y}H1660V${y + 90}H-460Z"/>`;
    for (let i = 0; i < 20; i++) s += `<ellipse cx="${i * 108 - 440}" cy="${y + (i % 3) * 7}" rx="${r + (i % 4) * 22}" ry="${22 + (i * 5) % 17}"/>`;
    return s;
  };

  // The city on fire, for when there's no forecast. Hidden, and not animated, the rest of the time.
  const hill = (x) => 742 - 140 * Math.exp(-(((x - 470) / 165) ** 2)) - 98 * Math.exp(-(((x - 215) / 150) ** 2)) - 14 * Math.sin(x / 120);
  const tongue = 'M-30 0C-40-22-22-34-25-60C-13-51-8-41-9-30C-1-48 3-70-4-94C14-77 21-55 17-36C24-42 27-50 25-62C37-43 41-20 30 0Z';
  // Big flames flicker in layers. Small ones move as one piece, to go easy on phones.
  const flicker = (n) => `class="flame" style="animation-duration:${0.7 + (n * 7 % 6) / 10}s;animation-delay:-${(n * 13 % 17) / 10}s"`;
  const flame = (x, y, size, n) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(n % 2 ? -size : size).toFixed(2)} ${size.toFixed(2)})"><g ${flicker(n)}>${
    [['#d92b0c', 1, 1], ['#ff7a12', 0.72, 0.76], ['#ffd34a', 0.42, 0.5]].map(([fill, sx, sy], k) =>
      `<g transform="scale(${sx} ${sy})"><path ${k && size > 1 ? flicker(n + k * 5) : ''} fill="${fill}" d="${tongue}"/></g>`).join('')}</g></g>`;
  const plume = (x, y, size, n) => Array.from({ length: 12 }, (_, k) =>
    `<circle class="smoke" style="animation-delay:-${(k * 1.2 + (n * 0.7) % 1.2).toFixed(1)}s" cx="${x + (k * 7 + n) % 5 * 9 - 18}" cy="${y}" r="${size + (k * 5 + n * 3) % 14}"/>`).join('');
  let hillFire = '', backFire = '', roofFire = '', smoke = '', embers = '';
  for (let i = 0; i < 19; i++) { const x = i * 41 - 30; hillFire += flame(x, hill(x) + 8, 0.3 + (i * 7 % 5) / 11, i); }
  for (let i = 0; i < 26; i++) {
    const x = i * 77 - 399, t = eaves(x, i);
    backFire += flame(x, t + 26, 1.15 + (i * 5 % 4) / 6, i + 3);
    if (i % 4 !== 2) roofFire += flame(x + w * (0.3 + (i * 3 % 5) / 10), t + 6, 0.6 + (i * 3 % 4) / 8, i);
    if (i % 3 !== 1) roofFire += flame(x + 25, t + 49, 0.42, i + 1);
    if (i % 2) roofFire += flame(x + 59, t + 49, 0.3, i + 2);
    if (i % 3 === 0) smoke += plume(x + 40, t - 30, 34, i);
  }
  for (let i = 0; i < 36; i++) embers += `<circle class="ember" style="animation-duration:${4 + i * 7 % 5}s;animation-delay:-${i * 11 % 9}s" cx="${i * 197 % (R - L) + L}" cy="${720 + i * 31 % 130}" r="${1.6 + i % 3 * 0.7}"/>`;

  // Rain, for a wet forecast. Hidden, and not animated, the rest of the time. Its size has to match the rain keyframes in style.css.
  const sheet = (n, long, seed) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const x = L + (i * 0.618034 % 1) * (R - L + 280), y = (i * 0.754878 + seed) % 1 * 500, l = long * (0.7 + (i * 7 % 5) / 8);
      for (let k = -1; k < 3; k++) d += `M${(x - k * 90).toFixed(1)} ${(y + k * 500).toFixed(1)}l${(-l * 0.18).toFixed(1)} ${l.toFixed(1)}`;
    }
    return d;
  };
  const cloud = (y, r, n) => {
    let s = `<path d="M-460 -60H1660V${y}H-460Z"/>`;
    for (let i = 0; i < 20; i++) s += `<ellipse cx="${i * 108 - 440 + n * 47}" cy="${y + (i * 5 + n) % 4 * 9 - 12}" rx="${r + (i * 3 + n) % 4 * 20}" ry="${34 + (i * 7 + n) % 5 * 8}"/>`;
    return s;
  };
  let splashes = '';
  for (let i = 0; i < 44; i++) {
    const x = L + 60 + i * 0.618034 % 1 * (R - L - 120), y = road(x) + 8 + i * 17 % 60;
    splashes += `<ellipse class="splash" style="animation-delay:-${(i * 0.37 % 1.1).toFixed(2)}s" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${10 + i % 3 * 3}" ry="${3 + i % 3}"/>`;
  }

  document.getElementById('scene').innerHTML = `<svg viewBox="${L + 60} 0 ${R - L - 120} ${H}" preserveAspectRatio="xMidYMax slice">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop style="stop-color:var(--sky1)"/><stop offset=".43" style="stop-color:var(--sky2)"/><stop offset=".68" style="stop-color:var(--sky3)"/></linearGradient>
      <radialGradient id="halo"><stop style="stop-color:var(--sun)"/><stop offset=".3" style="stop-color:var(--sun)" stop-opacity=".45"/><stop offset="1" style="stop-color:var(--sun)" stop-opacity="0"/></radialGradient>
      <linearGradient id="beam"><stop stop-color="#fff3c4" stop-opacity=".75"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></linearGradient>
    </defs>
    <rect x="${L}" width="${R - L}" height="${H}" fill="url(#sky)"/>
    <g class="sun"><circle class="glow" cx="630" cy="610" r="330" fill="url(#halo)"/><circle cx="630" cy="610" r="66" fill="var(--sun)"/></g>
    <g class="rain"><g class="drift" fill="var(--cloud)">${cloud(270, 96, 1)}</g><g class="drift b" fill="var(--sky1)">${cloud(150, 90, 2)}</g></g>
    ${land((x) => 668 - 34 * Math.exp(-(((x - 1150) / 130) ** 2)) - 20 * Math.sin(x / 95) ** 2 - (x < 700 ? 10 : 0), 'var(--far)')}
    ${bridge}
    <g class="fogbank" fill="var(--fog)"><g class="drift">${fog(700, 90)}</g></g>
    <g class="roll" id="bank"></g>
    ${sutro}
    <g class="fire">${hillFire}</g>
    ${land(hill, 'var(--near)')}
    <g class="fogbank" fill="var(--fog)"><g class="drift b">${fog(752, 80)}</g></g>
    <g class="roll" id="pour"></g>
    <g class="fire"><g fill="#4a1d12" opacity=".42">${smoke}</g>${backFire}</g>
    <g class="rain"><path class="sheet b" d="${sheet(90, 30, 0.3)}" fill="none" stroke="#c9d8e0" stroke-width="1.6" stroke-linecap="round" opacity=".4"/></g>
    ${houses}
    <g class="fire">${roofFire}<g fill="#ffc04a">${embers}</g></g>
    ${land((x) => road(x) - 10, 'var(--trim)')}${land((x) => road(x) - 5, 'var(--road)')}
    <path d="${line((x) => road(x) + 40)}" fill="none" stroke="var(--trim)" stroke-width="3" stroke-dasharray="26 24" opacity=".5"/>
    ${land((x) => road(x) + 72 + (x - 600) * 0.004, 'var(--ground)')}
    <g class="rain"><g fill="none" stroke="#c9d8e0" stroke-width="1.6">${splashes}</g><path class="sheet" d="${sheet(80, 52, 0.1)}" fill="none" stroke="#dce8ee" stroke-width="2.4" stroke-linecap="round" opacity=".5"/></g>
    <g id="riders"></g></svg>`;

  // Fog for a cold or windy forecast: solid two-tone puffs. A bank rolls in behind the hill, spills over the ridge, tumbles down the
  // near side and thins to wisps at the bottom, the way it burns off below Twin Peaks.
  const rand = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const puffs = (id, n) => {
    const box = document.getElementById(id);
    box.innerHTML = '<g><circle r="1" fill="var(--fogshade)"/><circle r=".96" fill="var(--fog)"/></g>'.repeat(n);
    return [...box.children].map((el, i) => ({ el, lit: el.lastChild, i, box }));
  };
  // The light side rocks as the puff turns, which is what makes it look like it's rolling.
  const place = (p, x, y, wide, high, turn, tilt = 0) => {
    p.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${wide.toFixed(2)} ${high.toFixed(2)})`);
    const a = -1.75 + 0.75 * Math.sin(turn);
    p.lit.setAttribute('transform', `translate(${(0.12 * Math.cos(a)).toFixed(3)} ${(0.12 * Math.sin(a)).toFixed(3)})`);
  };
  const bank = puffs('bank', 84), pour = puffs('pour', 130);
  const drawFog = (t) => {
    for (const p of bank) {
      // Three rows, nearest last. Each puff circles as it travels, so the top of the bank heaves.
      const row = Math.floor(p.i / 28), k = p.i % 28, turn = t * (0.32 + rand(p.i) * 0.16) + rand(p.i + 50) * 6.28;
      const size = 34 + rand(p.i + 9) * 22;
      const x = (k * 76 + row * 31 + t * (7 + row * 4)) % 2128 - 460;
      place(p, x + 16 * Math.cos(turn), 628 + row * 36 + rand(p.i + 30) * 18 + 10 * Math.sin(turn), size * 2.3, size, turn);
    }
    for (const p of pour) {
      const life = t / (15 + rand(p.i) * 5) + p.i / pour.length * 7, trip = Math.floor(life), at = life - trip;
      // A puff starting over goes to the back, behind the ones already on their way down.
      if (p.trip !== undefined && p.trip !== trip) p.box.prepend(p.el);
      p.trip = trip;
      const from = -170 + rand(p.i + trip * 131) * 800, turn = at * 7 + rand(p.i + 70) * 6.28;
      // Some stretches of the ridge spill further than others, and they trade places slowly.
      const spill = 104 + 46 * Math.sin(from / 62 + t * 0.07) + 20 * Math.sin(from / 27 - t * 0.11);
      const x = from + 120 * at ** 1.3 + 6 * Math.cos(turn);
      const size = (17 + rand(p.i + 20) * 13) * Math.min(1, at * 5), thin = Math.min(1, (1 - at) * 2);
      const tilt = Math.atan2(hill(x + 15) - hill(x - 15), 30) * 38;
      place(p, x, hill(x) - 10 + spill * at ** 1.4 + 5 * Math.sin(turn), size * 2.1 * Math.sqrt(thin), size * thin, turn, tilt);
    }
  };
  drawFog(40);

  // Riders: legs are solved from hip to pedal each frame, so they really pedal.
  const kit = [['#ffd34d', '#2ec4b6'], ['#ff6b4a', '#fff1d6'], ['#7fe0d4', '#ffb35c'], ['#fff1d6', '#ff5d73'], ['#ff8fb0', '#ffd34d'], ['#9ad1ff', '#ff6b4a'], ['#ffb35c', '#7fe0d4']];
  const g = document.getElementById('riders');
  const spokes = '<path d="M-13 0H13M0-13V13M-9-9L9 9M9-9L-9 9" stroke-width="1"/>';
  g.innerHTML = kit.map(([top, bike]) => `<g class="r" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M34-27L190-46V12Z" fill="url(#beam)"/>
    <path class="far" stroke="#120b20" stroke-width="5"/>
    <g stroke="#fff6ea" stroke-width="2.4"><g class="w1"><circle r="14"/>${spokes}</g><g class="w2"><circle r="14"/>${spokes}</g></g>
    <path stroke="${bike}" stroke-width="3.2" d="M-21-14L-9-36L16-37L0-14ZM-9-36L0-14M16-41L22-14M-10-40L-9-36"/>
    <path stroke="#fff6ea" stroke-width="3" d="M-15-41H-5M16-41L22-43"/>
    <path class="near" stroke="#f3e3d0" stroke-width="5"/>
    <path stroke="${top}" stroke-width="10" d="M-8-45L5-66"/><path stroke="${top}" stroke-width="4.5" d="M5-65L12-52L21-45"/>
    <circle cx="11" cy="-77" r="6.5" fill="#d99a73"/><path d="M2.500-78a8.500 8.500 0 0 1 17-1z" fill="${bike}"/>
    <circle cx="25" cy="-40" r="3" fill="#fffbe0"/><circle class="tail" cx="-14" cy="-37" r="3.500" fill="#ff2f2f"/></g>`).join('');
  const riders = [...g.children].map((el, i) => ({
    el, off: i * 118 + (i % 3) * 22 + 270, lane: 20 + (i % 3) * 15, v: 1 + (i % 2) * 0.03,
    w: [el.querySelector('.w1'), el.querySelector('.w2')], legs: [el.querySelector('.far'), el.querySelector('.near')], tail: el.querySelector('.tail'),
  }));
  [...riders].sort((a, b) => a.lane - b.lane).forEach((r) => g.append(r.el));
  const leg = (a) => {
    const hx = -8, hy = -43, px = 7 * Math.cos(a), py = -14 + 7 * Math.sin(a), l = 19;
    const dx = px - hx, dy = py - hy, d = Math.min(Math.hypot(dx, dy), 2 * l - 0.1), k = Math.sqrt(l * l - (d * d) / 4) / d;
    return `M${hx} ${hy}L${(hx + dx / 2 + dy * k).toFixed(1)} ${(hy + dy / 2 - dx * k).toFixed(1)}L${px.toFixed(1)} ${py.toFixed(1)}h5`;
  };
  const span = 2100;
  const draw = (t) => {
    for (const r of riders) {
      const dist = t * 62 * r.v + r.off, x = (dist % span) - 420;
      const y = road(x) + r.lane, tilt = Math.atan2(road(x + 20) - road(x - 20), 40) * 57.3;
      r.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(1.12)`);
      const turn = (dist / 14) * 57.3, crank = dist / 26;
      r.w[0].setAttribute('transform', `translate(-21 -14) rotate(${turn % 360})`);
      r.w[1].setAttribute('transform', `translate(22 -14) rotate(${turn % 360})`);
      r.legs[0].setAttribute('d', leg(crank + Math.PI));
      r.legs[1].setAttribute('d', leg(crank));
      r.tail.setAttribute('opacity', Math.sin(t * 7 + r.off) > -0.2 ? 1 : 0.25);
    }
  };
  draw(5.5);
  const hero = document.querySelector('.hero');
  new IntersectionObserver(([e]) => hero.classList.toggle('away', !e.isIntersecting)).observe(hero);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let t = 5.5, fogT = 40, last = 0, seen = true;
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(document.querySelector('.hero'));
    const frame = (now) => {
      const step = Math.min((now - last) / 1000, 0.05), sky = document.body.dataset.sky;
      if (seen && sky === 'sunset') draw(t += step);
      if (seen && sky === 'fog') drawFog(fogT += step);
      last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
