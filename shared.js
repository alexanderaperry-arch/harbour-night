'use strict';
/* Used by both tabs: small helpers, the drawn pictures and the pop-over menus. */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '$' + n.toLocaleString('en-AU', Number.isInteger(n) ? {} : {minimumFractionDigits:2, maximumFractionDigits:2});
const round = n => '$' + Math.round(n).toLocaleString('en-AU');
const time = m => { const h = Math.floor(m / 60) % 24, x = m % 60; return (h % 12 || 12) + (x ? ':' + String(x).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm'); };
const dist = m => m < 975 ? Math.round(m / 50) * 50 + ' m' : (m / 1000).toFixed(1) + ' km';

// Drawn scenes, not photos. The Bridge is drawn larger the closer the spot is.
const SKY = [['#141a45', '#b13a73'], ['#0f2350', '#d2674f'], ['#1b1546', '#7a3f9d'], ['#0c2a4a', '#2f8a93']];
const HUE = ['#ffd166', '#ff7aa8', '#8be0ff', '#ffffff', '#c6a1ff'];
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${SKY.map(([a, b], i) => `<linearGradient id="sky${i}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('')}<linearGradient id="sea" x2="0" y2="1"><stop stop-color="#2b3f74"/><stop offset="1" stop-color="#0d1838"/></linearGradient></defs></svg>`);
const BOAT_ART = {
  cruiser: '<path d="M-46 28H150L124 62H-22Z" fill="#f5f3ee"/><path d="M-30 47H136L131 53H-26Z" fill="#d81e5b"/><path d="M-14 28V6H104L120 28Z" fill="#fff"/><path d="M-4 11H98L105 22H-4Z" fill="#ffd98a"/><path d="M14 6V-10H78L90 6Z" fill="#e6e8f0"/><path d="M50-10V-34" stroke="#fff" stroke-width="3"/><path d="M50-34l20 7-20 7z" fill="#d81e5b"/>',
  cat: '<path d="M-40 40H150L140 62H-20Z" fill="#f5f3ee"/><path d="M-32 40V26H146V40Z" fill="#fff"/><path d="M0 26V2H104L122 26Z" fill="#fff"/><path d="M8 7H100L110 20H8Z" fill="#ffd98a"/><path d="M-26 2H112V-4H-26Z" fill="#e6e8f0"/><path d="M-20 2V26M60-4V-120" stroke="#fff" stroke-width="4"/><path d="M66-114V-10H128Z" fill="#fff" opacity=".85"/><path d="M-20 47H142L139 53H-20Z" fill="#1c8a8f"/>',
  yacht: '<path d="M-50 34H158L128 62H-20Z" fill="#f5f3ee"/><path d="M-34 47H142L136 53H-28Z" fill="#17264d"/><path d="M10 34V20H84L100 34Z" fill="#fff"/><path d="M52 20V-140" stroke="#fff" stroke-width="4"/><path d="M58-132V12H140Z" fill="#fff" opacity=".9"/><path d="M46-120V12H-24Z" fill="#fff" opacity=".7"/>',
  pontoon: '<rect x="-20" y="46" width="170" height="14" rx="7" fill="#c9ced9"/><path d="M-10 46V24H140V46Z" fill="#2d6fb3"/><path d="M-4 24V-22M134 24V-22" stroke="#fff" stroke-width="4"/><path d="M-18-22H148V-31Q65-42-18-31Z" fill="#f5f3ee"/>'
};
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
  if (s.boat) o += `<g transform="translate(95 232)">${BOAT_ART[s.boat]}</g>`;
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
function openPop(id) { for (const b of document.querySelectorAll('[data-pop]')) { const on = b.dataset.pop === id; b.setAttribute('aria-expanded', on); $(b.dataset.pop).hidden = !on; } }
/* Who is coming: the same menu on both tabs. */
const groupMenu = (S, note) => `<div class="row"><div><b>Adults</b><p>18 and over</p></div><div class="step"><button data-ad="-1" aria-label="Fewer adults" ${S.adults < 2 ? 'disabled' : ''}>−</button><b>${S.adults}</b><button data-ad="1" aria-label="More adults" ${S.adults > 39 ? 'disabled' : ''}>+</button></div></div>
   <div class="row"><div><b>Children</b><p>Prices depend on age</p></div><div class="step"><button data-kid="-1" aria-label="Fewer children" ${S.kids.length ? '' : 'disabled'}>−</button><b>${S.kids.length}</b><button data-kid="1" aria-label="More children" ${S.kids.length > 11 ? 'disabled' : ''}>+</button></div></div>
   ${S.kids.length ? `<div class="ages">${S.kids.map((a, i) => `<label>Child ${i + 1} age<select data-age="${i}">${Array.from({length: 18}, (_, n) => `<option ${n === a ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}</div>` : ''}${note ? `<p class="fine">${note}</p>` : ''}`;
