/*! turner.haus · the house keeps Washington time: Seattle's sun, seasons, holidays and weather, worked
    out here in the browser. Plain JS, no dependencies, no network. */
(() => {
  'use strict';

  // @model-start · pure code, no DOM (the test tools run this block on its own)
  const DAY = 1440; // minutes

  /* ---------- small maths ---------- */
  const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const wrap = t => ((t % DAY) + DAY) % DAY;
  const pad = n => String(n).padStart(2, '0');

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

  /* ---------- Washington time ----------
     The house is in America/Los_Angeles. Intl knows that zone's rules (PST/PDT), so no network is
     needed; if a browser has no time-zone data, the US rule is applied by hand. */
  let zoneFmt = null;
  try {
    zoneFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric',
      month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  } catch (e) { /* fall back to usOffset */ }
  // DST runs from 02:00 PST on the second Sunday of March to 02:00 PDT on the first Sunday of November
  const usOffset = ms => {
    const y = new Date(ms - 8 * 36e5).getUTCFullYear();
    const sunday = (m, n) => 1 + ((7 - new Date(Date.UTC(y, m, 1)).getUTCDay()) % 7) + 7 * (n - 1);
    return ms >= Date.UTC(y, 2, sunday(2, 2), 10) && ms < Date.UTC(y, 10, sunday(10, 1), 9) ? -420 : -480;
  };
  // minutes to add to UTC to get Washington wall-clock time at the instant ms (-480 PST, -420 PDT)
  const zoneOffset = ms => {
    if (!zoneFmt) return usOffset(ms);
    const p = {};
    for (const { type, value } of zoneFmt.formatToParts(ms)) p[type] = +value;
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 6e4);
  };
  // the Washington calendar date and minute of the day at instant ms
  const homeClock = ms => {
    const off = zoneOffset(ms), dt = new Date(ms + off * 6e4);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), t: dt.getUTCHours() * 60 + dt.getUTCMinutes() + dt.getUTCSeconds() / 60, off };
  };

  /* ---------- the calendar ---------- */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const monthDays = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weekday = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  // day of the year as if it were not a leap year (Feb 29 sits halfway between Feb 28 and Mar 1)
  const yearDay = (m, d) => (m === 2 && d === 29 ? 59.5 : Math.round((Date.UTC(2025, m - 1, d) - Date.UTC(2025, 0, 1)) / 864e5) + 1);
  const thanksgiving = y => 1 + ((11 - weekday(y, 11, 1)) % 7) + 21; // the 4th Thursday of November
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const clockLabel = t => { const h = Math.floor(wrap(t) / 60), m = Math.floor(wrap(t) % 60); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`; };
  const dateLabel = (m, d) => `${ordinal(d)} of ${MONTHS[m - 1]}`;
  const shiftDate = (y, m, d, k) => { const dt = new Date(Date.UTC(y, m - 1, d + k)); return [dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()]; };

  /* ---------- Seattle's sun ---------- */
  // @sun-start · generated by suntable.js: NOAA solar algorithm, 47.61°N 122.33°W, weekly means over 2025–2028.
  // Row w = the week of non-leap day-of-year 7w+1…7w+7, centred on day 7w+4: civil dawn, sunrise, sunset,
  // civil dusk, in minutes after 00:00 UTC on that calendar date (DST-free; evening values pass 1440).
  const SUN = [
    [922,957,1472,1507], [920,955,1480,1515], [916,950,1489,1524], [910,944,1500,1534], [903,936,1511,1544], [894,926,1522,1554],
    [883,915,1533,1565], [871,903,1544,1575], [858,889,1555,1585], [845,876,1565,1596], [831,862,1575,1606], [817,847,1585,1616],
    [802,833,1595,1627], [788,819,1605,1637], [774,806,1615,1647], [760,792,1625,1658], [746,780,1635,1669], [734,769,1645,1680],
    [722,758,1654,1690], [712,749,1663,1700], [704,742,1671,1710], [697,736,1679,1718], [693,733,1684,1725], [691,731,1689,1729],
    [691,732,1691,1732], [694,734,1691,1731], [699,739,1689,1729], [705,745,1685,1724], [714,752,1679,1717], [723,760,1671,1708],
    [733,769,1662,1697], [743,778,1651,1686], [753,787,1639,1673], [763,796,1626,1659], [774,806,1613,1645], [784,815,1599,1631],
    [793,824,1585,1616], [803,834,1571,1601], [813,843,1556,1587], [822,853,1542,1573], [832,863,1528,1559], [842,873,1515,1546],
    [852,883,1503,1534], [862,894,1491,1524], [872,904,1481,1514], [881,915,1472,1506], [891,925,1466,1500], [899,934,1461,1496],
    [907,943,1458,1494], [913,949,1458,1494], [918,954,1460,1496], [921,957,1464,1500], [922,957,1471,1506]
  ];
  // @sun-end
  const TWILIGHT = 31; // civil twilight at the equinox, minutes: the day's own length stretches the keyframes

  // civil dawn, sunrise, sunset and civil dusk on a Washington date, in Washington wall-clock minutes:
  // interpolated between the weekly rows, then shifted by the zone offset in force at that instant
  function sunOn(y, m, d) {
    let x = yearDay(m, d);
    if (x < 4) x += 365;
    const w = Math.min(51, Math.floor((x - 4) / 7)), k = (x - 4 - 7 * w) / 7, day0 = Date.UTC(y, m - 1, d);
    const [dawn, rise, set, dusk] = SUN[w].map((v, i) => { const u = lerp(v, SUN[w + 1][i], k); return u + zoneOffset(day0 + u * 6e4); });
    return { dawn, rise, set, dusk, noon: (rise + set) / 2, am: (rise - dawn) / TWILIGHT, pm: (dusk - set) / TWILIGHT };
  }

  /* ---------- the day as keyframes ----------
     Each keyframe sits at sunrise/noon/sunset plus an offset in minutes, and the offsets stretch with
     the day's civil twilight (long in June, short in March). sky: zenith → horizon · amb: light
     multiplied into the daylight artwork · fog/fogK: colour (and strength) distant hills fade into ·
     glow/glowO: sun halo · stars, lights (window glow), cloudO: 0–1 · cloud: cloud colour             */
  const NIGHT = [['#070b1e', '#0d1637', '#18234f', '#27346a'], '#4b5788', '#1d2752', 0.5, '#ff9f73', 0, 1, 1, '#29335f', 0.4];
  const KEYS = [
    ['rise', -90, ...NIGHT],
    ['rise', -45, ['#0b1331', '#18234f', '#353a6d', '#62507d'], '#56609a', '#2b2d5c', 0.5, '#ff9f7a', 0.12, 0.8, 1, '#30365f', 0.45],
    ['rise', 0, ['#2a3870', '#525e99', '#bb8ba6', '#f6b28a'], '#b9a1bd', '#a08aae', 0.5, '#ffaa7c', 0.85, 0.14, 0.75, '#e2abb6', 0.75],
    ['rise', 45, ['#6493cd', '#9ebde0', '#f1cfb7', '#ffdcab'], '#f2dccb', '#e9d2c8', 0.5, '#ffd39c', 0.5, 0, 0.3, '#fff0e8', 0.85],
    ['rise', 120, ['#5aa2e3', '#8fc4ee', '#c2e1f4', '#e9f5f8'], '#fbf7ef', '#d3e8f3', 0.45, '#fff3d4', 0.22, 0, 0, '#ffffff', 0.9],
    ['noon', 0, ['#4f9de6', '#84c1f1', '#b8ddf6', '#e3f2fb'], '#ffffff', '#cfe6f5', 0.42, '#fffbea', 0.16, 0, 0, '#ffffff', 0.92],
    ['set', -150, ['#559bdd', '#89bfec', '#bfddf0', '#ebf0e3'], '#fdf4e6', '#d6e3e6', 0.45, '#fff0cc', 0.22, 0, 0, '#fffaf2', 0.9],
    ['set', -75, ['#4f7abb', '#8ba9d3', '#ecc49f', '#ffcc8d'], '#f7d4ab', '#e8c3a5', 0.5, '#ffc377', 0.6, 0, 0.15, '#ffe3c6', 0.85], // golden hour
    ['set', -15, ['#394d8d', '#796da5', '#e48f81', '#ffb36c'], '#d9a59c', '#c0889a', 0.55, '#ff995d', 0.9, 0.05, 0.6, '#f5b5a5', 0.8],
    ['set', 30, ['#1e295d', '#474886', '#9b6997', '#e8947e'], '#8d80aa', '#5f557f', 0.55, '#ff8b6d', 0.5, 0.4, 1, '#a1799f', 0.65],
    ['set', 90, ['#0e1840', '#1d295f', '#38437e', '#636094'], '#5e699d', '#2e3765', 0.55, '#a77cb3', 0.12, 0.85, 1, '#3c4071', 0.5],
    ['set', 150, ...NIGHT],
  ].map(([at, off, sky, amb, fog, fogK, glow, glowO, stars, lights, cloud, cloudO]) => ({
    at, off, sky: sky.map(c => lab(rgb(c))), amb: lab(rgb(amb)), fog: lab(rgb(fog)), fogK,
    glow: lab(rgb(glow)), glowO, stars, lights, cloud: lab(rgb(cloud)), cloudO,
  }));
  const keyTimes = sun => KEYS.map(k => (k.at === 'rise' ? sun.rise + k.off * sun.am : k.at === 'set' ? sun.set + k.off * sun.pm : sun.noon));

  // phases (labels and the fast-forward button), as offsets from sunrise/sunset in equinox minutes
  function phaseOf(t, sun) {
    t = wrap(t);
    if (t >= sun.rise - 60 * sun.am && t < sun.rise + 90 * sun.am) return 'dawn';
    if (t >= sun.rise + 90 * sun.am && t < sun.set - 90 * sun.pm) return 'day';
    if (t >= sun.set - 90 * sun.pm && t < sun.set + 120 * sun.pm) return 'dusk';
    return 'night';
  }
  // where fast-forwarding to each phase lands: just after sunrise, solar noon, early dusk, and two
  // hours into the night (or the middle of a short summer night)
  function phaseTargets(sun) {
    const dark = sun.set + 150 * sun.pm, light = sun.rise - 90 * sun.am + DAY;
    return [['dawn', sun.rise + 30 * sun.am], ['day', sun.noon], ['dusk', sun.set + 30 * sun.pm], ['night', Math.min(dark + 120, (dark + light) / 2)]]
      .map(([name, t]) => [name, Math.round(wrap(t) / 5) * 5 % DAY]).sort((a, b) => a[1] - b[1]);
  }
  function nextPhase(t, sun) {
    const now = phaseOf(t, sun), list = phaseTargets(sun);
    const ahead = list.map(([name, at]) => [name, at, wrap(at - t - 1)]).sort((a, b) => a[2] - b[2]);
    return ahead.find(([name]) => name !== now) || ahead[0];
  }
  // named times for ?t=
  function namedTime(name, sun) {
    const at = Object.fromEntries(phaseTargets(sun));
    const named = { dawn: at.dawn, sunrise: sun.rise, morning: (sun.rise + sun.noon) / 2, day: sun.noon, noon: sun.noon,
      afternoon: (sun.noon + sun.set) / 2, sunset: sun.set, dusk: at.dusk, evening: sun.set + 90 * sun.pm, night: at.night, midnight: 0 };
    return name in named ? wrap(Math.round(named[name])) : null;
  }

  /* ---------- weather: Seattle's rainy-day odds, one seeded coin per Washington date ---------- */
  // NOAA 1991–2020 normals for Seattle–Tacoma airport (USW00024233): mean days per month with
  // ≥ 0.01" of precipitation, and with ≥ 0.1" of snowfall (December–February; provisional normals)
  const WET_DAYS = [18.7, 15.9, 17.1, 15.0, 11.3, 9.2, 4.7, 4.9, 8.3, 14.3, 18.4, 18.4];
  const SNOW_DAYS = { 1: 1.4, 2: 1.2, 12: 1.5 };
  const hash = s => { // FNV-1a, then a murmur3 finaliser: a uniform number in [0, 1)
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  function weatherOn(y, m, d) {
    const key = `${y}-${pad(m)}-${pad(d)}`;
    if (hash('turner.haus rain ' + key) >= WET_DAYS[m - 1] / monthDays(y, m)) return 'clear';
    // a wet winter day turns to snow often enough to give the normal number of snow days
    return hash('turner.haus snow ' + key) < (SNOW_DAYS[m] || 0) / WET_DAYS[m - 1] ? 'snow' : 'rain';
  }
  // after a snow day the snow lingers on the roof and in patches for one or two more days (seeded)
  function snowLingers(y, m, d) {
    for (let k = 1; k <= 2; k++) {
      const [py, pm, pd] = shiftDate(y, m, d, -k);
      if (weatherOn(py, pm, pd) === 'snow' && k <= (hash(`turner.haus linger ${py}-${pad(pm)}-${pad(pd)}`) < 0.5 ? 2 : 1)) return true;
    }
    return false;
  }

  /* ---------- the night sky: the moon's phase, meteor showers, a rare aurora ---------- */
  const SYNODIC = 29.530588853, NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
  const moonPhase = ms => ((((ms - NEW_MOON) / 864e5 / SYNODIC) % 1) + 1) % 1; // 0 new, 0.5 full
  const moonLit = f => (1 - Math.cos(2 * Math.PI * f)) / 2; // the lit fraction of the disc
  // a night belongs to the date it starts on: before noon it is still the night before
  const nightOf = (day, t) => (t >= 720 ? [day.y, day.m, day.d] : shiftDate(day.y, day.m, day.d, -1));
  // Perseids on the nights of Aug 11–13, Geminids on the nights of Dec 13–14: [month, first, last, direction°]
  const SHOWERS = [[8, 11, 13, 28], [12, 13, 14, 152]];
  function showerAt(day, t) {
    if (day.meteors) return 28; // ?meteors=1
    const [, m, d] = nightOf(day, t), hit = SHOWERS.find(([sm, a, b]) => m === sm && d >= a && d <= b);
    return hit ? hit[3] : null;
  }
  // an aurora on about three clear winter nights a year
  const AURORA_ODDS = 0.08;
  function auroraAt(day, t) {
    if (day.weather !== 'clear') return false;
    if (day.aurora) return true; // ?aurora=1
    const [y, m, d] = nightOf(day, t);
    return (m === 12 || m <= 2) && weatherOn(y, m, d) === 'clear' && hash(`turner.haus aurora ${y}-${pad(m)}-${pad(d)}`) < AURORA_ODDS;
  }

  /* ---------- seasons and holidays ---------- */
  function seasonOn(y, m, d) {
    const md = m * 100 + d, tg = thanksgiving(y), x = yearDay(m, d), wd = weekday(y, m, d);
    const season = m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : md < 922 ? 'summer' : 'autumn';
    const lights = (m === 11 && d > tg) || m === 12 || (m === 1 && d <= 6); // the day after Thanksgiving through Jan 6
    return {
      season, lights,
      fall: season === 'autumn' ? clamp(0.4 + 0.6 * (x - 265) / 23) : 0, // leaves turn from Sep 22, fully by Oct 15
      dry: smooth(201, 222, x) * (1 - smooth(240, 256, x)), // the lawn browns from late July into early September
      fireflies: m >= 6 && m <= 8,
      smoke: m >= 10 || m <= 4, // the stove is lit October to April
      pumpkin: m === 10 && d >= 15,
      harvest: m === 11 && d >= tg - 3, // corn stalks and gourds from the Monday of Thanksgiving week to Nov 30
      wreath: lights, heart: m === 2 && d === 14, shamrock: m === 3 && d === 17,
      sleepIn: wd === 0 || wd === 6 || md === 101 || md === 704 || (m === 11 && d === tg) || md === 1225, // weekends and holidays
    };
  }
  const fireworksAt = (day, t) => (day.m === 7 && day.d === 4 && t >= day.sun.set + 15) || // Jul 4, dusk to midnight
    (day.m === 12 && day.d === 31 && t >= 1410) || (day.m === 1 && day.d === 1 && t < 30); // New Year, 23:30–00:30

  /* ---------- the artwork ----------
     daylight colour of each piece (a CSS variable of the same name) and how far away it is:
     0 = right here, 1 = lost in the haze */
  const ART = Object.entries({
    far: ['#97b9a8', 0.52], 'far-tree': ['#77a18c', 0.48], mid: ['#79ab6d', 0.34], 'mid-tree': ['#568c56', 0.3],
    near: ['#61a052', 0.1], fore: ['#3d7b42', 0.03], tuft: ['#2d6a36', 0.04], path: ['#e6cd9e', 0.06], stone: ['#cfc4b2', 0.05],
    wall: ['#b8472f', 0.05], 'wall-dark': ['#7f2c1e', 0.05], roof: ['#47415b', 0.05], 'roof-dark': ['#2f2b40', 0.05],
    trim: ['#f6f0e5', 0.05], door: ['#2e6b6a', 0.05], 'door-dark': ['#1d4848', 0.05], glass: ['#a9d0e2', 0.05],
    brick: ['#94402d', 0.05], 'brick-dark': ['#6e2c20', 0.05], trunk: ['#6b4a35', 0.05], leaf: ['#4e9150', 0.06],
    'leaf-hi': ['#69ab5d', 0.06], crown: ['#4e9150', 0.06], 'crown-hi': ['#69ab5d', 0.06], pine: ['#327455', 0.06],
    'pine-dark': ['#235a42', 0.06], bush: ['#4a8d48', 0.05], 'bush-hi': ['#64a65a', 0.05], fence: ['#f4eee2', 0.05],
    smoke: ['#eef0f5', 0.12], curtain: ['#efe0bd', 0.05], flower: ['#ff7e6e', 0.05], box: ['#7a5236', 0.05],
    bloom: ['#f3a5bd', 0.06], 'bloom-hi': ['#fff1f5', 0.06], snow: ['#f4f7fb', 0.05], iron: ['#2f2b40', 0.05],
    pumpkin: ['#e8781c', 0.05], 'pumpkin-dark': ['#c0581a', 0.05], stem: ['#5f6b2c', 0.05], carve: ['#3b1c0b', 0.05],
    'bulb-r': ['#d8403c', 0.05], 'bulb-y': ['#e8b43a', 0.05], 'bulb-g': ['#3a9a5a', 0.05], 'bulb-b': ['#3d7ed4', 0.05],
    rainier: ['#8796ac', 0.62], 'rainier-snow': ['#f5f8fc', 0.4], 'rainier-shade': ['#cdd7e5', 0.46], wreath: ['#2f6a3c', 0.05],
    'wreath-hi': ['#4f8f4f', 0.05], berry: ['#d23a3a', 0.05], heart: ['#e04a5c', 0.05], shamrock: ['#3f9a4c', 0.05],
    corn: ['#d2ae62', 0.05], 'corn-dark': ['#a5803c', 0.05], gourd: ['#e27b26', 0.05], 'gourd-2': ['#efe2bb', 0.05],
    'gourd-3': ['#7c9a3a', 0.05], umbrella: ['#e0ac2e', 0.05], 'umbrella-dark': ['#b8861d', 0.05],
  }).map(([name, [c, far]]) => [name, rgb(c), far]);

  // seasonal and weather tints of the daylight artwork: [target colour, amount]
  function artFor(cal, weather, linger) {
    const tint = {};
    if (cal.season === 'autumn') Object.assign(tint, { crown: ['#cf6f27', cal.fall], 'crown-hi': ['#efae3c', cal.fall], 'mid-tree': ['#a98a4c', 0.6 * cal.fall], bush: ['#82873f', 0.25 * cal.fall] });
    if (cal.season === 'spring') Object.assign(tint, { crown: ['#c7a0ab', 0.42], 'crown-hi': ['#e8c4cd', 0.42] });
    if (cal.season === 'winter') Object.assign(tint, { 'mid-tree': ['#62786a', 0.3] });
    if (cal.dry > 0) Object.assign(tint, { near: ['#bba65c', 0.72 * cal.dry], fore: ['#8e8043', 0.6 * cal.dry], tuft: ['#7e733a', 0.68 * cal.dry], mid: ['#afa669', 0.52 * cal.dry], far: ['#abad8b', 0.22 * cal.dry] });
    const dust = weather === 'snow' ? 1 : linger ? 0.4 : 0; // snow on the ground: a snow day, or a lighter dusting after one
    if (dust) {
      Object.assign(tint, { far: ['#e8eff5', 0.45 * dust], mid: ['#edf2f7', 0.58 * dust], near: ['#f2f6fa', 0.66 * dust], fore: ['#e2e9f0', 0.42 * dust], tuft: ['#f4f7fa', 0.5 * dust],
        path: ['#f3f6f9', 0.55 * dust], bush: ['#e8eef3', 0.35 * dust], 'bush-hi': ['#f4f7fa', 0.5 * dust], 'mid-tree': ['#e2e9ef', 0.35 * dust], 'far-tree': ['#e6edf2', 0.35 * dust] });
    }
    return ART.map(([name, base, far]) => [name, tint[name] ? unlab(mixLab(lab(base), lab(rgb(tint[name][0])), tint[name][1])) : base, far]);
  }

  // everything that depends only on the Washington date (opts: the ?aurora=1 / ?meteors=1 overrides)
  function dayOf(y, m, d, weather, opts = {}) {
    const sun = sunOn(y, m, d), cal = seasonOn(y, m, d);
    weather = weather || weatherOn(y, m, d);
    const linger = weather !== 'snow' && snowLingers(y, m, d);
    return { y, m, d, key: `${y}-${pad(m)}-${pad(d)}`, sun, keys: keyTimes(sun), cal, weather, linger,
      moon: moonLit(moonPhase(Date.UTC(y, m - 1, d, 20))), aurora: !!opts.aurora, meteors: !!opts.meteors, art: artFor(cal, weather, linger) };
  }

  // how dark it must be before each window lights up at dusk (the order they come on in)
  const LAMPS = { l2: 0.06, l1: 0.18, l1b: 0.28, l6: 0.36, l3: 0.45, l4: 0.58, l5: 0.74 };
  // the house goes to bed: windows go dark one by one from 23:00 (an hour and three quarters later on
  // New Year's Eve), then come back on one by one from 05:30 on weekdays, 75 minutes later on weekends
  // and holidays. Only the porch light stays on all night.
  const BEDTIME = { l2: 1380, l1b: 1387, l1: 1393, l6: 1400, l5: 1408, l3: 1416, l4: 1424 };
  const WAKE = { l4: 330, l6: 339, l2: 348, l3: 358, l1: 368, l1b: 379, l5: 389 };
  function awake(day, t) {
    const late = day.m === 12 && day.d === 31 ? 105 : 0, carry = day.m === 1 && day.d === 1 ? 105 : 0, slow = day.cal.sleepIn ? 75 : 0, out = {};
    for (const id in BEDTIME) {
      const on = WAKE[id] + slow, off = BEDTIME[id] + late, prev = BEDTIME[id] + carry - DAY;
      out[id] = Math.max(smooth(on, on + 1.5, t) * (1 - smooth(off, off + 1.5, t)), 1 - smooth(prev, prev + 1.5, t));
    }
    return out;
  }
  const INK_LIGHT = rgb('#fff7ea'), INK_DARK = rgb('#141b38'), MOONLIGHT = lab(rgb('#a9b8dc'));
  const ALPENGLOW = [['rainier-snow', '#ffad97', 0.62], ['rainier-shade', '#e88f9c', 0.5], ['rainier', '#9a6e88', 0.35]];
  const STOPS = [0, 0.42, 0.78, 1]; // where sky0…sky3 sit between the top and the horizon (see style.css)

  const skyAt = (sky, f) => {
    let i = 0;
    while (i < 2 && f > STOPS[i + 1]) i++;
    return unlab(mixLab(sky[i], sky[i + 1], clamp((f - STOPS[i]) / (STOPS[i + 1] - STOPS[i]))));
  };
  const bodyAt = p => ({ p: clamp(p, -0.2, 1.2), o: smooth(-0.05, 0.01, p) * (1 - smooth(0.99, 1.05, p)), alt: Math.sin(Math.PI * clamp(p)) });

  // an overcast sky: flatter, greyer, a touch blue; at night the clouds catch a little warm city glow
  function overcast(sky, snow) {
    const mean = sky.reduce((s, c) => s + c[0], 0) / sky.length;
    return sky.map((c, j) => {
      const L = (snow ? 0.13 : 0.06) + (mean + (c[0] - mean) * 0.45) * (snow ? 0.82 : 0.84);
      const glow = j === 3 ? 1 - smooth(0.25, 0.5, mean) : 0;
      return mixLab(c, [L + 0.03 * glow, c[1] * 0.12 + 0.008 * glow, c[2] * 0.12 - 0.012 + 0.025 * glow], snow ? 0.84 : 0.8);
    });
  }

  /* ---------- the scene at minute t of a day, as CSS custom properties plus a few flags ---------- */
  function compute(t, day, textAt) {
    t = wrap(t);
    const { sun, keys: T, cal } = day, wet = day.weather !== 'clear', snow = day.weather === 'snow';
    const x = t < T[0] ? t + DAY : t; // the small hours belong to the evening before
    let i = KEYS.length - 1, k = 0;
    if (x < T[T.length - 1]) { i = 0; while (T[i + 1] <= x) i++; k = (x - T[i]) / (T[i + 1] - T[i]); }
    const a = KEYS[i], b = KEYS[Math.min(i + 1, KEYS.length - 1)];
    const num = key => lerp(a[key], b[key], k);
    const col = key => mixLab(a[key], b[key], k);
    const v = {};

    let sky = a.sky.map((c, j) => mixLab(c, b.sky[j], k));
    if (wet) sky = overcast(sky, snow);
    sky.forEach((c, j) => { v['--sky' + j] = hex(unlab(c)); });

    // sun and moon ride the same arc; p = 0 on the left horizon, 1 on the right. The moon rises at
    // sunset and sets half an hour after the next sunrise.
    const sunB = bodyAt((t - sun.rise) / (sun.set - sun.rise));
    const moonB = bodyAt(((t < sun.set - 120 ? t + DAY : t) - sun.set) / (sun.rise + DAY + 30 - sun.set));
    const nightK = num('stars'), full = smooth(0.75, 0.97, day.moon), moonGlow = wet ? 0 : moonB.o * full * nightK;

    let amb = col('amb'), fog = col('fog'), fogK = num('fogK');
    if (wet) { amb = mixLab(amb, [amb[0] * (snow ? 0.97 : 0.9), 0, 0], 0.55); fog = mixLab(fog, sky[3], 0.6); fogK = Math.min(0.85, fogK * 1.4); }
    amb = mixLab(amb, MOONLIGHT, 0.3 * moonGlow); // a full moon silvers the scene
    const light = unlab(amb);
    for (const [name, base, far] of day.art) v['--' + name] = hex(unlab(mixLab(lab(base.map((c, j) => c * light[j])), fog, far * fogK)));

    // the mountain: hazed like the far hills, pink alpenglow just after sunset and before sunrise,
    // and at night only a faint ghost, brighter the more moon there is
    const peak = (c, w) => Math.max(0, 1 - Math.abs(t - c) / w);
    const alpen = smooth(0, 1, Math.max(peak(sun.set + 6 * sun.pm, 32 * sun.pm), peak(sun.rise - 6 * sun.am, 32 * sun.am)));
    if (alpen > 0) for (const [name, glow, kk] of ALPENGLOW) v['--' + name] = hex(unlab(mixLab(lab(rgb(v['--' + name])), lab(rgb(glow)), kk * alpen)));
    v['--alpen'] = alpen.toFixed(3);
    v['--rainier-o'] = lerp(1, 0.08 + 0.6 * moonB.o * day.moon, nightK).toFixed(3);

    let cloud = col('cloud'), cloudO = num('cloudO');
    if (wet) { cloud = mixLab(cloud, [Math.min(0.95, sky[1][0] * (snow ? 1.08 : 0.86)), 0, 0], 0.7); cloudO = Math.max(cloudO, 0.92); }
    v['--cloud'] = hex(unlab(cloud));
    v['--cloud-shade'] = hex(unlab(mixLab(cloud, sky[2], 0.35)));
    v['--cloud-o'] = cloudO.toFixed(3);
    v['--glow'] = hex(unlab(col('glow')));
    v['--glow-o'] = (num('glowO') * (wet ? 0.2 : 1)).toFixed(3);

    const dark = num('lights'); // 0 by day, 1 at night: the evening as the house feels it
    const stars = nightK * (wet ? 0.12 : 1) * (1 - 0.35 * moonGlow), lights = Math.max(dark, wet ? 0.22 : 0), up = awake(day, t);
    v['--stars'] = stars.toFixed(3);
    for (const id in LAMPS) v['--' + id] = (smooth(LAMPS[id] - 0.1, LAMPS[id] + 0.1, lights) * up[id]).toFixed(3);
    v['--porch'] = smooth(0.05, 0.85, dark).toFixed(3); // the pool of lantern light on the porch and path
    v['--lantern'] = (0.62 + 0.38 * smooth(0, 0.6, dark)).toFixed(3); // the lantern's halo: gentle by day
    // string lights glow from dusk until midnight (until 00:30 after New Year's Eve), on a timer
    const xmasOn = t >= 720 || (day.m === 1 && day.d === 1 && t < 30);
    v['--xmas'] = (xmasOn ? smooth(0.1, 0.6, Math.max(dark, wet ? 0.3 : 0)) : 0).toFixed(3);
    v['--moon-halo'] = (0.15 + 0.85 * full).toFixed(3);
    const aurora = auroraAt(day, t);
    v['--aurora'] = (aurora ? smooth(0.55, 0.95, nightK) : 0).toFixed(3);
    v['--jack'] = smooth(0.25, 0.8, dark).toFixed(3); // the jack-o'-lantern
    v['--ff'] = smooth(0.55, 0.95, num('stars')).toFixed(3); // fireflies
    v['--fw'] = (0.3 + 0.7 * smooth(0.2, 0.8, num('stars'))).toFixed(3); // fireworks
    v['--rain'] = hex(unlab(mixLab(sky[2], [0.97, 0, -0.01], 0.55)));

    v['--sun-p'] = sunB.p.toFixed(4);
    v['--sun-o'] = (sunB.o * (wet ? 0.35 : 1)).toFixed(3);
    v['--moon-p'] = moonB.p.toFixed(4);
    v['--moon-o'] = (moonB.o * (wet ? 0.3 : 1)).toFixed(3);
    v['--sun'] = hex(unlab(mixLab(lab(rgb('#ff8f57')), lab(rgb('#fff4d8')), smooth(0.02, 0.32, sunB.alt))));
    const active = sunB.o * (0.2 + sunB.alt) >= moonB.o * (0.2 + moonB.alt) ? sunB : moonB;
    v['--orb-p'] = active.p.toFixed(4);

    // text: pick the ink with the better worst-case contrast against the sky behind it; while the
    // sky is mid-tone, veil the upper sky (darker or lighter) until the text reaches 4.8:1
    const bgs = textAt.map(f => skyAt(sky, f));
    const worst = (ink, alpha = 0, veil = null) => Math.min(...bgs.map(bg => contrast(ink, veil ? bg.map((c, j) => lerp(c, veil[j], alpha)) : bg)));
    const lightInk = worst(INK_LIGHT) >= worst(INK_DARK);
    const ink = lightInk ? INK_LIGHT : INK_DARK, veil = lightInk ? [0.03, 0.04, 0.12] : [1, 1, 1];
    let alpha = 0;
    while (alpha < 0.6 && worst(ink, alpha, veil) < 4.8) alpha += 0.02;
    // the dot in "turner.haus" glows like a lit window at night and is rust-red by day; it is
    // pulled towards the ink colour whenever it would drop below 3.2:1
    const dotBase = lab(rgb(lightInk ? '#ffc061' : '#8a2e12')), inkLab = lab(ink);
    let dot = unlab(dotBase);
    for (let d = 0.1; d <= 1.001 && worst(dot, alpha, veil) < 3.2; d += 0.1) dot = unlab(mixLab(dotBase, inkLab, d));
    v['--ink'] = hex(ink);
    v['--ink-inv'] = hex(lightInk ? INK_DARK : INK_LIGHT);
    v['--halo'] = lightInk ? 'rgb(8 12 32 / .35)' : 'rgb(255 255 255 / .3)';
    v['--scrim'] = `rgb(${veil.map(c => Math.round(c * 255)).join(' ')} / ${alpha.toFixed(2)})`;
    v['--dot'] = hex(dot);
    v['--dot-glow'] = lightInk ? 'rgb(255 176 74 / .55)' : 'transparent';

    const shower = showerAt(day, t), on = b => (b ? '1' : '0');
    const flags = {
      night: on(stars > 0.001), season: cal.season, weather: day.weather, linger: on(day.linger), lights: on(cal.lights),
      pumpkin: on(cal.pumpkin), harvest: on(cal.harvest), heart: on(cal.heart), shamrock: on(cal.shamrock),
      fireflies: on(cal.fireflies && !wet && nightK > 0.3), moths: on(!wet && dark > 0.3), fireworks: on(fireworksAt(day, t)),
      smoke: !cal.smoke ? '0' : dark > 0.5 || snow ? '2' : '1', // thicker on cold nights and snow days
      meteors: !wet && shower != null && nightK > 0.6 ? (t < 720 ? '2' : '1') : '0', // busier after midnight
      aurora: on(aurora && nightK > 0.5),
    };
    return { v, flags };
  }
  // @model-end

  /* ======================= the page ======================= */
  const doc = document;
  const root = doc.documentElement;

  /* ---------- pins for testing: ?d=YYYY-MM-DD (Washington date), ?t=HH:MM or a name, ?w=clear|rain|snow ---------- */
  const parseTime = v => {
    if (!v) return null;
    v = v.trim().toLowerCase();
    if (namedTime(v, { rise: 360, set: 1140, noon: 750, am: 1, pm: 1 }) != null) return v;
    const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?$/.exec(v);
    if (!m || +m[1] > 24 || +(m[2] || 0) > 59) return null;
    return wrap(+m[1] * 60 + +(m[2] || 0));
  };
  const parseDate = v => {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec((v || '').trim());
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    return y >= 1970 && y <= 2200 && mo >= 1 && mo <= 12 && d >= 1 && d <= monthDays(y, mo) ? { y, m: mo, d } : null;
  };
  let query = null;
  try { query = new URLSearchParams(location.search); } catch (e) { /* ignore */ }
  const ask = k => (query && query.get(k)) || '';
  const pinTime = parseTime(ask('t')), pinDate = parseDate(ask('d'));
  const pinWeather = ['clear', 'rain', 'snow'].includes(ask('w').toLowerCase()) ? ask('w').toLowerCase() : null;
  const pinSky = { aurora: ask('aurora') === '1', meteors: ask('meteors') === '1' }; // ?aurora=1, ?meteors=1

  // the Washington date (pinned or today) and the minute to show
  let day = null;
  function today() {
    const now = homeClock(Date.now()), date = pinDate || now;
    if (!day || day.y !== date.y || day.m !== date.m || day.d !== date.d) day = dayOf(date.y, date.m, date.d, pinWeather, pinSky);
    return now;
  }
  const baseTime = () => {
    const now = today();
    if (pinTime == null) return now.t;
    return typeof pinTime === 'number' ? pinTime : namedTime(pinTime, day.sun);
  };

  let textAt = [0.12, 0.26, 0.42]; // where the text sits, as fractions of the way down to the horizon
  const meta = doc.querySelector('meta[name="theme-color"]');
  let ui = null; // filled in once the DOM is ready
  let sceneT = baseTime();
  let flags = {};

  function render(t) {
    sceneT = wrap(t);
    const { v, flags: f } = compute(sceneT, day, textAt);
    for (const key in v) root.style.setProperty(key, v[key]);
    for (const key in f) if (root.dataset[key] !== f[key]) root.dataset[key] = f[key];
    if (meta) meta.content = v['--sky0'];
    flags = f;
    if (ui) {
      syncFx();
      const [name] = nextPhase(sceneT, day.sun);
      if (ui.next !== name) {
        ui.next = name;
        ui.orb.setAttribute('aria-label', `Fast-forward to ${name}`);
        ui.orb.dataset.hint = `Fast-forward to ${name}`;
      }
    }
  }

  render(sceneT); // runs in <head>, so the first paint already shows the right time of day

  /* ---------- the moon shows its real phase for the date (never thinner than a sliver) ---------- */
  function moonShape(ms) {
    const f = clamp(moonPhase(ms), 0.12, 0.88);
    const R = 46, c = Math.cos(2 * Math.PI * f), waxing = f < 0.5;
    return `M0 ${-R}A${R} ${R} 0 0 ${waxing ? 1 : 0} 0 ${R}A${(Math.abs(c) * R).toFixed(2)} ${R} 0 0 ${(c > 0) === waxing ? 0 : 1} 0 ${-R}Z`;
  }

  /* ---------- particles: drizzle, snow, petals, leaves, fireflies, fireworks ---------- */
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let rngSeed = 1;
  const rand = () => { rngSeed = (rngSeed * 16807) % 2147483647; return (rngSeed - 1) / 2147483646; };
  const make = (tag, cls, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const set = (e, props) => { for (const k in props) e.style.setProperty(k, props[k]); return e; };
  const fx = {};
  const FX = {
    rain() {
      const box = make('div', 'fx fx-rain'), n = Math.round(clamp(innerWidth / 18, 28, 90, 0));
      for (let i = 0; i < n; i++) {
        const dur = 0.55 + rand() * 0.4;
        set(make('i', '', box), { left: `${(rand() * 118 - 4).toFixed(2)}%`, '--len': `${(12 + rand() * 12).toFixed(1)}px`,
          'animation-duration': `${dur.toFixed(2)}s`, 'animation-delay': `${(-rand() * dur).toFixed(2)}s`, opacity: (0.45 + rand() * 0.55).toFixed(2) });
      }
      return box;
    },
    snow() {
      const box = make('div', 'fx fx-snow'), n = Math.round(clamp(innerWidth / 26, 22, 64, 0));
      for (let i = 0; i < n; i++) {
        const dur = 9 + rand() * 9, flake = make('b', '', box);
        set(flake, { left: `${(rand() * 104 - 2).toFixed(2)}%`, 'animation-duration': `${dur.toFixed(1)}s`, 'animation-delay': `${(-rand() * dur).toFixed(1)}s` });
        set(make('i', '', flake), { '--r': `${(2 + rand() * 3.2).toFixed(1)}px`, 'animation-duration': `${(2.6 + rand() * 2.4).toFixed(1)}s`,
          'animation-delay': `${(-rand() * 4).toFixed(1)}s`, opacity: (0.65 + rand() * 0.35).toFixed(2) });
      }
      return box;
    },
    // petals and leaves leave the big tree by the house (land units: 700 × 900, tree at x 170)
    petals() { return FX.drift('fx-petals', 9, 5.5); },
    leaves() { return FX.drift('fx-leaves', 8, 7); },
    drift(cls, n, size) {
      const box = make('div', `fx-land ${cls}`);
      for (let i = 0; i < n; i++) {
        const dur = 8 + rand() * 7, p = make('b', '', box);
        set(p, { left: `${((112 + rand() * 120) / 7).toFixed(2)}%`, top: `${((548 + rand() * 80) / 9).toFixed(2)}%`,
          '--dx': (40 + rand() * 150).toFixed(0), '--dy': (110 + rand() * 90).toFixed(0), '--sz': (size * (0.75 + rand() * 0.5)).toFixed(1),
          'animation-duration': `${dur.toFixed(1)}s`, 'animation-delay': `${(-rand() * dur).toFixed(1)}s` });
        set(make('i', `c${i % 3}`, p), { 'animation-duration': `${(1.6 + rand() * 1.6).toFixed(1)}s`, 'animation-delay': `${(-rand() * 2).toFixed(1)}s` });
      }
      return box;
    },
    fireflies() {
      const box = make('div', 'fx-land fx-fireflies');
      const spots = [[60, 250, 640, 735], [-260, 120, 700, 790], [500, 760, 670, 760], [140, 620, 770, 850], [820, 1000, 700, 780]];
      for (let i = 0; i < 16; i++) {
        const [x0, x1, y0, y1] = spots[i % spots.length], f = make('b', '', box);
        set(f, { left: `${((x0 + rand() * (x1 - x0)) / 7).toFixed(2)}%`, top: `${((y0 + rand() * (y1 - y0)) / 9).toFixed(2)}%`,
          '--wx': (rand() * 40 - 20).toFixed(0), '--wy': (rand() * 24 - 14).toFixed(0), '--wx2': (rand() * 40 - 20).toFixed(0), '--wy2': (rand() * 24 - 12).toFixed(0),
          'animation-duration': `${(7 + rand() * 7).toFixed(1)}s`, 'animation-delay': `${(-rand() * 10).toFixed(1)}s` });
        set(make('i', '', f), { 'animation-duration': `${(2.4 + rand() * 2.6).toFixed(1)}s`, 'animation-delay': `${(-rand() * 4).toFixed(1)}s` });
      }
      return box;
    },
    // shooting stars in the band under the text, and in the corner of the sky they streak away from
    meteors() {
      const box = make('div', 'fx fx-meteors'), dir = showerAt(day, sceneT) ?? 28, n = +flags.meteors * 2;
      const spawn = m => {
        const w = innerWidth, hz = horizon(), corner = rand() < 0.35;
        const x = corner ? (dir < 90 ? 0.72 + rand() * 0.2 : 0.08 + rand() * 0.2) * w : rand() * w;
        const top = corner ? 8 + rand() * hz * 0.3 : textBottom + 16 + rand() * Math.max(12, hz * 0.82 - textBottom - 16);
        set(m, { left: `${x.toFixed(0)}px`, top: `${top.toFixed(0)}px`, rotate: `${(dir + rand() * 14 - 7).toFixed(1)}deg` });
      };
      for (let i = 0; i < n; i++) {
        const m = set(make('b', '', box), { '--dur': `${(8 + rand() * 7).toFixed(1)}s`, '--delay': `${(-rand() * 14).toFixed(1)}s`,
          '--len': `${Math.round(clamp(innerWidth * 0.08, 50, 120, 0) * (0.7 + rand() * 0.6))}px` });
        spawn(m);
        make('i', '', m).addEventListener('animationiteration', () => spawn(m));
      }
      box.rate = flags.meteors;
      return box;
    },
    // a soft green and pink curtain low over the hills
    aurora() {
      const box = make('div', 'fx-aurora');
      for (let i = 0; i < 3; i++) set(make('i', `a${i}`, box), { 'animation-delay': `${(-i * 9 - rand() * 6).toFixed(1)}s` });
      return box;
    },
    // fireworks burst over the hills, below the wordmark, in the left and right thirds of the sky
    fireworks() {
      const box = make('div', 'fx fx-fireworks'), colours = ['#ffd36b', '#ff7d8e', '#7fe3d4', '#b9a2ff', '#fff1d6', '#ffa25c'];
      const place = (burst, n) => {
        const w = innerWidth, top = textBottom + 36, bottom = Math.max(top + 40, horizon() - 30);
        const r = clamp(Math.min(w * 0.07, (bottom - top) * 0.55), 34, 96, 0);
        const side = n % 2 ? 1 : 0, x = side ? 0.64 + rand() * 0.26 : 0.1 + rand() * 0.26;
        set(burst, { left: `${(x * w).toFixed(0)}px`, top: `${(top + r * 0.6 + rand() * Math.max(0, bottom - top - r * 1.2)).toFixed(0)}px`,
          '--r': `${r.toFixed(0)}px`, '--c': colours[Math.floor(rand() * colours.length)] });
      };
      const bursts = [];
      for (let b = 0; b < (innerWidth < 640 ? 2 : 3); b++) {
        const burst = make('div', 'burst', box), sparks = 16;
        set(burst, { '--delay': `${(-b * 1.15 - rand() * 0.4).toFixed(2)}s`, '--dur': `${(3.1 + b * 0.37).toFixed(2)}s` });
        let n = b;
        place(burst, n);
        for (let s = 0; s < sparks; s++) make('i', '', set(make('b', '', burst), { rotate: `${(s * 360 / sparks + rand() * 8).toFixed(1)}deg` }));
        burst.querySelector('i').addEventListener('animationiteration', () => place(burst, ++n));
        bursts.push(burst);
      }
      box.place = () => bursts.forEach((burst, i) => place(burst, i)); // after a resize or font swap
      return box;
    },
  };
  function syncFx() {
    const scene = doc.querySelector('.scene'), land = scene && scene.querySelector('.land');
    if (!land) return;
    const want = {
      rain: day.weather === 'rain', snow: day.weather === 'snow', petals: day.cal.season === 'spring',
      leaves: day.cal.season === 'autumn', fireflies: flags.fireflies === '1', fireworks: flags.fireworks === '1',
      meteors: flags.meteors !== '0', aurora: flags.aurora === '1',
    };
    if (fx.meteors && fx.meteors.rate !== flags.meteors) { fx.meteors.remove(); delete fx.meteors; } // after midnight: busier
    for (const kind in want) {
      if (want[kind] && !fx[kind]) {
        rngSeed = 1 + (hash(day.key + kind) * 2147483645 | 0);
        fx[kind] = FX[kind]();
        scene.insertBefore(fx[kind], ['fireworks', 'aurora', 'meteors'].includes(kind) ? land : land.nextSibling);
      } else if (!want[kind] && fx[kind]) {
        fx[kind].remove();
        delete fx[kind];
      }
    }
  }

  /* ---------- the home-time line: Washington's time and date, refreshed every minute ---------- */
  function showTime() {
    if (!ui || !ui.when) return;
    const t = baseTime(), label = clockLabel(t), date = dateLabel(day.m, day.d);
    if (ui.when.dataset.text === label + date) return;
    ui.when.dataset.text = label + date;
    const off = pinTime == null && !pinDate ? homeClock(Date.now()).off : zoneOffset(Date.UTC(day.y, day.m - 1, day.d) + (Math.floor(t) + 480) * 6e4);
    const h = Math.floor(wrap(t) / 60), m = Math.floor(wrap(t) % 60);
    ui.whenTime.textContent = label;
    ui.whenTime.setAttribute('datetime', `${day.key}T${pad(h)}:${pad(m)}${off < 0 ? '-' : '+'}${pad(Math.abs(off) / 60)}:00`);
    ui.whenDate.textContent = date;
    ui.when.hidden = false;
  }

  /* ---------- interaction: the sun/moon button, arrow keys, "back to now" ---------- */
  let previewing = false, frame = 0;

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
    const phase = phaseOf(target, day.sun);
    ui.chipTime.textContent = `Previewing ${clockLabel(target)} · ${phase}`;
    ui.chip.hidden = false;
    ui.say.textContent = `Showing ${phase}, ${clockLabel(target)}`;
    travel(target, shortest);
  }

  function back() {
    if (!previewing) return;
    ui.returning = true;
    ui.say.textContent = pinTime == null ? 'Back to the current time' : `Back to ${clockLabel(baseTime())}`;
    travel(baseTime(), true);
  }

  let lastKey = '';
  function tick() {
    if (doc.hidden) return;
    const t = baseTime();
    if (day.key !== lastKey) { // a new day in Washington (or the first): moon, weather, particles
      lastKey = day.key;
      const shape = doc.getElementById('moon-shape');
      if (shape) shape.setAttribute('d', moonShape(Date.UTC(day.y, day.m - 1, day.d) + (t + 480) * 6e4));
    }
    showTime();
    if (!previewing) render(t);
  }

  let textBottom = 0;
  const horizon = () => { const land = doc.querySelector('.land'); if (!land) return innerHeight * 0.6; const box = land.getBoundingClientRect(); return box.bottom - (box.width / 700) * 430; };
  function measure() {
    const marks = [...doc.querySelectorAll('.hero-inner > *')].filter(el => el.offsetHeight);
    const hz = horizon();
    if (!marks.length || hz <= 0) return;
    const top = marks[0].getBoundingClientRect().top, bottom = marks[marks.length - 1].getBoundingClientRect().bottom;
    textAt = [top, (top + bottom) / 2, bottom].map(y => clamp(y / hz, 0, 1));
    textBottom = bottom;
    root.style.setProperty('--txt-b', `${Math.round(bottom)}px`);
    if (fx.fireworks) fx.fireworks.place();
  }

  function init() {
    const orb = doc.querySelector('.orb'), chip = doc.querySelector('.chip');
    if (!orb || !chip) return;
    const when = doc.querySelector('.when');
    ui = { orb, chip, chipTime: chip.querySelector('.chip-time'), say: doc.getElementById('announce'), next: '', returning: false,
      when, whenTime: when && when.querySelector('time'), whenDate: when && when.querySelector('.when-date') };
    doc.querySelectorAll('.year').forEach(el => { el.textContent = String(homeClock(Date.now()).y); });
    showTime(); // the line first, so the text block is measured with it
    measure();
    tick();
    orb.hidden = false;
    orb.addEventListener('click', () => preview(nextPhase(sceneT, day.sun)[1]));
    chip.querySelector('.chip-back').addEventListener('click', back);
    addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        preview(Math.round((sceneT + (e.key === 'ArrowRight' ? 60 : -60)) / 30) * 30, true);
      } else if (e.key === 'Escape') back();
    });
    let resizeTimer = 0;
    addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { measure(); render(sceneT); }, 120);
    });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(() => { measure(); render(sceneT); });
    const everyMinute = () => { tick(); setTimeout(everyMinute, 60050 - (Date.now() % 60000)); };
    setTimeout(everyMinute, 60050 - (Date.now() % 60000));
    doc.addEventListener('visibilitychange', tick);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
