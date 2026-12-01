/*! turner.haus · the house follows the visitor's local clock. Plain JS, no dependencies, no network. */
(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const DAY = 1440; // minutes

  /* ---------- small maths ---------- */
  const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const wrap = t => ((t % DAY) + DAY) % DAY;

  /* ---------- colour: hex <-> sRGB <-> OKLab (colours are blended in OKLab) ---------- */
  const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const gam = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const hex = c => '#' + c.map(v => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
  const lab = c => {
    const [r, g, b] = c.map(lin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const unlab = ([L, A, B]) => {
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(v => gam(clamp(v)));
  };
  const mixLab = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  const luminance = c => { const [r, g, b] = c.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = luminance(a) + 0.05, y = luminance(b) + 0.05; return x > y ? x / y : y / x; };

  /* ---------- the day as keyframes ----------
     t: minutes after midnight · sky: zenith → horizon · amb: light multiplied into the daylight
     artwork · fog/fogK: colour (and strength) distant hills fade into · glow/glowO: sun halo ·
     stars, lights (window glow), cloudO: 0–1 · cloud: cloud colour                                      */
  const NIGHT = [['#070b1e', '#0d1637', '#18234f', '#27346a'], '#4b5788', '#1d2752', 0.5, '#ff9f73', 0, 1, 1, '#29335f', 0.4];
  const KEYS = [
    [0, ...NIGHT],
    [270, ...NIGHT],
    [315, ['#0b1331', '#18234f', '#353a6d', '#62507d'], '#56609a', '#2b2d5c', 0.5, '#ff9f7a', 0.12, 0.8, 1, '#30365f', 0.45],
    [360, ['#2a3870', '#525e99', '#bb8ba6', '#f6b28a'], '#b9a1bd', '#a08aae', 0.5, '#ffaa7c', 0.85, 0.14, 0.75, '#e2abb6', 0.75],
    [405, ['#6493cd', '#9ebde0', '#f1cfb7', '#ffdcab'], '#f2dccb', '#e9d2c8', 0.5, '#ffd39c', 0.5, 0, 0.3, '#fff0e8', 0.85],
    [480, ['#5aa2e3', '#8fc4ee', '#c2e1f4', '#e9f5f8'], '#fbf7ef', '#d3e8f3', 0.45, '#fff3d4', 0.22, 0, 0, '#ffffff', 0.9],
    [750, ['#4f9de6', '#84c1f1', '#b8ddf6', '#e3f2fb'], '#ffffff', '#cfe6f5', 0.42, '#fffbea', 0.16, 0, 0, '#ffffff', 0.92],
    [990, ['#559bdd', '#89bfec', '#bfddf0', '#ebf0e3'], '#fdf4e6', '#d6e3e6', 0.45, '#fff0cc', 0.22, 0, 0, '#fffaf2', 0.9],
    [1065, ['#4f7abb', '#8ba9d3', '#ecc49f', '#ffcc8d'], '#f7d4ab', '#e8c3a5', 0.5, '#ffc377', 0.6, 0, 0.15, '#ffe3c6', 0.85],
    [1125, ['#394d8d', '#796da5', '#e48f81', '#ffb36c'], '#d9a59c', '#c0889a', 0.55, '#ff995d', 0.9, 0.05, 0.6, '#f5b5a5', 0.8],
    [1170, ['#1e295d', '#474886', '#9b6997', '#e8947e'], '#8d80aa', '#5f557f', 0.55, '#ff8b6d', 0.5, 0.4, 1, '#a1799f', 0.65],
    [1230, ['#0e1840', '#1d295f', '#38437e', '#636094'], '#5e699d', '#2e3765', 0.55, '#a77cb3', 0.12, 0.85, 1, '#3c4071', 0.5],
    [1290, ...NIGHT],
    [DAY, ...NIGHT],
  ].map(([t, sky, amb, fog, fogK, glow, glowO, stars, lights, cloud, cloudO]) => ({
    t, sky: sky.map(c => lab(rgb(c))), amb: lab(rgb(amb)), fog: lab(rgb(fog)), fogK,
    glow: lab(rgb(glow)), glowO, stars, lights, cloud: lab(rgb(cloud)), cloudO,
  }));

  /* daylight colour of each piece of artwork (a CSS variable of the same name) and how far away it
     is: 0 = right here, 1 = lost in the haze */
  const ART = Object.entries({
    far: ['#97b9a8', 0.52], 'far-tree': ['#77a18c', 0.48], mid: ['#79ab6d', 0.34], 'mid-tree': ['#568c56', 0.3],
    near: ['#61a052', 0.1], fore: ['#3d7b42', 0.03], tuft: ['#2d6a36', 0.04], path: ['#e6cd9e', 0.06], stone: ['#cfc4b2', 0.05],
    wall: ['#b8472f', 0.05], 'wall-dark': ['#7f2c1e', 0.05], roof: ['#47415b', 0.05], 'roof-dark': ['#2f2b40', 0.05],
    trim: ['#f6f0e5', 0.05], door: ['#2e6b6a', 0.05], 'door-dark': ['#1d4848', 0.05], glass: ['#a9d0e2', 0.05],
    brick: ['#94402d', 0.05], 'brick-dark': ['#6e2c20', 0.05], trunk: ['#6b4a35', 0.05], leaf: ['#4e9150', 0.06],
    'leaf-hi': ['#69ab5d', 0.06], pine: ['#327455', 0.06], 'pine-dark': ['#235a42', 0.06], bush: ['#4a8d48', 0.05],
    'bush-hi': ['#64a65a', 0.05], fence: ['#f4eee2', 0.05], smoke: ['#eef0f5', 0.12], curtain: ['#efe0bd', 0.05],
    flower: ['#ff7e6e', 0.05], box: ['#7a5236', 0.05],
  }).map(([name, [c, far]]) => [name, rgb(c), far]);

  // the order windows light up in at dusk (and go dark in at dawn)
  const LAMPS = { l2: 0.06, l0: 0.12, l1: 0.22, l1b: 0.3, l6: 0.36, l3: 0.45, l4: 0.58, l5: 0.74 };

  const SUNRISE = 360, SUNSET = 1140; // 06:00 → 19:00
  const MOONRISE = 1140, MOONSET = DAY + 390; // 19:00 → 06:30
  const INK_LIGHT = rgb('#fff7ea'), INK_DARK = rgb('#141b38');
  const STOPS = [0, 0.42, 0.78, 1]; // where sky0…sky3 sit between the top and the horizon (see style.css)
  const PHASES = [['dawn', 390], ['day', 720], ['dusk', 1170], ['night', 1410]];
  const phaseOf = t => (t < 300 || t >= 1260 ? 'night' : t < 450 ? 'dawn' : t < 1050 ? 'day' : 'dusk');
  const nextPhase = t => PHASES.find(([, at]) => at > t + 1) || PHASES[0];

  /* ---------- time source: ?t=HH:MM (or a phase name) pins the clock, otherwise local time ---------- */
  const parseTime = v => {
    if (!v) return null;
    v = v.trim().toLowerCase();
    const named = { dawn: 390, sunrise: 375, morning: 540, day: 720, noon: 720, afternoon: 930, sunset: 1125, dusk: 1170, evening: 1230, night: 1410, midnight: 0 };
    if (v in named) return named[v];
    const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?$/.exec(v);
    if (!m || +m[1] > 24 || +(m[2] || 0) > 59) return null;
    return wrap(+m[1] * 60 + +(m[2] || 0));
  };
  let pinned = null;
  try { pinned = parseTime(new URLSearchParams(location.search).get('t')); } catch (e) { /* ignore */ }
  const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
  const baseTime = () => (pinned == null ? nowMinutes() : pinned);

  /* ---------- the scene at minute t, as CSS custom properties ---------- */
  let textAt = [0.12, 0.26, 0.42]; // where the text sits, as fractions of the way down to the horizon

  const skyAt = (sky, f) => {
    let i = 0;
    while (i < 2 && f > STOPS[i + 1]) i++;
    return unlab(mixLab(sky[i], sky[i + 1], clamp((f - STOPS[i]) / (STOPS[i + 1] - STOPS[i]))));
  };
  const bodyAt = (p) => ({ p: clamp(p, -0.2, 1.2), o: smooth(-0.05, 0.01, p) * (1 - smooth(0.99, 1.05, p)), alt: Math.sin(Math.PI * clamp(p)) });

  function compute(t) {
    t = wrap(t);
    let i = 0;
    while (KEYS[i + 1].t <= t) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = (t - a.t) / (b.t - a.t);
    const num = key => lerp(a[key], b[key], k);
    const col = key => mixLab(a[key], b[key], k);
    const v = {};

    const sky = a.sky.map((c, j) => mixLab(c, b.sky[j], k));
    sky.forEach((c, j) => { v['--sky' + j] = hex(unlab(c)); });

    const amb = unlab(col('amb')), fog = col('fog'), fogK = num('fogK');
    for (const [name, base, far] of ART) v['--' + name] = hex(unlab(mixLab(lab(base.map((x, j) => x * amb[j])), fog, far * fogK)));

    const cloud = col('cloud');
    v['--cloud'] = hex(unlab(cloud));
    v['--cloud-shade'] = hex(unlab(mixLab(cloud, sky[2], 0.35)));
    v['--cloud-o'] = num('cloudO').toFixed(3);
    v['--glow'] = hex(unlab(col('glow')));
    v['--glow-o'] = num('glowO').toFixed(3);

    const stars = num('stars'), lights = num('lights');
    v['--stars'] = stars.toFixed(3);
    for (const id in LAMPS) v['--' + id] = smooth(LAMPS[id] - 0.1, LAMPS[id] + 0.1, lights).toFixed(3);
    v['--cat'] = smooth(0.82, 0.97, stars).toFixed(3);

    // sun and moon ride the same arc; p = 0 on the left horizon, 1 on the right
    const sun = bodyAt((t - SUNRISE) / (SUNSET - SUNRISE));
    const moon = bodyAt(((t < MOONRISE - 120 ? t + DAY : t) - MOONRISE) / (MOONSET - MOONRISE));
    v['--sun-p'] = sun.p.toFixed(4);
    v['--sun-o'] = sun.o.toFixed(3);
    v['--moon-p'] = moon.p.toFixed(4);
    v['--moon-o'] = moon.o.toFixed(3);
    v['--sun'] = hex(unlab(mixLab(lab(rgb('#ff8f57')), lab(rgb('#fff4d8')), smooth(0.02, 0.32, sun.alt))));
    const active = sun.o * (0.2 + sun.alt) >= moon.o * (0.2 + moon.alt) ? sun : moon;
    v['--orb-p'] = active.p.toFixed(4);

    // text: pick the ink with the better worst-case contrast against the sky behind it; while the
    // sky is mid-tone, veil the upper sky (darker or lighter) until the text reaches 4.8:1
    const bgs = textAt.map(f => skyAt(sky, f));
    const worst = (ink, alpha = 0, veil = null) => Math.min(...bgs.map(bg => contrast(ink, veil ? bg.map((x, j) => lerp(x, veil[j], alpha)) : bg)));
    const light = worst(INK_LIGHT) >= worst(INK_DARK);
    const ink = light ? INK_LIGHT : INK_DARK, veil = light ? [0.03, 0.04, 0.12] : [1, 1, 1];
    let alpha = 0;
    while (alpha < 0.6 && worst(ink, alpha, veil) < 4.8) alpha += 0.02;
    // the dot in "turner.haus" glows like a lit window at night and is rust-red by day; it is
    // pulled towards the ink colour whenever it would drop below 3.2:1
    const dotBase = lab(rgb(light ? '#ffc061' : '#8a2e12')), inkLab = lab(ink);
    let dot = unlab(dotBase);
    for (let d = 0.1; d <= 1.001 && worst(dot, alpha, veil) < 3.2; d += 0.1) dot = unlab(mixLab(dotBase, inkLab, d));
    v['--ink'] = hex(ink);
    v['--ink-inv'] = hex(light ? INK_DARK : INK_LIGHT);
    v['--halo'] = light ? 'rgb(8 12 32 / .35)' : 'rgb(255 255 255 / .3)';
    v['--scrim'] = `rgb(${veil.map(x => Math.round(x * 255)).join(' ')} / ${alpha.toFixed(2)})`;
    v['--dot'] = hex(dot);
    v['--dot-glow'] = light ? 'rgb(255 176 74 / .55)' : 'transparent';
    root.dataset.night = stars > 0.001 ? '1' : '0';
    return v;
  }

  const meta = doc.querySelector('meta[name="theme-color"]');
  let ui = null; // filled in once the DOM is ready
  let sceneT = baseTime();

  function render(t) {
    sceneT = wrap(t);
    const v = compute(sceneT);
    for (const key in v) root.style.setProperty(key, v[key]);
    if (meta) meta.content = v['--sky0'];
    if (ui) {
      const [name] = nextPhase(sceneT);
      if (ui.next !== name) {
        ui.next = name;
        ui.orb.setAttribute('aria-label', `Fast-forward to ${name}`);
        ui.orb.dataset.hint = `Fast-forward to ${name}`;
      }
    }
  }

  render(sceneT); // runs in <head>, so the first paint already shows the right time of day

  /* ---------- the moon shows tonight's real phase (never thinner than a sliver) ---------- */
  function moonShape(date) {
    const synodic = 29.530588853, newMoon = Date.UTC(2000, 0, 6, 18, 14);
    const f = clamp(((((date - newMoon) / 864e5 / synodic) % 1) + 1) % 1, 0.12, 0.88);
    const R = 46, c = Math.cos(2 * Math.PI * f), waxing = f < 0.5;
    return `M0 ${-R}A${R} ${R} 0 0 ${waxing ? 1 : 0} 0 ${R}A${(Math.abs(c) * R).toFixed(2)} ${R} 0 0 ${(c > 0) === waxing ? 0 : 1} 0 ${-R}Z`;
  }

  /* ---------- interaction: the sun/moon button, arrow keys, "back to now" ---------- */
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let previewing = false, frame = 0;
  const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const label = t => clock.format(new Date(2000, 0, 1, 0, Math.round(t)));

  function travel(target, shortest = false) {
    const from = sceneT;
    let delta = wrap(target - from);
    if (shortest && delta > DAY / 2) delta -= DAY;
    cancelAnimationFrame(frame);
    const done = () => {
      if (!ui.returning) return;
      ui.returning = false;
      previewing = false;
      const hadFocus = ui.chip.contains(doc.activeElement);
      ui.chip.hidden = true;
      if (hadFocus) ui.orb.focus(); // don't drop keyboard focus on the floor
    };
    if (reduceMotion.matches || Math.abs(delta) < 1) { render(from + delta); done(); return; }
    const duration = clamp(Math.abs(delta) * 3.2, 650, 2200);
    const start = performance.now();
    const step = now => {
      const k = clamp((now - start) / duration);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      render(from + delta * e);
      if (k < 1) frame = requestAnimationFrame(step); else done();
    };
    frame = requestAnimationFrame(step);
  }

  function preview(target, shortest = false) {
    target = wrap(target);
    previewing = true;
    ui.returning = false;
    ui.chipTime.textContent = `Previewing ${label(target)} · ${phaseOf(target)}`;
    ui.chip.hidden = false;
    ui.say.textContent = `Showing ${phaseOf(target)}, ${label(target)}`;
    travel(target, shortest);
  }

  function back() {
    if (!previewing) return;
    ui.returning = true;
    ui.say.textContent = pinned == null ? 'Back to the current time' : `Back to ${label(pinned)}`;
    travel(baseTime(), true);
  }

  function tick() {
    if (!previewing && pinned == null && !doc.hidden) render(nowMinutes());
  }

  function measure() {
    const land = doc.querySelector('.land');
    const marks = [...doc.querySelectorAll('.hero-inner > *')].filter(el => el.offsetHeight);
    if (!land || !marks.length) return;
    const box = land.getBoundingClientRect();
    const horizon = box.bottom - (box.width / 700) * 430;
    if (horizon <= 0) return;
    const top = marks[0].getBoundingClientRect().top, bottom = marks[marks.length - 1].getBoundingClientRect().bottom;
    textAt = [top, (top + bottom) / 2, bottom].map(y => clamp(y / horizon, 0, 1));
  }

  function init() {
    const orb = doc.querySelector('.orb'), chip = doc.querySelector('.chip');
    if (!orb || !chip) return;
    ui = { orb, chip, chipTime: chip.querySelector('.chip-time'), say: doc.getElementById('announce'), next: '', returning: false };
    doc.querySelectorAll('.year').forEach(el => { el.textContent = String(new Date().getFullYear()); });
    const shape = doc.getElementById('moon-shape');
    if (shape) shape.setAttribute('d', moonShape(new Date()));
    measure();
    render(sceneT);
    orb.hidden = false;
    orb.addEventListener('click', () => preview(nextPhase(sceneT)[1]));
    chip.querySelector('.chip-back').addEventListener('click', back);
    addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        preview(Math.round((sceneT + (e.key === 'ArrowRight' ? 60 : -60)) / 30) * 30, true);
      } else if (e.key === 'Escape') back();
    });
    let resizeTimer = 0;
    addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { measure(); render(sceneT); }, 120); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(() => { measure(); render(sceneT); });
    setInterval(tick, 30000);
    doc.addEventListener('visibilitychange', tick);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
