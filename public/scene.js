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
  const land = (f, fill) => `<path fill="${fill}" d="${line(f)}L${R} ${H}L${L} ${H}Z"/>`;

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
  const house = (x, i) => {
    const w = 76, h = [150, 172, 142, 164, 156][i % 5], y = Math.max(road(x), road(x + w)) - 10;
    const t = y - h, col = `var(--h${(i * 3 + (i >> 2)) % 4 + 1})`;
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

  document.getElementById('scene').innerHTML = `<svg viewBox="${L + 60} 0 ${R - L - 120} ${H}" preserveAspectRatio="xMidYMax slice">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop style="stop-color:var(--sky1)"/><stop offset=".43" style="stop-color:var(--sky2)"/><stop offset=".68" style="stop-color:var(--sky3)"/></linearGradient>
      <radialGradient id="halo"><stop style="stop-color:var(--sun)"/><stop offset=".3" style="stop-color:var(--sun)" stop-opacity=".45"/><stop offset="1" style="stop-color:var(--sun)" stop-opacity="0"/></radialGradient>
      <linearGradient id="beam"><stop stop-color="#fff3c4" stop-opacity=".75"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></linearGradient>
    </defs>
    <rect x="${L}" width="${R - L}" height="${H}" fill="url(#sky)"/>
    <g class="sun"><circle class="glow" cx="630" cy="610" r="330" fill="url(#halo)"/><circle cx="630" cy="610" r="66" fill="var(--sun)"/></g>
    ${land((x) => 668 - 34 * Math.exp(-(((x - 1150) / 130) ** 2)) - 20 * Math.sin(x / 95) ** 2 - (x < 700 ? 10 : 0), 'var(--far)')}
    ${bridge}
    <g class="fogbank" fill="var(--fog)"><g class="drift">${fog(700, 90)}</g></g>
    ${sutro}
    ${land((x) => 742 - 140 * Math.exp(-(((x - 470) / 165) ** 2)) - 98 * Math.exp(-(((x - 215) / 150) ** 2)) - 14 * Math.sin(x / 120), 'var(--near)')}
    <g class="fogbank" fill="var(--fog)"><g class="drift b">${fog(752, 80)}</g></g>
    ${houses}
    ${land((x) => road(x) - 10, 'var(--trim)')}${land((x) => road(x) - 5, 'var(--road)')}
    <path d="${line((x) => road(x) + 40)}" fill="none" stroke="var(--trim)" stroke-width="3" stroke-dasharray="26 24" opacity=".5"/>
    ${land((x) => road(x) + 72 + (x - 600) * 0.004, 'var(--ground)')}
    <g id="riders"></g></svg>`;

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
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let t = 5.5, last = 0, seen = true;
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(document.querySelector('.hero'));
    const frame = (now) => {
      if (seen && document.body.dataset.state === 'on') { t += Math.min((now - last) / 1000, 0.05); draw(t); }
      last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
