'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '$' + n.toLocaleString('en-AU', Number.isInteger(n) ? {} : {minimumFractionDigits:2, maximumFractionDigits:2});
const round = n => '$' + Math.round(n).toLocaleString('en-AU');
const time = m => { const h = Math.floor(m / 60) % 24, x = m % 60; return (h % 12 || 12) + (x ? ':' + String(x).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm'); };
const dist = m => m < 975 ? Math.round(m / 50) * 50 + ' m' : (m / 1000).toFixed(1) + ' km';

/* ---------- state ---------- */
const START = {adults: 6, kids: [8, 4], budget: null, arrive: 900, cat: 'all', chips: [], sort: 'best', pin: 'cost', load: [], saved: []};
const ARRIVE = [540, 660, 780, 900, 1020, 1140];
const fresh = () => ({...START, kids: [...START.kids], chips: [], load: [], saved: []});
let S = fresh();
const save = () => { try { localStorage.setItem('harbour-night', JSON.stringify(S)); } catch {} };
const people = () => S.adults + S.kids.length;

/* ---------- cost: every total is the sum of the lines shown ---------- */
function cost(s) {
  const p = s.price, lines = [], n = people();
  if (p.kind === 'free') return {total: 0, lines: [[`Entry for ${n}`, 0]]};
  if (p.kind === 'unknown') return {total: null, lines: []};
  if (p.kind === 'person' && p.family) { // use as many family tickets as save money
    const g = p.family, kid = p.bands[0][1], f = g.price < g.adults * p.adult + g.kids * kid ? Math.min(Math.floor(S.adults / g.adults), Math.floor(S.kids.length / g.kids)) : 0, a = S.adults - f * g.adults, k = S.kids.length - f * g.kids;
    if (f) lines.push([`${f} family ticket${f > 1 ? 's' : ''}`, f * g.price]);
    if (a) lines.push([`${a} adult${a > 1 ? 's' : ''} × ${money(p.adult)}`, a * p.adult]);
    if (k) lines.push([`${k} child${k > 1 ? 'ren' : ''} × ${money(kid)}`, k * kid]);
  } else if (p.kind === 'person') {
    lines.push([`${S.adults} adult${S.adults > 1 ? 's' : ''} × ${money(p.adult)}`, S.adults * p.adult]);
    const by = new Map();
    for (const a of S.kids) { const c = p.bands.find(b => a <= b[0])[1]; by.set(c, (by.get(c) || 0) + 1); }
    for (const [c, k] of by) lines.push([`${k} child${k > 1 ? 'ren' : ''} × ${c ? money(c) : 'free'}`, k * c]);
  }
  if (p.kind === 'site') {
    const [[a, pa], [b, pb]] = p.sites; let best = null;
    for (let i = 0; i <= Math.ceil(n / a); i++) { const j = Math.max(0, Math.ceil((n - i * a) / b)), t = i * pa + j * pb; if (!best || t < best.t) best = {i, j, t}; }
    if (best.i) lines.push([`${best.i} × ${a}-person site`, best.i * pa]);
    if (best.j) lines.push([`${best.j} × ${b}-person site`, best.j * pb]);
  }
  if (p.kind === 'boat') {
    if (n > p.max) return {total: null, lines: [], over: p.max};
    lines.push([`Whole boat, up to ${p.upto}`, p.base]);
    if (n > p.upto) lines.push([`${n - p.upto} extra × ${money(p.extra)}`, (n - p.upto) * p.extra]);
  }
  return {total: Math.round(lines.reduce((t, l) => t + l[1], 0) * 100) / 100, lines};
}
const each = s => { const c = cost(s).total; return c === null ? null : c / people(); };
const gone = s => s.status === 'sold' || s.status === 'ballot';
const lateFor = s => s.full !== null && s.full <= S.arrive;
const tooYoung = s => S.kids.length > 0 && s.minAge > 0;
const fillText = s => `Full by ${time(s.full)}${s.fullYear ? ' in ' + s.fullYear : ''}`;
const STATUS = {sold: 'Sold out for 2026', ballot: 'Ballot closed', tickets: 'Tickets on sale', walkin: 'No ticket needed', unchecked: 'Availability not checked'};
const ALC = {none: 'Alcohol-free', byo: 'BYO alcohol', sale: 'Bar, no BYO', ask: 'Ask about drinks'};

/* ---------- the carry: how far your group hauls its things ---------- */
const LOADS = {esky: 'Esky and chairs', pram: 'Pram'};
const PACE = load => load.length ? 55 : 75; // metres a minute, slower when loaded
const LIMIT = load => load.includes('esky') ? 700 : load.includes('pram') ? 1200 : 1500; // our rule of thumb for an easy carry
// The Bridge walkway shuts at 6pm, so a walk between the north and south shores no longer works after that.
const northSide = (lat, lng) => lat > -33.83 || (lng > 151.188 && lng < 151.197 && lat > -33.8505) || (lng < 151.2685 && lat > -33.845) || (lng > 151.195 && lng < 151.2685 && lat > -33.8535);
const acrossBridge = (car, s) => northSide(car.lat, car.lng) !== northSide(...CARRY[s.id].legs[0].line.at(-1));
let park = null; // {lat, lng, m: {spot id: metres}}, never saved
// Some places turn you away, or their last ferry leaves, before the time you plan to arrive.
const missed = (s, arrive = S.arrive) => CARRY[s.id].last !== undefined && arrive > CARRY[s.id].last;
// The shortest walk that still works at the hour you arrive, or when the gates open if that is later.
function walk(s, arrive = S.arrive, load = S.load, car = park) {
  const c = CARRY[s.id], at = Math.max(arrive, s.open ?? 0), pram = load.includes('pram');
  if (missed(s, arrive)) return null;
  let w = null;
  if (car) { if (car.m[s.id] != null && !(at >= 1080 && acrossBridge(car, s))) w = {m: car.m[s.id], from: 'your car', short: 'your car', stairs: null, leg: null}; }
  else for (const l of c.legs) {
    if (at >= l.to || at < (l.fr ?? 0)) continue;
    const round = pram && l.s > 0 && l.flat, q = {m: round ? l.flat : l.m, stairs: round ? 0 : l.s, from: l.n, short: l.k === 'bus' && l.n !== 'Manly Wharf' ? 'bus stop' : l.n.replace(/ station$/, ''), leg: l, line: round ? l.fline : l.line};
    const rank = v => v.m + (pram && v.stairs ? 1e5 : 0);
    if (!w || rank(q) < rank(w)) w = q;
  }
  if (!w) return null;
  w.min = Math.max(1, Math.round(w.m / PACE(load))); w.block = pram && w.stairs > 0; w.unsure = pram && w.stairs === null; w.easy = w.m <= LIMIT(load) && !w.block && !w.unsure;
  return w;
}
const PARK = {closed: "Don't plan to drive", slim: "Don't count on parking", book: 'Parking must be pre-booked', boat: 'No parking at the spot'};
const roadsOpen = s => { const c = CARRY[s.id]; return c.car !== 'boat' && c.shut !== null && Math.max(S.arrive, s.open ?? 0) < c.shut; };
const shutText = c => c.shut === null ? '' : c.shut === 0 ? 'Nearby roads start closing the night before' : `Nearby roads start closing at ${time(c.shut)}`;

/* ---------- filters ---------- */
const ICON = {
  all: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.5 3.5M14.9 14.9l3.5 3.5M18.4 5.6l-3.5 3.5M9.1 14.9l-3.5 3.5"/>',
  free: '<path d="M12 21v-7M12 14c-5 0-7-2-7-5s3-6 7-6 7 3 7 6-2 5-7 5ZM7 21h10"/>',
  day: '<path d="M3 12h18l-2 8H5ZM8 12c0-6 8-6 8 0M9 15v2M15 15v2"/>',
  ticket: '<path d="M3 7h18v3.5a1.5 1.5 0 0 0 0 3V17H3v-3.500a1.500 1.500 0 0 0 0-3ZM14 7v10"/>',
  island: '<path d="M3 18c2 0 2 1.500 4.500 1.500S10 18 12 18s2 1.500 4.500 1.500S19 18 21 18M6 15c1-3 11-3 12 0M12 13V6M12 6c-2-2-4-1-5 1M12 6c2-2 4-1 5 1"/>',
  camp: '<path d="M12 4 3 20h18ZM12 11l-4 9M12 11l4 9"/>',
  boat: '<path d="M3 15h18l-3 5H6ZM11 12V3l-6 9ZM14 12V6l5 6Z"/>'
};
const CATS = [
  ['all', 'All', () => true], ['free', 'Free spots', s => s.group === 'free'],
  ['day', 'All-day picnic', s => s.group === 'free' && s.open <= 600],
  ['ticket', 'Ticketed', s => s.group === 'ticket'], ['island', 'Harbour islands', s => s.group === 'island' || s.id === 'cockatoo-island'],
  ['camp', 'Overnight camping', s => s.group === 'camp'], ['boat', 'Boats', s => s.group === 'boat']
];
const CHIPS = [
  ['open', () => 'Not sold out', s => s.status === 'walkin' || s.status === 'tickets'],
  ['late', () => `Skip spots full by ${time(S.arrive)}`, s => !lateFor(s)],
  ['view', () => 'No view limits listed', s => s.group !== 'boat' && !s.partial && !s.own && !s.viewNote],
  ['near', () => 'Within 1 km of the Bridge', s => s.km !== null && s.km <= 1000 && !s.own],
  ['carry', () => park ? 'Easy carry from your car' : 'Easy carry', s => !!walk(s)?.easy],
  ['flat', () => 'No stairs mapped on the walk', s => walk(s)?.stairs === 0],
  ['road', () => 'Nearby roads open when I arrive', roadsOpen],
  ['byo', () => 'BYO alcohol', s => s.alcohol === 'byo'],
  ['dry', () => 'Alcohol-free', s => s.alcohol === 'none'],
  ['acc', () => 'Accessible viewing area', s => s.access],
  ['loo', () => 'Accessible toilets', s => s.toilets === 2],
  ['back', () => 'No re-entry ban listed', s => s.group !== 'boat' && !s.noReentry],
  ['shade', () => 'No sunshade ban listed', s => s.group !== 'boat' && !s.rules.includes('No sunshades')],
  ['big', () => 'Holds 5,000+', s => s.cap >= 5000],
  ['small', () => 'Under 1,000 people', s => s.cap !== null && s.cap < 1000]
];
try { // take only valid saved values, so a damaged or old entry cannot break the page
  const o = JSON.parse(localStorage.getItem('harbour-night') || '{}') || {}, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const list = (v, ok) => Array.isArray(v) ? [...new Set(v)].filter(ok) : [];
  if (int(o.adults, 1, 40)) S.adults = o.adults;
  if (Array.isArray(o.kids) && o.kids.length <= 12 && o.kids.every(a => int(a, 0, 17))) S.kids = o.kids;
  if (o.budget === null || int(o.budget, 0, 1e5)) S.budget = o.budget;
  if (ARRIVE.includes(o.arrive)) S.arrive = o.arrive;
  if (CATS.some(c => c[0] === o.cat)) S.cat = o.cat;
  if (['best', 'price', 'full', 'near', 'carry', 'cap'].includes(o.sort)) S.sort = o.sort;
  if (['cost', 'full', 'km', 'carry'].includes(o.pin)) S.pin = o.pin;
  S.load = list(o.load, k => Object.hasOwn(LOADS, k));
  S.saved = list(o.saved, id => SPOTS.some(s => s.id === id)); S.chips = list(o.chips, id => CHIPS.some(c => c[0] === id));
} catch {}
let map, bounds = null;
const inArea = s => !bounds || bounds.contains([s.lat, s.lng]);
const inBudget = s => { if (S.budget === null) return true; const e = each(s); return e !== null && e <= S.budget; };
const fits = s => !cost(s).over && !tooYoung(s);
const base = s => CATS.find(c => c[0] === S.cat)[2](s) && fits(s) && inBudget(s) && inArea(s);
const passes = (s, ids) => ids.every(id => CHIPS.find(c => c[0] === id)[2](s));
const SORT = {
  best: s => (missed(s) ? 9e5 : 0) + (gone(s) ? 1e6 : s.status === 'unchecked' ? 5e5 : 0) + (s.own ? 2e5 : 0) + (s.toilets === 0 && S.kids.length ? 3000 : 0) + (lateFor(s) ? 1e5 : 0) + (s.partial ? 2e4 : 0) + (s.group === 'free' && s.full === null ? 1000 : 0) + (s.km ?? 3000),
  price: s => cost(s).total ?? 1e9, full: s => s.full === null ? 1e4 : -s.full, near: s => s.km ?? 1e9, carry: s => { const w = walk(s); return w ? w.m + (w.block ? 1e5 : 0) : 1e9; }, cap: s => -(s.cap ?? 0)
};
const results = () => SPOTS.filter(s => base(s) && passes(s, S.chips)).sort((a, b) => SORT[S.sort](a) - SORT[S.sort](b) || (a.km ?? 1e9) - (b.km ?? 1e9));

/* ---------- pieces ---------- */
// Drawn scenes, not photos. The Bridge is drawn larger the closer the spot is.
const SKY = [['#141a45', '#b13a73'], ['#0f2350', '#d2674f'], ['#1b1546', '#7a3f9d'], ['#0c2a4a', '#2f8a93']];
const HUE = ['#ffd166', '#ff7aa8', '#8be0ff', '#ffffff', '#c6a1ff'];
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${SKY.map(([a, b], i) => `<linearGradient id="sky${i}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('')}<linearGradient id="sea" x2="0" y2="1"><stop stop-color="#2b3f74"/><stop offset="1" stop-color="#0d1838"/></linearGradient></defs></svg>`);
function art(s) {
  let seed = [...s.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = (a, b) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (seed / 4294967296) * (b - a); };
  const pick = a => a[Math.floor(rnd(0, a.length))], f = n => n.toFixed(1), H = 215;
  const near = s.km === null ? 700 : s.km, w = Math.max(70, Math.min(330, 390 - near * .11)), cx = s.km === null || s.lng < 151.2108 ? 245 : 155, h = w * .36;
  let o = `<rect width="400" height="340" fill="url(#sky${Math.floor(rnd(0, 4))})"/>`;
  for (let i = 0; i < 4; i++) { const x = rnd(40, 360), y = rnd(30, 100), R = rnd(20, 48), c = pick(HUE), n = 14; let p = '';
    for (let k = 0; k < n; k++) { const a = k / n * 6.283; p += `M${f(x + Math.cos(a) * R * .3)} ${f(y + Math.sin(a) * R * .3)}L${f(x + Math.cos(a) * R)} ${f(y + Math.sin(a) * R)}`; }
    o += `<path d="${p}" stroke="${c}" stroke-width="2.200" stroke-linecap="round"/><circle cx="${f(x)}" cy="${f(y)}" r="2.500" fill="${c}"/>`; }
  let city = `M0 ${H}`; for (let x = 0; x < 400;) { const q = rnd(12, 26), t = H - rnd(6, 34); city += `V${f(t)}h${f(q)}`; x += q; } o += `<path d="${city}V${H}Z" fill="#101a3d" opacity=".75"/>`;
  const L0 = cx - w / 2, R0 = cx + w / 2, dk = H - h * .3, y = t => H - h * .3 + h * .12 - h * 1.05 * (1 - (2 * t - 1) ** 2), y2 = t => H - h * .3 + h * .3 - h * 1.02 * (1 - (2 * t - 1) ** 2);
  const bridge = !s.own && (s.km === null || s.km < 6000);
  let a1 = '', a2 = '', ribs = ''; for (let i = 0; i <= 20; i++) { const t = i / 20, x = L0 + w * t; a1 += (i ? 'L' : 'M') + f(x) + ' ' + f(y(t)); a2 += (i ? 'L' : 'M') + f(x) + ' ' + f(y2(t)); if (i && i < 20) ribs += `M${f(x)} ${f(y(t))}V${f(Math.max(dk, y2(t)))}`; }
  const k = Math.max(1.2, w / 95);
  if (bridge) o += `<g stroke="#070d24" fill="none"><path d="${a1}" stroke-width="${f(k * 1.3)}"/><path d="${a2}" stroke-width="${f(k)}"/><path d="${ribs}" stroke-width="${f(k * .45)}"/><path d="M${f(L0 - 40)} ${f(dk)}H${f(R0 + 40)}" stroke-width="${f(k * 1.5)}"/></g>` + [L0, R0].map(x => `<rect x="${f(x - w * .035)}" y="${f(dk - h * .3)}" width="${f(w * .07)}" height="${f(H - dk + h * .3)}" fill="#c9b59a"/>`).join('');
  o += `<rect y="${H}" width="400" height="125" fill="url(#sea)"/>`;
  for (let i = 0; i < 16; i++) { const x = rnd(0, 380), yy = rnd(H + 6, 285); o += `<path d="M${f(x)} ${f(yy)}h${f(rnd(10, 36))}" stroke="${pick(HUE)}" stroke-width="2" opacity=".4"/>`; }
  const tree = (x, b, z) => `<path d="M${x} ${b}v${-34 * z}" stroke="#1a1230" stroke-width="${5 * z}"/><circle cx="${x}" cy="${b - 50 * z}" r="${23 * z}" fill="#123a35"/><circle cx="${x + 15 * z}" cy="${b - 38 * z}" r="${16 * z}" fill="#0f302d"/>`;
  const crowd = (n, base) => { let q = ''; for (let i = 0; i < n; i++) { const x = rnd(8, 392), b = base + rnd(-4, 14); q += `<path d="M${f(x - 8)} ${f(b + 20)}c0-19 16-19 16 0z" fill="${pick(['#e26d5a', '#f2b84b', '#5aa9a3', '#d9d4e8', '#7b6bb5', '#c74f7e'])}"/><circle cx="${f(x)}" cy="${f(b)}" r="5.500" fill="${pick(['#7b4b35', '#c58c6a', '#e9bd9c', '#4a2d22'])}"/>`; } return q; };
  if (s.group === 'boat') o += `<g transform="translate(95 232)"><path d="M-46 28H150L124 62H-22Z" fill="#f5f3ee"/><path d="M-30 47H136L131 53H-26Z" fill="#d81e5b"/><path d="M-14 28V6H104L120 28Z" fill="#fff"/><path d="M-4 11H98L105 22H-4Z" fill="#ffd98a"/><path d="M14 6V-10H78L90 6Z" fill="#e6e8f0"/><path d="M50-10V-34" stroke="#fff" stroke-width="3"/><path d="M50-34l20 7-20 7z" fill="#d81e5b"/></g>`;
  else if (s.group === 'island') o += `<path d="M20 340C70 262 330 262 385 340Z" fill="#1d4a3d"/><path d="M0 340C70 300 330 300 400 340Z" fill="#d9b98a"/>${tree(110, 300, 1.1)}${tree(292, 302, .9)}${crowd(9, 302)}`;
  else if (s.group === 'camp') o += `<path d="M0 290Q200 262 400 290V340H0Z" fill="#1f4a3c"/>${[[70, 1.1, '#f2b84b'], [195, 1.3, '#e26d5a'], [322, 1, '#5aa9a3']].map(([x, z, c]) => `<path d="M${x - 46 * z} 322L${x} ${322 - 58 * z}L${x + 46 * z} 322Z" fill="${c}"/><path d="M${x - 15 * z} 322L${x} ${322 - 42 * z}L${x + 15 * z} 322Z" fill="#33223f"/>`).join('')}`;
  else if (s.group === 'ticket') o += `<path d="M0 288H400V340H0Z" fill="#2c2f52"/><path d="M0 240Q100 276 200 242T400 240" fill="none" stroke="#0a0f26" stroke-width="2"/>${Array.from({length: 13}, (_, i) => { const x = 14 + i * 31, u = (x % 200) / 200; return `<circle cx="${x}" cy="${f(246 + 15 * Math.sin(u * 3.14) * (x < 200 ? 1 : -.3))}" r="4" fill="#ffd98a"/>`; }).join('')}${crowd(24, 296)}`;
  else o += `<path d="M0 292Q130 262 260 284T400 278V340H0Z" fill="#23543f"/>${tree(s.km % 2 ? 30 : 368, 294, 1)}<path d="M150 318l22-14h70l22 14z" fill="#e8574f"/><path d="M172 304l-8 14M207 304v14M242 304l8 14" stroke="#fff" stroke-width="2"/>${crowd(s.cap > 5000 ? 22 : s.cap > 1500 ? 13 : 6, 300)}`;
  if (s.partial) o += `<g fill="#0a2320"><circle cx="385" cy="70" r="72"/><circle cx="330" cy="30" r="46"/><circle cx="392" cy="150" r="50"/><path d="M376 100h18v240h-18z" fill="#1a1230"/></g>`;
  return `<svg class="art" viewBox="0 0 400 340" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration, not to scale">${o}</svg>`;
}
// A real photo where we found one we may reuse, otherwise the drawing.
const pic = s => PHOTOS[s.id] ? `<img class="art" src="photos/${s.id}.jpg" alt="${esc(PHOTOS[s.id].alt)}" loading="lazy">` : art(s);
const credit = s => { const p = PHOTOS[s.id]; return p ? `<p class="fine credit">${esc(p.alt)}. Photo: <a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.by)}</a>, ${p.licurl ? `<a href="${esc(p.licurl)}" target="_blank" rel="noopener">${esc(p.lic)}</a>` : esc(p.lic)}, resized and cropped.</p>` : '<p class="fine credit">Illustration, not a view from the spot.</p>'; };
const heart = s => `<button class="heart" data-save="${s.id}" aria-pressed="${S.saved.includes(s.id)}" aria-label="Save ${esc(s.name)}"><svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 3 12 3 8.700 3 6 5 4 7.500 4 9.500 4 11 5 12 6.700 13 5 14.500 4 16.500 4 19 4 21 6 21 8.700c0 3.300-2 6.800-9 11.800Z"/></svg></button>`;
function metrics(s) {
  const m = [];
  if (s.full !== null) m.push([lateFor(s) ? 'warn' : 'good', fillText(s)]);
  else if (s.open !== null) m.push(['', `Opens ${time(s.open)}`]);
  const w = walk(s);
  if (missed(s)) m.push(['warn', `Too late: arrive by ${time(CARRY[s.id].last)}`]);
  if (w) m.push([w.easy ? '' : 'warn', `${dist(w.m)} walk from ${w.short}`]);
  if (w?.block) m.push(['warn', 'Stairs on the walk']);
  if (w?.unsure) m.push(['warn', 'Stairs not known']);
  if (S.load.includes('esky') && s.rules.includes('No BYO food')) m.push(['warn', 'No BYO food']);
  if (S.load.includes('esky') && s.rules.includes('No portable chairs')) m.push(['warn', 'No portable chairs']);
  if (s.km !== null) m.push(['', `${dist(s.km)} to Bridge`]);
  if (s.own) m.push(['warn', 'Separate fireworks']);
  if (s.partial) m.push(['warn', 'Limited view']);
  if (s.viewNote) m.push(['warn', s.viewNote]);
  if (s.minAge) m.push(['warn', s.minAge + '+ only']);
  if (s.toilets === 0) m.push(['warn', 'No toilets']);
  if (s.cap) m.push(['', `Holds ${s.cap.toLocaleString('en-AU')}`]);
  m.push(['', ALC[s.alcohol]]);
  if (s.access) m.push(['', 'Accessible area']);
  return m.map(([c, t]) => `<span class="${c}">${esc(t)}</span>`).join('');
}
function priceLine(s) {
  const c = cost(s), from = s.price.from ? 'From ' : '';
  if (c.total === null) return '<b>Price to confirm</b>';
  if (!c.total) return '<b>Free</b> <span>for your group</span>';
  return `<b>${from}${money(c.total)}</b> <span>total, ${round(c.total / people())} each${s.price.note ? '. Conditions apply' : ''}</span>`;
}
const pinText = s => {
  if (S.pin === 'full') return s.full !== null ? time(s.full) : '–';
  if (S.pin === 'km') return s.km !== null ? dist(s.km) : '–';
  if (S.pin === 'carry') { const w = walk(s); return w ? dist(w.m) : '–'; }
  const e = each(s); return e === null ? 'Price?' : e === 0 ? 'Free' : round(e);
};
function tag(s) {
  if (tooYoung(s)) return `<span class="tag sold">${s.minAge}+ only</span>`;
  if (gone(s)) return `<span class="tag sold">${STATUS[s.status]}</span>`;
  if (s.status === 'tickets') return '<span class="tag ok">Tickets on sale</span>';
  return '';
}
const card = s => `<article class="card${gone(s) ? ' sold' : ''}" data-id="${s.id}">
  <div class="ph">${pic(s)}${tag(s)}${heart(s)}</div>
  <div class="t"><h2><button data-open="${s.id}">${esc(s.name)}</button></h2></div><p>${esc(s.area)}</p>
  <div class="m">${metrics(s)}</div><p class="price" style="color:inherit">${priceLine(s)}</p></article>`;

/* ---------- map ---------- */
const pins = new Map();
function initMap() {
  map = L.map('map', {zoomControl: false, scrollWheelZoom: true}).setView([-33.856, 151.215], 14);
  L.control.zoom({position: 'topright'}).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, className: 'tiles', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
  for (const [t, a, b] of [['Harbour Bridge', -33.8523, 151.2108], ['Opera House', -33.8568, 151.2153]])
    L.marker([a, b], {interactive: false, keyboard: false, zIndexOffset: -4000, icon: L.divIcon({className: '', iconSize: [0, 0], html: `<div class="mark">${t}</div>`})}).addTo(map);
  for (const s of SPOTS) {
    const k = L.marker([s.lat, s.lng], {title: s.name, icon: L.divIcon({className: '', iconSize: [0, 0], html: '<div class="pin"></div>'})});
    k.bindPopup(() => `<button class="mini" data-open="${s.id}">${pic(s)}<div><b>${esc(s.name)}</b><p style="color:#666a76">${esc(gone(s) ? STATUS[s.status] : s.area)}</p><div class="m" style="padding:0">${metrics(s)}</div>${priceLine(s)}</div></button>`, {closeButton: false, offset: [0, -8]});
    k.on('mouseover', () => light(s.id, true)).on('mouseout', () => light(s.id, false));
    pins.set(s.id, k);
  }
  map.on('zoomend', thin);
  map.on('popupopen', e => { const s = SPOTS.find(q => pins.get(q.id) === e.popup._source); if (s) drawWalk(s); });
  map.on('click', e => { if (placing) setPark(e.latlng); });
  map.on('moveend', () => { if ($('area').checked) { bounds = map.getBounds(); draw(false); } });
}
let trail = null, trailId = null, placing = false, car = null, ask = 0;
function drawWalk(s) { // the measured walk to this spot, for the hour you arrive
  trail?.remove(); trail = null; trailId = s.id;
  const w = walk(s), l = w?.leg; if (!l) return null;
  const line = L.polyline(w.line, {color: '#fff', weight: 9, opacity: .9, interactive: false}), top = L.polyline(w.line, {color: '#d81e5b', weight: 4, interactive: false});
  trail = L.layerGroup([line, top, L.marker(w.line[0], {interactive: false, keyboard: false, icon: L.divIcon({className: '', iconSize: [0, 0], html: `<div class="mark from">${esc(l.n)}</div>`})})]).addTo(map);
  return top.getBounds();
}
function showWalk(id) {
  const s = SPOTS.find(q => q.id === id); $('dlg').close();
  if (!document.body.classList.contains('showmap') && matchMedia('(max-width:900px)').matches) $('toggle').click();
  const b = drawWalk(s); if (b) map.fitBounds(b.extend([s.lat, s.lng]), {paddingTopLeft: [60, 80], paddingBottomRight: [60, Math.min($('map').clientHeight * .45, document.querySelector('.key').offsetHeight + (matchMedia('(max-width:900px)').matches ? 100 : 45))], maxZoom: 17});
}
/* Your parking spot: one tap measures the walk from there to every spot. */
function parkUI(msg) {
  $('map').classList.toggle('placing', placing);
  $('park').textContent = placing ? 'Cancel' : park ? 'Remove my parking spot' : "Measure from where I'll park";
  $('parkmsg').textContent = msg ?? (placing ? 'Tap the map where you would park.' : park ? 'Walks now start at your car. Drag the P to move it. It ignores closed roads and clearways, so check signs. The Bridge walkway shuts from 6pm to 2am.' : '');
}
async function setPark(at) {
  const mine = ++ask; placing = false; parkUI('Measuring walks…');
  const ends = SPOTS.filter(s => CARRY[s.id].legs.length), q = p => `${(+p[1]).toFixed(5)},${(+p[0]).toFixed(5)}`, from = [at.lat, at.lng];
  try {
    const r = await fetch(`https://routing.openstreetmap.de/routed-foot/table/v1/foot/${[from, ...ends.map(s => CARRY[s.id].legs[0].line.at(-1))].map(q).join(';')}?sources=0&annotations=distance`, {signal: AbortSignal.timeout(15000)});
    const j = await r.json(); if (mine !== ask) return; if (j.code !== 'Ok' || j.sources[0].distance > 250) throw 0;
    const m = {}; ends.forEach((s, i) => { const v = j.distances[0][i + 1]; if (v !== null) m[s.id] = v + (s.id === 'north-head' ? 1800 : 0); });
    park = {lat: at.lat, lng: at.lng, m}; S.pin = 'carry'; trail?.remove(); trail = null; trailId = null;
    if (!car) { car = L.marker(at, {draggable: true, title: 'Your parking spot', zIndexOffset: 9500, icon: L.divIcon({className: '', iconSize: [34, 34], iconAnchor: [17, 17], html: '<div class="car">P</div>'})}); car.on('dragend', () => setPark(car.getLatLng())); }
    car.setLatLng(at).addTo(map); draw(); parkUI();
  } catch { if (mine !== ask) return; if (park) car.setLatLng(park); parkUI("Couldn't measure from there. Try a spot on a street, or try again soon."); }
}
function togglePark() {
  ask++;
  if (park) { park = null; car.remove(); draw(); return parkUI(); }
  placing = !placing; map.closePopup(); parkUI();
}
const pinEl = id => pins.get(id).getElement()?.querySelector('.pin');
function light(id, on) { pinEl(id)?.classList.toggle('on', on); pins.get(id).setZIndexOffset(on ? 9000 : zed(id)); document.querySelector(`.card[data-id="${id}"]`)?.classList.toggle('on', on); }
const zed = id => gone(SPOTS.find(s => s.id === id)) ? 0 : 1000;
function drawPins(list) {
  const show = new Set(list.map(s => s.id));
  for (const s of SPOTS) {
    const k = pins.get(s.id);
    if (!show.has(s.id)) { k.remove(); continue; }
    if (!map.hasLayer(k)) k.addTo(map);
    k.setZIndexOffset(zed(s.id)); const el = pinEl(s.id);
    el.innerHTML = `<span>${pinText(s)}</span>`; el.className = 'pin' + (gone(s) ? ' sold' : '') + (S.saved.includes(s.id) ? ' fav' : '') + ((S.pin === 'full' && lateFor(s)) || (S.pin === 'carry' && walk(s) && !walk(s).easy) ? ' late' : '');
  }
  order = list; thin();
}
// Where price pins would overlap, the lower-ranked one shrinks to a dot until you zoom in.
let order = [];
function thin() {
  const taken = [];
  const rank = s => (S.saved.includes(s.id) ? -2 : 0) + (gone(s) ? 1 : 0) + (pinText(s) === '–' ? 2 : 0);
  for (const s of [...order].sort((a, b) => rank(a) - rank(b))) {
    const el = pinEl(s.id); if (!el) continue;
    const p = map.latLngToLayerPoint([s.lat, s.lng]), w = pinText(s).length * 4 + 14;
    const hit = taken.some(t => Math.abs(t.x - p.x) < t.w + w && Math.abs(t.y - p.y) < 28);
    el.classList.toggle('dot', hit); pins.get(s.id).setZIndexOffset(zed(s.id) - (hit ? 2000 : 0)); if (!hit) taken.push({x: p.x, y: p.y, w});
  }
}
const fit = list => { const core = list.filter(s => s.km === null || s.km < 3100); if (core.length) list = core; if (list.length && map.getSize().x) map.fitBounds(L.latLngBounds(list.map(s => [s.lat, s.lng])).extend([-33.8523, 151.2108]), {padding: [45, 60], maxZoom: 15}); };

/* ---------- draw ---------- */
function labels() {
  const k = S.kids.length;
  $('lGroup').textContent = `${S.adults} adult${S.adults > 1 ? 's' : ''}${k ? `, ${k} kid${k > 1 ? 's' : ''}` : ''}`;
  $('lBudget').textContent = S.budget === null ? 'Any' : S.budget === 0 ? 'Free only' : `Up to ${money(S.budget)} each`;
  $('lArrive').textContent = 'By ' + time(S.arrive);
  $('lLoad').textContent = S.load.length === 2 ? 'Esky, pram' : S.load.length ? {esky: 'Esky, chairs', pram: 'Pram'}[S.load[0]] : 'Just a bag';
}
function draw(refit) {
  labels(); save();
  const list = results(), n = S.saved.length;
  $('count').textContent = `${list.length} spot${list.length === 1 ? '' : 's'} for ${people()} ${people() === 1 ? 'person' : 'people'}`;
  const inCat = SPOTS.filter(s => CATS.find(c => c[0] === S.cat)[2](s)), bits = [];
  const unk = S.budget === null ? 0 : inCat.filter(s => fits(s) && each(s) === null).length;
  const age = inCat.filter(tooYoung).length, big = inCat.filter(s => cost(s).over).length, dear = S.budget === null ? 0 : inCat.filter(s => fits(s) && each(s) > S.budget).length;
  if (dear) bits.push(`${dear} hidden: over your budget`); if (unk) bits.push(`${unk} hidden: price not confirmed`); if (big) bits.push(`${big} hidden: too small for your group`); if (age) bits.push(`${age} hidden: adults only`);
  const nf = list.filter(s => s.group === 'free' && s.full === null).length;
  if (S.chips.includes('late') && nf) bits.push(`${nf} shown with no published fill time`);
  $('sub').textContent = bits.join('. ') || 'Entry or boarding only. Food and transport are extra.';
  $('grid').innerHTML = list.map(card).join('') || `<div class="none"><h2>No spots match</h2><p>${S.chips.length ? 'Try removing a filter.' : 'Try a higher budget or a wider map area.'}</p><button class="pill" id="reset">Clear filters</button></div>`;
  $('cats').innerHTML = CATS.map(([id, t]) => `<button data-cat="${id}" aria-pressed="${S.cat === id}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>${t}</button>`).join('');
  const pool = SPOTS.filter(base), x = $('chips').scrollLeft;
  $('chips').innerHTML = CHIPS.map(([id, t]) => { const on = S.chips.includes(id), c = pool.filter(s => passes(s, [...new Set([...S.chips, id])])).length;
    return `<button class="chip" data-chip="${id}" aria-pressed="${on}" ${!c && !on ? 'disabled' : ''}>${t()} <i>${c}</i></button>`; }).join('') + (S.chips.length ? '<button class="chip" id="clear" style="border-color:transparent;text-decoration:underline">Clear all</button>' : '');
  $('chips').scrollLeft = x;
  $('saved').textContent = n ? `Saved (${n})` : 'Saved'; $('tray').hidden = n < 2; $('tray').textContent = `Compare ${n}`;
  for (const b of document.querySelectorAll('[data-pin]')) b.setAttribute('aria-pressed', b.dataset.pin === S.pin);
  $('key').textContent = {cost: 'Cost per person. Grey means gone for 2026.', full: `Usual fill time. Orange is full by ${time(S.arrive)}. A dash means none is published.`, km: 'Straight line to the Harbour Bridge.', carry: `${park ? 'Walk from your car' : 'Walk from the closest stop we list'}. Orange is ${S.load.includes('pram') ? park ? 'long, or may have stairs' : 'long, or has stairs' : 'a long carry'}.`}[S.pin];
  if (trail) { if (list.some(s => s.id === trailId)) drawWalk(SPOTS.find(s => s.id === trailId)); else { trail.remove(); trail = null; } } // keep the drawn walk in step with the hour and load
  for (const k of pins.values()) if (k.isPopupOpen()) { if (list.some(s => pins.get(s.id) === k)) k.getPopup().update(); else k.closePopup(); }
  drawPins(list); if (refit && !bounds) fit(list);
}

/* ---------- search popovers ---------- */
const BUDGETS = [[null, 'Any'], [0, 'Free only'], [50, '$50'], [100, '$100'], [250, '$250'], [500, '$500'], [1000, '$1,000'], [1500, '$1,500']];
function pops() {
  $('pGroup').innerHTML = `<div class="row"><div><b>Adults</b><p>18 and over</p></div><div class="step"><button data-ad="-1" aria-label="Fewer adults" ${S.adults < 2 ? 'disabled' : ''}>−</button><b>${S.adults}</b><button data-ad="1" aria-label="More adults" ${S.adults > 39 ? 'disabled' : ''}>+</button></div></div>
   <div class="row"><div><b>Children</b><p>Prices depend on age</p></div><div class="step"><button data-kid="-1" aria-label="Fewer children" ${S.kids.length ? '' : 'disabled'}>−</button><b>${S.kids.length}</b><button data-kid="1" aria-label="More children" ${S.kids.length > 11 ? 'disabled' : ''}>+</button></div></div>
   ${S.kids.length ? `<div class="ages">${S.kids.map((a, i) => `<label>Child ${i + 1} age<select data-age="${i}">${Array.from({length: 18}, (_, n) => `<option ${n === a ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}</div>` : ''}`;
  $('pBudget').innerHTML = `<b>Most you'd pay per person</b><p class="fine" style="margin-top:2px">Group total divided by everyone, children included.</p><div class="opts">${BUDGETS.map(([v, t]) => `<button class="chip" data-bud="${v}" aria-pressed="${S.budget === v}">${t}</button>`).join('')}</div>`;
  loadPop();
  $('pArrive').innerHTML = `<b>When can your group get there?</b><p class="fine" style="margin-top:2px">We flag spots that are usually full by then.</p><div class="opts">${ARRIVE.map(v => `<button class="chip" data-arr="${v}" aria-pressed="${S.arrive === v}">${time(v)}</button>`).join('')}</div>`;
}
function loadPop() {
  $('pLoad').innerHTML = `<b>What are you carrying?</b><p class="fine" style="margin-top:2px">We flag walks that would be hard work.</p><div class="opts">${Object.entries(LOADS).map(([k, t]) => `<button class="chip" data-load="${k}" aria-pressed="${S.load.includes(k)}">${t}</button>`).join('')}</div><p class="fine">An easy carry is up to ${dist(LIMIT(S.load))} one way${S.load.includes('pram') ? ', with no stairs we know of' : ''}. That is our rule of thumb.</p>`;
}
function openPop(id) { for (const b of document.querySelectorAll('[data-pop]')) { const on = b.dataset.pop === id; b.setAttribute('aria-expanded', on); $(b.dataset.pop).hidden = !on; } }

/* ---------- detail and compare ---------- */
const stairText = (n, flat) => !n ? 'no stairs mapped' : flat ? `has stairs, or ${dist(flat)} without them` : 'has stairs';
function carry(s) {
  const c = CARRY[s.id], w = walk(s), best = walk(s, S.arrive, S.load, null)?.leg, open = Math.max(S.arrive, s.open ?? 0);
  const until = l => l.fr ? `If you arrive from ${time(l.fr)}` : l.to === 1080 && l.n !== 'Milsons Point station' ? 'If you arrive before 6pm' : l.k === 'ferry' ? 'We count ferries only before 4pm, as they fill up and stop early' : l.n === 'Circular Quay station' ? 'Trains stop here until 3pm' : l.n === 'Milsons Point station' ? 'City trains stop here until 6pm. None stop during the fireworks' : l.n === 'Convention light rail' ? 'No trams to or from Central after 8pm' : l.k === 'bus' ? 'Usual stop. It may move on the night' : '';
  const kind = {train: 'Train', metro: 'Metro', tram: 'Light rail', ferry: 'Ferry', bus: 'Bus'};
  const car = c.shut === null || c.car === 'boat' ? '' : roadsOpen(s) ? `You arrive at ${time(open)}, before that. A quick drop-off may work, but don't rely on it.` : `You arrive at ${time(open)}, so being dropped at the door is unlikely.`;
  return `<div class="sec"><h3>Getting there and the carry</h3>
   ${w ? `<p class="haul"><b>${dist(w.m)}</b> from ${esc(w.from)}, about ${w.min} minutes${S.load.length ? ' with your load' : ''}. ${w.unsure ? "We don't know if there are stairs." : w.block ? 'There are stairs and we found no way round them.' : w.easy ? (S.load.length ? 'An easy carry.' : 'Fine with just a bag.') : S.load.includes('esky') ? 'A long way with an esky.' : 'A long walk with your things.'}</p>` : `<p class="haul">${missed(s) ? `<b>Too late.</b> You need to be there by ${time(c.last)}.` : park && best && open >= 1080 && acrossBridge(park, s) ? 'Your car is across the harbour, and the Bridge walkway shuts at 6pm.' : 'There is no walk to measure here.'}</p>`}
   ${c.legs.length ? `<ul class="legs">${c.legs.map(l => `<li class="${l === best ? 'on' : ''}${open >= l.to || open < (l.fr ?? 0) ? ' off' : ''}"><div><b>${esc(l.n)}</b><span>${kind[l.k]}${until(l) ? '. ' + until(l) : ''}</span></div><div><b>${dist(l.m)}</b><span>${stairText(l.s, l.flat)}</span></div></li>`).join('')}</ul>` : ''}
   ${c.note ? `<p class="fine">${esc(c.note)}</p>` : ''}
   ${best && !park ? `<button class="pill" data-walk="${s.id}" style="margin-top:12px">Show the walk on the map</button>` : ''}
   <h4>${PARK[c.car]}</h4><p>${c.car !== 'boat' && c.shut !== null ? `<b>${shutText(c)}.</b> ` : ''}${esc(c.carNote)} ${car}</p>
   <h4>Getting home</h4><p>${esc(c.home)}</p>
   <p class="fine">Distances are one way, on normal-day paths. Barriers and crowds on the night can make them longer. "No stairs mapped" isn't a promise of step-free access.</p></div>`;
}
function timeline(s) {
  if (s.open === null) return '';
  const a = 480, b = 1560, x = m => Math.max(0, Math.min(100, (m - a) / (b - a) * 100)), mid = s.full ?? s.close;
  return `<div class="sec"><h3>The day</h3><div class="tl"><div class="base"></div><div class="run" style="left:${x(s.open)}%;width:${x(mid) - x(s.open)}%"></div>${s.full !== null ? `<div class="late" style="left:${x(s.full)}%;width:${x(s.close) - x(s.full)}%"></div>` : ''}
   <s style="left:${x(1260)}%"></s><s style="left:${x(1440)}%"></s><em class="hi" style="left:${x(1260)}%">9pm show</em><em class="hi" style="left:${x(1440)}%;translate:-60% 0">Midnight</em>
   <em class="lo" style="left:${x(s.open)}%;${s.open < 600 ? 'translate:0 0' : ''}">Opens ${time(s.open)}</em>${s.full !== null ? `<em class="lo" style="left:${x(s.full)}%;${s.full - s.open < 270 ? 'top:9px;color:var(--warn)' : ''}">${fillText(s)}</em>` : ''}</div>
   <p>${s.full !== null ? (s.fullYear ? `It filled at ${time(s.full)} in ${s.fullYear}. ` : `Usually full by ${time(s.full)}. `) + (lateFor(s) ? `Arriving at ${time(S.arrive)} is likely too late.` : `You plan to arrive at ${time(S.arrive)}, but it could fill sooner this time.`) : s.group === 'free' ? 'No usual fill time is published for this spot.' : 'Entry is by ticket or booking.'} Entry is never guaranteed, so have a backup.</p></div>`;
}
function detail(id) {
  const s = SPOTS.find(q => q.id === id), c = cost(s), saved = S.saved.includes(id);
  const st = [[s.full !== null ? time(s.full) : s.open !== null ? time(s.open) : 'Not listed', s.full !== null ? (s.fullYear ? `Filled at, in ${s.fullYear}` : 'Usually full by') : 'Opens'], [s.km !== null ? dist(s.km) : 'Moves', s.km !== null ? 'To the Harbour Bridge' : 'Pin shows boarding area'], [s.cap ? s.cap.toLocaleString('en-AU') : 'Not listed', 'Capacity ' + s.capNote],
    [s.own ? 'Separate show' : s.partial ? 'Limited' : s.viewNote ? s.viewNote : s.group === 'boat' ? 'Varies' : 'No limits listed', 'Fireworks view'], [ALC[s.alcohol], 'Alcohol'], [s.toilets === 2 ? 'Accessible' : s.toilets === 1 ? 'Standard only' : s.toilets === 0 ? 'None' : 'Ask', 'Toilets']];
  $('dlg').innerHTML = `<div class="x"><span>${STATUS[s.status]}</span><button data-close aria-label="Close">×</button></div><div class="in"><h2 id="dt">${esc(s.name)}</h2><p style="color:var(--mute)">${esc(s.area)}${s.by ? ', run by ' + esc(s.by) : ''}</p>
   <div class="gal">${pic(s)}</div>${credit(s)}
   <div class="cols"><div><div class="sec"><p>${esc(s.about)}</p>${s.note ? `<p style="margin-top:10px"><b>Entry note:</b> ${esc(s.note)}</p>` : ''}</div>
   ${s.heads.length ? `<div class="sec"><h3>Know before you go</h3><ul class="heads">${s.heads.map(h => `<li>${esc(h)}</li>`).join('')}</ul></div>` : ''}
   <div class="sec stats">${st.map(([b, t]) => `<div><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('')}</div>${timeline(s)}
   ${s.rules.length ? `<div class="sec"><h3>House rules</h3><div class="m">${s.rules.map(r => `<span>${esc(r)}</span>`).join('')}</div></div>` : ''}
   ${carry(s)}</div>
   <aside class="box"><h3>${c.total === null ? 'Price to confirm' : c.total ? (s.price.from ? 'From ' : '') + money(c.total) : 'Free'}</h3><p style="color:var(--mute)">${c.total ? `${money(Math.round(c.total / people() * 100) / 100)} each for ${people()}` : `For your group of ${people()}`}</p>
   ${c.lines.length ? `<dl>${c.lines.map(([t, v]) => `<div><dt>${esc(t)}</dt><dd>${money(v)}</dd></div>`).join('')}<div class="sum"><dt>Total</dt><dd>${money(c.total)}</dd></div></dl>` : '<br>'}
   <a class="cta" href="${esc(s.src)}" target="_blank" rel="noopener">Check the ${s.group === 'boat' ? 'broker' : 'official'} page</a><button class="cta" data-save="${s.id}">${saved ? 'Remove from saved' : 'Save to compare'}</button>
   <p class="fine">${s.price.note ? esc(s.price.note) + ' ' : ''}2026 price, checked 28 Dec 2026. ${s.group === 'boat' ? 'Check which food and drinks are included.' : 'Food and transport are extra.'}</p></aside></div>
   </div>`;
  if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; $('dlg').dataset.view = id;
}
/* A shared link holds group size, arrival time and saved spots. It carries no costs, because child prices can reveal ages. */
function planLink() {
  return location.href.split(/[?#]/)[0] + '#plan?' + new URLSearchParams({a: S.adults, k: S.kids.length, t: S.arrive, s: S.saved.join(',')});
}
function readPlan() {
  if (!location.hash.startsWith('#plan?')) return null;
  const p = new URLSearchParams(location.hash.slice(6)), int = (k, lo, hi) => { const v = p.get(k); return /^\d{1,4}$/.test(v || '') && +v >= lo && +v <= hi ? +v : null; };
  const adults = int('a', 1, 40), kids = int('k', 0, 12), t = int('t', 0, 1440), arrive = ARRIVE.includes(t) ? t : null;
  const spots = [...new Set((p.get('s') || '').split(','))].filter(id => SPOTS.some(s => s.id === id));
  return adults === null || kids === null || arrive === null || !spots.length ? null : {adults, kids, arrive, spots};
}
// Work out a cost for someone else's group without touching the reader's own settings.
function costFor(s, adults, kids) { const keep = [S.adults, S.kids]; S.adults = adults; S.kids = kids; try { return cost(s); } finally { [S.adults, S.kids] = keep; } }
let shared = null;
async function sharePlan() {
  const url = planLink();
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({title: "Our New Year's Eve shortlist", url}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch {}
  $('linkbox').hidden = false; $('link').value = url; $('linkmsg').textContent = ok ? 'Link copied. Paste it into your group chat.' : 'Copy this link into your group chat.'; if (!ok) $('link').select(); $('linkbox').scrollIntoView({block: 'nearest'});
}
function compare(plan = null) {
  shared = plan;
  const L4 = (plan ? plan.spots : S.saved).map(id => SPOTS.find(s => s.id === id)).filter(Boolean);
  const heads = plan ? plan.adults + plan.kids : people(), kidsIn = plan ? plan.kids : S.kids.length;
  // A shared plan with children shows adult costs only, since the link does not say how old they are.
  const split = plan && plan.kids > 0, whole = s => s.price.kind !== 'person';
  const got = s => !plan ? cost(s) : costFor(s, plan.adults, whole(s) ? Array(plan.kids).fill(17) : []), tot = s => got(s).total;
  const say = (v, s) => got(s).over ? 'Too small for this group' : v === null ? 'To confirm' : v ? (s.price.from ? 'From ' : '') + money(v) + (split && !whole(s) ? ' plus children' : '') : 'Free';
  const far = s => plan ? walk(s, plan.arrive, [], null) : walk(s);
  const rows = [[split ? 'Cost' : 'Group total', tot, say, split ? '' : 'min'], ...(split ? [] : [['Each', s => tot(s) === null ? null : tot(s) / heads, (v, s) => v === null ? say(v, s) : v ? (s.price.from ? 'From ' : '') + money(Math.round(v * 100) / 100) : 'Free', 'min']]), ['Price notes', s => s.price.note || 'None'], ['Ages', s => kidsIn && s.minAge ? s.minAge + '+ only, not for your group' : s.minAge ? s.minAge + '+ only' : 'All ages'], ['2026 status', s => STATUS[s.status]],
    ['Opens', s => s.open, v => v === null ? 'Not listed' : time(v)], ['Usually full by', s => s.full, (v, s) => v === null ? 'Not published' : time(v) + (s.fullYear ? ` in ${s.fullYear}` : ''), 'max'], ['Toilets', s => ['None', 'Standard only', 'Accessible'][s.toilets] ?? 'Ask'], ['To the Bridge', s => s.km, v => v === null ? 'Moves' : dist(v), 'min'], [park && !plan ? 'Walk from your car' : 'Walk from the closest stop we list', s => far(s)?.m ?? null, (v, s) => v === null ? (missed(s, plan ? plan.arrive : S.arrive) ? `Too late, arrive by ${time(CARRY[s.id].last)}` : 'Not measured') : `${dist(v)} from ${far(s).from}`, 'min'], ['Stairs on that walk', s => { const w = far(s); return !w || w.stairs === null ? 'Not known' : w.stairs ? 'Yes' : 'None mapped'; }], ['By car', s => { const c = CARRY[s.id]; return PARK[c.car] + (shutText(c) && c.car !== 'boat' ? '. ' + shutText(c) : ''); }], ['View', s => s.own ? 'Separate fireworks' : s.partial ? 'Limited' : s.viewNote ? s.viewNote : s.group === 'boat' ? 'Varies' : 'No limits listed'],
    ['Capacity', s => s.cap, v => v ? v.toLocaleString('en-AU') : 'Not listed'], ['Alcohol', s => ALC[s.alcohol]], ['Leave and return', s => s.group === 'boat' ? 'No' : s.noReentry ? 'No' : 'No ban listed'], ['Accessible viewing area', s => s.group === 'boat' ? 'Ask' : s.access ? 'Yes' : 'Not listed'], ['Step-free entrance', s => s.group === 'boat' ? 'Ask' : s.path ? 'Listed as accessible' : 'Not listed'], ['Know before you go', s => [s.note, ...s.heads].filter(Boolean).join(' ') || 'Check the official page']];
  $('dlg').innerHTML = `<div class="x"><span id="dt">${plan ? 'Shared shortlist' : 'Saved spots'}</span><button data-close aria-label="Close">×</button></div><div class="in">${plan ? `<h2>A shortlist for ${heads}</h2><p style="margin:6px 0 16px">${plan.adults} adult${plan.adults > 1 ? 's' : ''}${plan.kids ? ` and ${plan.kids} kid${plan.kids > 1 ? 's' : ''}` : ''}, arriving by ${time(plan.arrive)}. Costs are from New Year's Eve 2026.${split ? ' Child prices depend on age, so add your own group to see them.' : ''} Walks are from a stop, carrying just a bag.</p>` : ''}${L4.length ? `<div class="cmp"><table><thead><tr><th></th>${L4.map(s => `<th>${pic(s)}${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(([t, get, fmt = v => v, best]) => { const v = L4.map(get), k = v.filter((q, i) => q !== null && !(t === 'Usually full by' && L4[i].fullYear)), b = best && k.length > 1 && new Set(k).size > 1 ? Math[best](...k) : NaN; return `<tr><th>${t}</th>${v.map((q, i) => `<td class="${q === b ? 'best' : ''}">${esc(fmt(q, L4[i]))}</td>`).join('')}</tr>`; }).join('')}<tr><th></th>${L4.map(s => `<td>${plan ? `<a href="${esc(s.src)}" target="_blank" rel="noopener">Check page</a>` : `<button data-open="${s.id}">Details</button> &nbsp; <button data-save="${s.id}">Remove</button>`}</td>`).join('')}</tr></tbody></table></div><p class="fine">For ${heads} ${heads === 1 ? 'person' : 'people'}. Green marks the best figure in a row. Entry or boarding only, and never guaranteed. Pick a backup too.</p><div class="acts">${plan ? '<button class="cta" id="keep">Save these and explore</button><button class="cta" data-close>Just look around</button>' : '<button class="cta" id="share">Share this plan</button>'}</div><div id="linkbox" hidden><p id="linkmsg" role="status"></p><input id="link" readonly aria-label="Link to this plan"></div>${plan ? '' : "<p class=\"fine\">Anyone with the link can see your spots, how many adults and children, and your arrival time. It leaves out ages, budget and child prices. You can't switch a link off once it's sent.</p>"}` : '<h2>Nothing saved yet</h2><p style="margin-top:8px">Tap the heart on two or more spots to compare them side by side.</p>'}</div>`;
  if (!$('dlg').open) $('dlg').showModal(); $('dlg').dataset.view = 'compare';
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const q = a => e.target.closest(`[${a}]`), d = a => q(a)?.getAttribute(a);
  if (q('data-pop')) { const id = d('data-pop'); return openPop($(id).hidden ? id : null); }
  if (q('data-ad')) { S.adults += +d('data-ad'); pops(); return draw(); }
  if (q('data-kid')) { S.kids = +d('data-kid') > 0 ? [...S.kids, 8] : S.kids.slice(0, -1); pops(); return draw(); }
  if (q('data-bud')) { const v = d('data-bud'); S.budget = v === 'null' ? null : +v; pops(); openPop(); return draw(true); }
  if (q('data-arr')) { S.arrive = +d('data-arr'); pops(); openPop(); return draw(); }
  if (q('data-load')) { const k = d('data-load'); S.load = S.load.includes(k) ? S.load.filter(x => x !== k) : [...S.load, k]; loadPop(); return draw(); }
  if (!e.target.closest('.pop')) openPop();
  if (e.target.closest('#park')) return togglePark();
  if (q('data-walk')) return showWalk(d('data-walk'));
  if (q('data-save')) { const id = d('data-save'), v = $('dlg').open && $('dlg').dataset.view; S.saved = S.saved.includes(id) ? S.saved.filter(x => x !== id) : [...S.saved, id];
    for (const h of document.querySelectorAll(`.heart[data-save="${id}"]`)) h.setAttribute('aria-pressed', S.saved.includes(id));
    save(); $('saved').textContent = S.saved.length ? `Saved (${S.saved.length})` : 'Saved'; $('tray').hidden = S.saved.length < 2; $('tray').textContent = `Compare ${S.saved.length}`; drawPins(results());
    if (v === 'compare') compare(); else if (v) { const b = $('dlg').querySelector('.cta[data-save]'); b.textContent = S.saved.includes(id) ? 'Remove from saved' : 'Save to compare'; } return; }
  if (q('data-pin')) { S.pin = d('data-pin'); return draw(); }
  if (q('data-cat')) { S.cat = d('data-cat'); $('list').scrollTop = 0; return draw(true); }
  if (q('data-chip')) { const id = d('data-chip'); S.chips = S.chips.includes(id) ? S.chips.filter(x => x !== id) : [...S.chips, id]; $('list').scrollTop = 0; return draw(true); }
  if (e.target.closest('#clear')) { S.chips = []; return draw(true); }
  if (e.target.closest('#reset')) { S.chips = []; S.budget = null; S.cat = 'all'; bounds = null; $('area').checked = false; pops(); return draw(true); }
  if (e.target.closest('#share')) return void sharePlan();
  if (e.target.closest('#wipe')) { try { localStorage.removeItem('harbour-night'); } catch {} S = fresh(); bounds = null; ask++; placing = false; if (park) togglePark(); else parkUI(); trail?.remove(); trail = null; $('area').checked = false; $('sort').value = S.sort; pops(); return draw(true); }
  if (e.target.closest('#keep')) { S.saved = [...new Set([...S.saved, ...shared.spots])]; $('dlg').close(); return draw(); }
  if (e.target.closest('#saved,#tray')) return compare();
  if (q('data-close') || e.target === $('dlg')) return $('dlg').close();
  if (q('data-open')) return detail(d('data-open'));
  const c = e.target.closest('.card'); if (c) detail(c.dataset.id);
});
document.addEventListener('change', e => {
  if (e.target.dataset.age) { S.kids[+e.target.dataset.age] = +e.target.value; draw(); }
  if (e.target.id === 'sort') { S.sort = e.target.value; draw(); }
  if (e.target.id === 'area') { bounds = e.target.checked ? map.getBounds() : null; draw(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') openPop(); });
for (const [ev, on] of [['mouseover', true], ['mouseout', false]]) $('grid').addEventListener(ev, e => { const c = e.target.closest('.card'); if (c && !c.contains(e.relatedTarget)) light(c.dataset.id, on); });
$('toggle').onclick = () => { const on = document.body.classList.toggle('showmap'); $('toggle').textContent = on ? 'Show list' : 'Show map'; if (on) { map.invalidateSize(); if (!bounds) fit(results()); } };

$('chips').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $('chips').scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false});
$('sort').value = S.sort; pops(); initMap(); draw(true);
// Once a shared plan is closed, drop it from the address so a refresh shows the reader's own view.
$('dlg').addEventListener('close', () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); });
const openShared = () => { const p = readPlan(); if (p) compare(p); };
addEventListener('hashchange', openShared); openShared();
