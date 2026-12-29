'use strict';
/* ---------- state: group size is shared with the land tab, the rest is kept apart ---------- */
const FRESH = {adults: 6, kids: [8, 4], budget: null, drink: 'any', view: 'boats', cat: 'all', chips: [], sort: 'fill', hour: 1200, saved: [], bays: []};
const fresh = () => ({...FRESH, kids: [...FRESH.kids], chips: [], saved: [], bays: []});
let S = fresh();
const BUDGETS = [null, 400, 500, 600, 700, 800, 1000, 1500], DRINKS = {any: 'Any', byo: 'BYO', inc: 'Included'}, HOURS = [900, 1200, 1320, 1380, 1485];
const people = () => S.adults + S.kids.length;
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const load = k => { try { const o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
let group = ''; // the group size as last read or written
const save = () => { const {adults, kids, ...sea} = S, g = JSON.stringify([adults, kids]); if (g !== group) { store('harbour-night', {...load('harbour-night'), adults, kids}); group = g; } store('harbour-night-sea', sea); };

/* ---------- cost ---------- */
const allIn = t => /food and drinks included|all inclusive/i.test(t.label);
const inc = t => /included|inclusive|with premium/i.test(t.label);
const want = () => S.cat === 'inc' ? 'all' : S.drink; // All-inclusive always shows food and drinks prices
const tiers = (b, d = want()) => b.tiers.filter(t => d === 'any' || (d === 'all' ? allIn(t) : d === 'inc' ? inc(t) : !inc(t) && b.drinks !== 'ask'));
const tierCost = (t, n) => n > t.max ? null : t.base + Math.max(0, n - t.upto) * (t.extra ?? 0) + n * (t.pp ?? 0);
// The cheapest way to put n people on this boat, and the cheapest seat if you keep filling it.
const cost = (b, n, d) => { const v = tiers(b, d).map(t => tierCost(t, n)).filter(x => x !== null); return v.length ? Math.min(...v) : null; };
const seats = (b, d) => Math.max(0, ...tiers(b, d).map(t => t.max));
function full(b, from = people(), d = want()) { // lowest price a head at any size from this group up
  let w = null; for (let n = from; n <= seats(b, d); n++) { const c = cost(b, n, d) / n; if (!w || c < w.each - .001) w = {n, each: c}; } return w;
}
const need = (b, cap) => { for (let n = people(); n <= seats(b); n++) if (cost(b, n) / n <= cap) return n; return null; };

/* ---------- filters ---------- */
const ICON = {
  all: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.5 3.5M14.9 14.9l3.5 3.5M18.4 5.6l-3.5 3.5M9.1 14.9l-3.5 3.5"/>',
  crew: '<circle cx="12" cy="12" r="6"/><path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19"/>',
  inc: '<path d="M6 3h12l-1.500 7a4.500 4.500 0 0 1-9 0ZM12 14.500V21M8 21h8"/>',
  self: '<path d="M2 17h20M4 17V9M20 17V9M2 9h20M5 20h14"/>',
  short: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  ticket: '<path d="M3 7h18v3.5a1.500 1.500 0 0 0 0 3V17H3v-3.500a1.500 1.500 0 0 0 0-3ZM14 7v10"/>'
};
const CATS = [['all', 'All boats', () => true], ['crew', 'With a skipper', b => b.group === 'crew'], ['self', 'Drive it yourself', b => b.group === 'self'], ['short', 'Two-hour trips', b => b.group === 'short'], ['inc', 'All-inclusive', b => b.tiers.some(allIn)], ['ticket', 'Shared-boat tickets', () => false]];
const small = b => b.len !== null && b.len <= 15;
const CHIPS = {
  boats: [['open', 'Not shown as booked', b => !b.booked || b.year === 2027], ['next', 'Priced for 2027', b => b.year === 2027], ['loo', 'Toilet listed', b => b.loos > 0], ['loo2', 'Two toilets', b => b.loos >= 2], ['kids', 'Kids welcome listed', b => b.kids === true],
    ['both', 'Covers both shows', b => !b.short], ['farm', 'Listed at 15 m or less', small], ['wharf', 'Boarding wharf named', b => b.wharf !== 'To be confirmed'], ['mid', 'Holds 15 to 30', b => seats(b) >= 15 && seats(b) <= 30], ['big', 'Holds over 30', b => seats(b) > 30]],
  bays: [['mark', 'Anchoring marked on the map', y => y.anchor === 'yes'], ['line', 'Clear line to the Bridge', y => y.land === 0], ['near', 'Within 2 km of the Bridge', y => y.km <= 2000], ['many', 'Clear line to 3+ barges', y => y.barges >= 3], ['east', 'East of the Bridge', y => y.side === 'east'], ['west', 'West of the Bridge', y => y.side === 'west'], ['self', 'No ban shown for self-drive', y => !y.comm && y.anchor !== 'no']]
};
const chips = () => S.view === 'plan' ? [] : CHIPS[S.view];
const SORTS = {
  boats: {fill: ['Lowest cost if you fill it', b => full(b).each], now: ['Lowest cost for your group', b => cost(b, people())], loo: ['Fewest people per toilet', b => b.loos ? seats(b) / b.loos : 1e6], size: ['Smallest first', b => seats(b)]},
  bays: {line: ['Clearest line, then closest', y => (y.anchor === 'no' || y.comm ? 1e6 : 0) + (y.land ? 1e5 : 0) + y.km], near: ['Closest to the Bridge', y => y.km], barge: ['Closest to fireworks', y => y.near]}
};
{ // take only valid saved values, so a damaged or old entry cannot break the page
  const o = load('harbour-night'), q = load('harbour-night-sea'), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, list = (v, ok) => Array.isArray(v) ? [...new Set(v)].filter(ok) : [];
  if (int(o.adults, 1, 40)) S.adults = o.adults;
  if (Array.isArray(o.kids) && o.kids.length <= 12 && o.kids.every(a => int(a, 0, 17))) S.kids = o.kids;
  group = JSON.stringify([S.adults, S.kids]);
  if (BUDGETS.includes(q.budget)) S.budget = q.budget;
  if (Object.hasOwn(DRINKS, q.drink)) S.drink = q.drink;
  if (['boats', 'bays', 'plan'].includes(q.view)) S.view = q.view;
  if (CATS.some(c => c[0] === q.cat)) S.cat = q.cat;
  if (HOURS.includes(q.hour)) S.hour = q.hour;
  S.chips = list(q.chips, id => chips().some(c => c[0] === id));
  if (S.view !== 'plan' && Object.hasOwn(SORTS[S.view], q.sort)) S.sort = q.sort; else S.sort = S.view === 'bays' ? 'line' : 'fill';
  S.saved = list(q.saved, id => BOATS.some(b => b.id === id)); S.bays = list(q.bays, id => BAYS.some(y => y.id === id));
}
const fits = b => seats(b) >= people();
const base = b => CATS.find(c => c[0] === S.cat)[2](b) && fits(b) && (S.budget === null || need(b, S.budget) !== null);
const passes = (x, ids) => ids.every(id => chips().find(c => c[0] === id)[2](x));
const pool = () => S.view === 'boats' ? BOATS.filter(base) : S.view === 'bays' ? BAYS : [];
const results = () => { if (S.view === 'plan') return []; const f = SORTS[S.view][S.sort][1]; return pool().filter(x => passes(x, S.chips)).sort((a, b) => f(a) - f(b)); };

/* ---------- pieces ---------- */
const KIND = {cat: 'Catamaran', cruiser: 'Motor cruiser', yacht: 'Sailing yacht', pontoon: 'Open pontoon boat'};
const boatPic = b => art({id: b.id, km: null, lng: 151.22, boat: b.kind}), boatWide = b => boatPic(b).replace('xMidYMid', 'xMidYMax');
const bayPic = y => y.photo ? pic({id: y.photo}) : art({id: y.id, km: y.km, lng: y.lng, boat: 'cat', own: y.land > 800});
const heart = (id, name, on) => `<button class="heart" data-save="${id}" aria-pressed="${on}" aria-label="Save ${esc(name)}"><svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 3 12 3 8.700 3 6 5 4 7.500 4 9.500 4 11 5 12 6.700 13 5 14.500 4 16.500 4 19 4 21 6 21 8.700c0 3.300-2 6.800-9 11.800Z"/></svg></button>`;
const looText = b => b.loos === null ? 'Ask about toilets' : b.loos === 0 ? 'No toilet' : b.loos === 1 ? '1 toilet' : `${b.loos} toilets`;
const drinkText = b => ({byo: 'BYO drinks', either: 'BYO or package', inc: 'Drinks included', ask: 'Ask about drinks'})[b.drinks];
const skipText = b => !b.crew ? 'You drive' : b.said ? 'Skipper included' : 'Skipper likely, ask';
const showText = b => b.short === 'mid' ? 'Midnight show only' : b.short === 'nine' ? '9pm show only' : 'Both shows';
const timeText = b => b.start === null ? (b.hours ? `${b.hours}, times to confirm` : 'Ask') : b.end === null ? `From ${time(b.start)}, finish to confirm` : `${time(b.start)} to ${time(b.end)}`;
const bits = m => m.map(([c, t]) => `<span class="${c}">${esc(t)}</span>`).join('');
const boatBits = b => bits([['', `Holds ${seats(b)}`], [b.loos === null || b.loos === 0 ? 'warn' : '', looText(b)], [b.crew && b.said ? '' : 'warn', skipText(b)], ['', drinkText(b)], ...(b.short ? [['warn', showText(b)]] : []), ...(S.kids.length && b.kids ? [['good', 'Kids welcome']] : []), ...(b.year === 2027 ? [['good', '2027 price']] : [])]);
const bayBits = y => bits([[y.land ? 'warn' : 'good', y.land ? 'Land in the way of the Bridge' : 'Clear line to the Bridge'], ['', `${dist(y.km)} to Bridge`], ['', `${y.barges} of 8 barges in clear line`], [y.anchor === 'no' ? 'warn' : y.anchor === 'yes' ? 'good' : '', ANCHOR[y.anchor]], ...(y.max ? [['warn', `Boats up to ${y.max} m`]] : [])]);
const ANCHOR = {yes: 'Anchoring marked', rec: 'Recommended area', no: 'No anchoring marked', comm: 'Commercial boats only'};
function priceLine(b) {
  const n = people(), now = cost(b, n), f = full(b);
  return `<p class="price" style="color:inherit"><b>${round(f.each)} each</b> <span>if ${f.n} come. ${money(f.n === n ? now : cost(b, f.n))} for the boat</span></p>` +
    (f.n === n ? '' : S.budget === null || now / n <= S.budget ? `<p class="need no">With just your ${n}: ${round(now / n)} each</p>` : `<p class="need">Bring ${need(b, S.budget) - n} more to get under ${money(S.budget)} each</p>`);
}
const boatCard = b => `<article class="card${b.booked && b.year !== 2027 ? ' sold' : ''}" data-id="${b.id}"><div class="ph">${boatPic(b)}${b.booked && b.year !== 2027 ? '<span class="tag sold">Booked out for 2026</span>' : ''}${heart(b.id, b.name, S.saved.includes(b.id))}</div>
  <div class="t"><h2><button data-open="${b.id}">${esc(b.name)}</button></h2></div><p>${KIND[b.kind]}, ${esc(timeText(b))}</p><div class="m">${boatBits(b)}</div>${priceLine(b)}</article>`;
const bayCard = y => `<article class="card" data-id="${y.id}"><div class="ph">${bayPic(y)}${heart(y.id, y.name, S.bays.includes(y.id))}</div>
  <div class="t"><h2><button data-open="${y.id}">${esc(y.name)}</button></h2></div><p>${y.side === 'east' ? 'East' : 'West'} of the Bridge</p><div class="m">${bayBits(y)}</div></article>`;
const ticketTotal = t => S.adults * t.adult + S.kids.length * t.child;
const ticketCard = t => `<article class="card static"><div class="ph">${art({id: t.id, km: null, lng: 151.22, boat: 'cruiser'})}</div><div class="t"><h2>${esc(t.name)}</h2></div><p>Shared cruise, ${esc(t.wharf)}</p>
  <div class="m">${bits([['', `Adult ${money(t.adult)}`], ['', `Child ${money(t.child)}`]])}</div><p class="price" style="color:inherit"><b>${money(ticketTotal(t))}</b> <span>for your ${people()}, ${round(ticketTotal(t) / people())} each</span></p>${t.note ? `<p class="fine">${esc(t.note)}</p>` : ''}<p style="margin-top:8px"><a href="${esc(t.src)}" target="_blank" rel="noopener">Check the broker page</a></p></article>`;

/* ---------- map ---------- */
let map; const pins = new Map(), layer = {};
const C = {shut: '#d81e5b', anchor: '#e58a1f', comm: '#6b3fa0', navy: '#1d1f27', sup: '#2a8f5b', way: '#1657c4'};
const NIGHT = {
  900: ['3pm to 8pm', 'The limit is 6 knots with no wash until 2am, or less where signs say so. Get to your bay now: Farm Cove and Athol Bay fill up fast.', []],
  1200: ['8pm to 10pm', 'The pink zones are closed. You cannot pass under the Bridge until about 12:45am, except in the 10pm escort, which only goes west.', ['shut']],
  1320: ['10pm sharp', 'The only way across: an escorted trip under the Bridge, east to west, from Kirribilli to Blues Point. Gather from 9:30pm.', ['shut', 'way']],
  1380: ['11pm to 12:45am', 'The water by White Bay and the Anzac Bridge closes too. Boats in Blackwattle and Rozelle bays are shut in.', ['shut', 'late']],
  1485: ['From about 12:45am', 'The zones lift and you can head home both ways. No faster than 6 knots, with no wash, until 2am. Go slower in the crowd.', []]
};
const bayLabel = y => y.name.replace(/^Off /, '').replace(/ Bay$/, '').replace(/^Commercial.*/, 'Commercial');
function initMap() {
  map = L.map('map', {zoomControl: false}).setView([-33.856, 151.215], 13);
  L.control.zoom({position: 'topright'}).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, className: 'tiles', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. Zones: Transport for NSW'}).addTo(map);
  const area = (p, color, fillOpacity, more) => L.polygon(p, {color, weight: 1.5, fillOpacity, interactive: false, ...more});
  layer.shut = L.layerGroup([...ZONES.main, ...ZONES.darling].map(p => area(p, C.shut, .22)));
  layer.late = L.layerGroup(ZONES.anzac.map(p => area(p, C.shut, .4)));
  L.layerGroup([...ZONES.noanchor.map(p => area(p, C.anchor, .4, {weight: 1})), ...ZONES.commercial.map(p => area(p, C.comm, .25, {weight: 1})), ...ZONES.naval.map(p => area(p, C.navy, .45, {weight: 1})), ...ZONES.superyacht.map(p => area(p, C.sup, .25, {weight: 1})), L.polyline(ZONES.shore, {color: C.anchor, weight: 4, interactive: false})]).addTo(map);
  const label = (at, html) => L.marker(at, {interactive: false, keyboard: false, zIndexOffset: -4000, icon: L.divIcon({className: '', iconSize: [0, 0], html})});
  layer.way = L.layerGroup([...ZONES.escort.map(p => L.polyline(p, {color: C.way, weight: 4, interactive: false})), label(ZONES.marshal, '<div class="mark" style="background:#1657c4">Gather 9:30pm</div>')]);
  for (const p of ZONES.barges) L.circleMarker(p, {radius: 4, color: '#fff', weight: 1.5, fillColor: C.shut, fillOpacity: 1, interactive: false}).addTo(map);
  for (const [t, a, b] of [['Harbour Bridge', -33.8523, 151.2108], ['Opera House', -33.8568, 151.2153]]) label([a, b], `<div class="mark">${t}</div>`).addTo(map);
  for (const y of BAYS) {
    const k = L.marker([y.lat, y.lng], {title: y.name, icon: L.divIcon({className: '', iconSize: [0, 0], html: `<div class="pin"><span>${bayLabel(y)}</span></div>`})});
    k.bindPopup(() => `<button class="mini" data-open="${y.id}">${bayPic(y)}<div><b>${esc(y.name)}</b><div class="m" style="padding:0">${bayBits(y)}</div></div></button>`, {closeButton: false, offset: [0, -8]});
    k.on('mouseover', () => light(y.id, true)).on('mouseout', () => light(y.id, false)); pins.set(y.id, k);
  }
  map.on('zoomend', thin);
}
const pinEl = id => pins.get(id)?.getElement()?.querySelector('.pin');
const zed = y => (S.bays.includes(y.id) ? 3000 : 0) + (y.anchor === 'yes' ? 2000 : y.anchor === 'no' ? 0 : 1000);
function light(id, on) { const y = BAYS.find(q => q.id === id); if (y) { pinEl(id)?.classList.toggle('on', on); pins.get(id).setZIndexOffset(on ? 9000 : zed(y)); } document.querySelector(`.card[data-id="${id}"]`)?.classList.toggle('on', on); }
let shown = BAYS;
function drawPins() {
  shown = S.view === 'bays' ? results() : BAYS;
  for (const y of BAYS) {
    const k = pins.get(y.id); if (!shown.includes(y)) { k.remove(); continue; }
    if (!map.hasLayer(k)) k.addTo(map); k.setZIndexOffset(zed(y)); pinEl(y.id).className = `pin ${y.anchor}` + (S.bays.includes(y.id) ? ' fav' : '');
  }
  thin();
}
function thin() { // where labels would overlap, the lower-ranked one shrinks to a dot until you zoom in
  const taken = [];
  for (const y of [...shown].sort((a, b) => zed(b) - zed(a) || a.km - b.km)) {
    const el = pinEl(y.id); if (!el) continue; const p = map.latLngToLayerPoint([y.lat, y.lng]), w = bayLabel(y).length * 3.6 + 13, hit = taken.some(t => Math.abs(t.x - p.x) < t.w + w && Math.abs(t.y - p.y) < 28);
    el.classList.toggle('dot', hit); if (!hit) taken.push({x: p.x, y: p.y, w});
  }
}
function drawHour() {
  const [t, say, on] = NIGHT[S.hour]; $('when').textContent = t; $('key').textContent = say;
  for (const k of ['shut', 'late', 'way']) on.includes(k) ? layer[k].addTo(map) : layer[k].remove();
  for (const b of document.querySelectorAll('[data-hour]')) b.setAttribute('aria-pressed', +b.dataset.hour === S.hour);
  $('swatches').innerHTML = [['#17264d', 'Anchoring marked'], ['#fff;border:1px solid #a9acb6', 'Recommended'], [C.shut, 'Closed zone'], [C.anchor, 'No anchoring or landing'], [C.comm, 'Commercial boats'], [C.navy, 'Navy, keep out'], [C.sup, 'Superyachts over 30 m']].map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('');
}
const fit = () => { if (map.getSize().x) map.fitBounds([[-33.8715, 151.176], [-33.8415, 151.258]], {paddingTopLeft: [10, 10], paddingBottomRight: [10, document.querySelector('.key').offsetHeight + (matchMedia('(max-width:900px)').matches ? 90 : 30)]}); };

/* ---------- the plan tab: every figure is worked out from the boats above ---------- */
const boat = id => BOATS.find(b => b.id === id), bay = id => BAYS.find(y => y.id === id);
function planPage() {
  const sc = boat('seascape'), tg = boat('tiger'), am = boat('ambiance'), ss = boat('sunseeker'), p21 = boat('pontoon-21'), ea = (t, n) => round(tierCost(t, n) / n), lo = Math.min(...TICKETS.map(t => t.adult)), hi = Math.max(...TICKETS.map(t => t.adult));
  const crewLow = BOATS.filter(b => b.group === 'crew' && b.drinks === 'byo').map(b => full(b, 1, 'byo').each);
  return `<div class="plan"><section><h2>How to do it for less</h2><p>You pay for the whole boat, so the price each depends on how many you bring. <button class="link" data-open="seascape">Seascape</button> is ${money(sc.tiers[0].base)} for 2027:</p>
    <div class="cmp"><table><tbody>${[8, 14, 20].map(n => `<tr><th>${n} people</th><td>${ea(sc.tiers[0], n)} each</td></tr>`).join('')}<tr><th>Shared-boat ticket</th><td>${money(lo)} to ${money(hi)} an adult, for 2026</td></tr></tbody></table></div>
    <ul style="margin-top:14px"><li><b>Fill the boat.</b> The lowest price we found is ${ea(tg.tiers[0], 43)} each, for 43 people on Tiger 3 or 4 in 2026.</li>
    <li><b>Bring your own drinks.</b> Going all-inclusive adds ${round((tierCost(am.tiers[1], 40) - tierCost(am.tiers[0], 40)) / 40)} each on Ambiance with 40 people. On Sun Seeker with 25, the drinks package alone adds ${round((ss.tiers[1].base - ss.tiers[0].base) / 25)} each.</li>
    <li><b>Driving it yourself is not the bargain it looks.</b> The 21 ft pontoon is ${ea(p21.tiers[0], 12)} each with 12 people. It has no toilet, and your driver has to stay sober. ${crewLow.filter(x => x < p21.tiers[0].base / 12).length} BYO boats you don't drive yourself cost less a head when full.</li>
    <li><b>Know someone with a boat?</b> That is the cheapest seat of all. Offer to cover fuel, food and a mooring. The rules below still apply.</li></ul></section>
   <section><h2>When to book</h2><p>Book early. On 29 December 2026, <a href="https://sydneyhs.com.au/new-years-eve-private-cruises/" target="_blank" rel="noopener">one broker's list</a> showed 73 of 78 private boats booked for this New Year's Eve. One operator suggests 6 to 9 months ahead, so aim for March to June. Expect a deposit of 25% to 50%, with the rest due about two weeks before. Get your group to pay their share first.</p></section>
   <section><h2>The night on the water</h2><div class="cmp"><table><tbody>${[['3pm', 'The 6-knot, no-wash limit starts. Head to your bay.'], ['8pm', 'Exclusion zones close. No boats under the Bridge.'], ['9pm', 'First fireworks.'], ['9:30pm', 'Boats gather off Kirribilli if they want to go west.'], ['10pm sharp', 'Escorted crossing, east to west only.'], ['11pm', 'The zone by White Bay and the Anzac Bridge closes. Blackwattle and Rozelle bays are shut in.'], ['Midnight', 'Main fireworks.'], ['12:45am', 'Zones lift, roughly. Boats can cross both ways, at 6 knots at most and with no wash.'], ['2am', '6-knot limit ends.']].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</tbody></table></div>
    <p><b>Choose your side first.</b> From 8pm until about 12:45am a boat on the west side cannot come east at all. Board, watch and get off on the same side if you can.</p></section>
   <section><h2>Wharves that close</h2><p>Many public wharves close for the night, so check where the boat will pick you up and drop you off. Times reopening are on 1 January.</p><div class="cmp"><table><thead><tr><th>Wharf</th><th>Closes</th><th>Reopens</th></tr></thead><tbody>${WHARVES.map(w => `<tr><th>${esc(w[0])}</th><td>${esc(w[1])}</td><td>${esc(w[2])}</td></tr>`).join('')}</tbody></table></div></section>
   <section><h2>Taking kids</h2><ul><li>Some boats count every baby as a passenger. We assume they all do.</li><li>Children under 12 must wear a lifejacket at all times on boats under 4.8 metres, and in the open areas of boats under 8 metres when under way, which includes drifting. That covers both pontoon boats here.</li><li>Ask for child-size lifejackets when you book, not on the night.</li><li>You can't pop ashore. Choose a boat with a toilet and somewhere dark and dry to sleep.</li></ul></section>
   <section><h2>If one of you is driving</h2><ul>${DRIVE.map(q => `<li>${q}</li>`).join('')}</ul><p>This is a summary. Read the <a href="https://www.nsw.gov.au/driving-boating-and-transport/boating-and-marine/using-waterways-boating-and-transport-information/boating-on-sydney-harbour/sydney-harbour-major-events/sydney-harbour-new-years-eve-2026" target="_blank" rel="noopener">official page and map</a> in full before you go.</p></section>
   <section><h2>Ask before you pay</h2><ol class="ask">${ASK.map(q => `<li>${q}</li>`).join('')}</ol></section></div>`;
}
const DRIVE = ['Pick a confident adult who has driven a boat at night. You need a licence to go 10 knots or more. The limit on the night is 6, or less where signs or the boating map say so, but the hirer still asks for a licence or boating experience, and licence holders under 16 must not drive at night.', 'Never drive affected by alcohol or any drug, whatever your reading. No illegal drugs. Stay under 0.05, or at zero if under 18. Passengers should stay under the limit too. Police run random breath and drug tests under way, which includes drifting. Stay under the limit at anchor too, in case you have to move.', 'Keep your navigation lights on from sunset to sunrise, and show a white all-round light at anchor. Keep a lookout at all times.', 'Everyone on board needs a lifejacket that fits. On a boat under 4.8 metres, everyone must wear one at night. Children under 12 must wear one at all times on boats that small, and in the open areas of boats under 8 metres when under way. Everyone must put one on when the skipper says so.', "Don't anchor close to ferry channels or zone boundaries, or within 200 metres of submarine cables or pipelines. Check the boating map for those.", 'Practise anchoring first. Leave three boat lengths between boats, and use rope and chain at least three times the depth.', 'Never stop, drift or anchor in the transit zone under the Bridge and on either side of it. The official map shows its edges.', 'Listen to VHF 16 and 88. In an emergency call 000.'];
const ASK = ['How many people are allowed on the night, counting babies?', 'What will the total be, with wharf fees, BYO fees, cleaning and surcharges?', 'Which wharf do we board at, and is it open at that time? Where and when do we get off?', 'Which bay will we watch from, and which side of the Bridge is it?', 'How many toilets work, and is there one we can use all night?', 'Is there shelter if it rains, and somewhere for kids to lie down?', 'What if the fireworks or the trip are cancelled for weather? What do we get back?'];

/* ---------- draw ---------- */
function labels() {
  const k = S.kids.length; $('lGroup').textContent = `${S.adults} adult${S.adults > 1 ? 's' : ''}${k ? `, ${k} kid${k > 1 ? 's' : ''}` : ''}`;
  $('lBudget').textContent = S.budget === null ? 'Any' : `Up to ${money(S.budget)} each`; $('lDrink').textContent = want() === 'all' ? 'All-inclusive' : DRINKS[S.drink];
  const n = S.saved.length + S.bays.length; $('saved').textContent = n ? `Saved (${n})` : 'Saved'; $('tray').hidden = n < 2; $('tray').textContent = `Compare ${n}`;
}
function draw() {
  labels(); save();
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === S.view);
  const tix = S.view === 'boats' && S.cat === 'ticket', list = results(), n = people();
  $('cats').hidden = S.view !== 'boats'; $('chips').hidden = S.view === 'plan' || tix; $('bar').hidden = S.view === 'plan'; $('sort').hidden = tix;
  $('cats').innerHTML = CATS.map(([id, t]) => `<button data-cat="${id}" aria-pressed="${S.cat === id}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>${t}</button>`).join('');
  if (S.view === 'plan') $('body').innerHTML = planPage();
  else {
    $('sort').innerHTML = Object.entries(SORTS[S.view]).map(([k, v]) => `<option value="${k}" ${k === S.sort ? 'selected' : ''}>${v[0]}</option>`).join('');
    const all = pool(), x = $('chips').scrollLeft;
    $('chips').innerHTML = chips().map(([id, t]) => { const on = S.chips.includes(id), c = all.filter(q => passes(q, [...new Set([...S.chips, id])])).length; return `<button class="chip" data-chip="${id}" aria-pressed="${on}" ${!c && !on ? 'disabled' : ''}>${t} <i>${c}</i></button>`; }).join('') + (S.chips.length ? '<button class="chip" id="clear" style="border-color:transparent;text-decoration:underline">Clear all</button>' : '');
    $('chips').scrollLeft = x;
    if (S.view === 'boats') {
      const inCat = BOATS.filter(CATS.find(c => c[0] === S.cat)[2]), tiny = inCat.filter(b => tiers(b).length && !fits(b)).length, dry = inCat.filter(b => !tiers(b).length).length, dear = S.budget === null ? 0 : inCat.filter(b => fits(b) && need(b, S.budget) === null).length;
      const hid = [tiny && `${tiny} hidden: too small for ${n}`, dear && `${dear} hidden: over budget even when full`, dry && `${dry} hidden: different drinks deal`].filter(Boolean);
      $('count').textContent = tix ? `${TICKETS.length} shared cruises, sold by the seat` : `${list.length} whole boat${list.length === 1 ? '' : 's'} that fit${list.length === 1 ? 's' : ''} your ${n}`;
      $('sub').textContent = tix ? 'Here to compare. You share the boat with strangers.' : hid.join('. ') || `Shared-boat tickets cost ${money(Math.min(...TICKETS.map(t => t.adult)))} or more an adult, to compare.`;
    } else { $('count').textContent = `${list.length} place${list.length === 1 ? '' : 's'} to watch from`; $('sub').textContent = 'On a crewed boat the skipper chooses, so agree on a bay before you pay.'; }
    $('body').innerHTML = `<div class="grid">${(tix ? TICKETS.map(ticketCard) : list.map(S.view === 'boats' ? boatCard : bayCard)).join('') || `<div class="none"><h2>Nothing matches</h2><p>${S.view === 'boats' && n > 50 ? 'The biggest boat here holds 50. Try splitting across two.' : 'Try removing a filter or raising the budget.'}</p><button class="pill" id="reset">Clear filters</button></div>`}</div>`;
  }
  drawPins();
}
function pops() {
  $('pGroup').innerHTML = groupMenu(S, 'On a boat, count everyone, babies too. Start with who is definitely coming.').replace('Prices depend on age', 'Under 18, babies included');
  $('pBudget').innerHTML = `<b>Most you'd pay per person</b><p class="fine" style="margin-top:2px">We show boats that can get there if you bring enough people.</p><div class="opts">${BUDGETS.map(v => `<button class="chip" data-bud="${v}" aria-pressed="${S.budget === v}">${v === null ? 'Any' : money(v)}</button>`).join('')}</div>`;
  $('pDrink').innerHTML = `<b>Food and drinks</b><p class="fine" style="margin-top:2px">BYO is cheaper. Included means a drinks package, often with food.</p><div class="opts">${Object.entries(DRINKS).map(([k, t]) => `<button class="chip" data-drink="${k}" aria-pressed="${want() === k}">${t}</button>`).join('')}</div>`;
}

/* ---------- one boat: split it, fill it, invite people ---------- */
let P = null; // {id, tier, n, by} for the open boat
function sums() {
  const b = boat(P.id), t = b.tiers[P.tier], n = Math.min(P.n, t.max), total = tierCost(t, n), payers = P.by === 'adults' ? n - S.kids.length : n;
  return {b, t, n, total, payers, each: total / payers};
}
function invite() {
  const {b, t, n, total, each} = sums(), us = people();
  return `New Year's Eve on the harbour? I'm looking at ${b.name}, a whole boat for up to ${t.max}.\n${b.year === 2026 ? 'In 2026 it was ' : ''}${money(total)}${b.year === 2027 ? ' for 2027' : b.year ? '' : ' (year not stated)'}, so about ${round(each)} each if ${n} of us go${P.by === 'adults' ? ' and our kids ride free' : ''}.\n${!b.crew ? 'One of us drives' : b.said ? 'Skipper included' : 'Skipper to confirm'}, ${inc(t) ? 'drinks included' : b.drinks === 'ask' ? 'drinks to confirm' : 'bring your own drinks'}, ${looText(b).toLowerCase().replace('ask about toilets', 'toilets to confirm')}.\n${b.short ? `It covers the ${b.short === 'mid' ? 'midnight' : '9pm'} show only, for two hours.\n` : ''}${n > us ? `We have ${us} and need ${n - us} more. ` : ''}Are you in? Nothing is booked yet.`;
}
function box() {
  const {b, t, n} = sums(), lo = people();
  $('box').innerHTML = `<h3 id="xEach"></h3><p style="color:var(--mute)" id="xFor"></p>
   ${b.tiers.length > 1 ? `<div class="pick">${b.tiers.map((q, i) => `<button data-tier="${i}" aria-pressed="${i === P.tier}" ${q.max < lo ? 'disabled' : ''}><span>${esc(q.label)}</span><span>${money(q.base)}${q.pp ? ` + ${money(q.pp)} each` : ''}</span></button>`).join('')}</div>` : ''}
   <div class="fill"><label for="fill"><span>How many are coming?</span><span id="xN"></span></label><input type="range" id="fill" min="${lo}" max="${t.max}" value="${n}" ${lo >= t.max ? 'disabled' : ''}><div class="ends"><span>${lo}, your group</span><span>${t.max}, full</span></div></div>
   ${S.kids.length ? `<div class="seg split" role="group" aria-label="Who pays"><button data-by="all" aria-pressed="${P.by === 'all'}">Everyone pays</button><button data-by="adults" aria-pressed="${P.by === 'adults'}">Your kids free</button></div>` : ''}
   <dl id="xSum"></dl><p class="need" id="xNeed"></p>
   <button class="cta" id="invite">Copy an invite for friends</button><button class="cta" data-save="${b.id}">${S.saved.includes(b.id) ? 'Remove from saved' : 'Save to compare'}</button><a class="cta" href="${esc(b.src)}" target="_blank" rel="noopener">Check the ${/operator/.test(b.by) ? 'operator' : 'broker'} page</a>${b.src2 ? `<p class="fine">We also used <a href="${esc(b.src2)}" target="_blank" rel="noopener">a second broker's page</a>.</p>` : ''}
   <p id="copied" class="fine" role="status"></p>
   <p class="fine">${b.year === 2027 ? 'Listed as a 2027 price' : b.year ? 'A 2026 price. Expect 2027 to be higher' : 'The page does not say which year this price is for'}, read 29 Dec 2026. ${inc(t) ? 'Check exactly what the package covers.' : b.drinks === 'ask' ? 'Ask what food and drinks are included.' : 'Food and drinks are extra.'}${b.deposit ? ` Deposit ${b.deposit}%.` : ''}</p>`;
  figures();
}
function figures() { // the slider itself is left alone, so dragging it is not interrupted
  const {t, n, total, payers, each} = sums(), more = n - people();
  $('xEach').textContent = `${round(each)} ${P.by === 'adults' ? 'each to pay' : 'each'}`; $('xFor').textContent = `${money(total)} for ${n} ${n === 1 ? 'person' : 'people'}`; $('xN').textContent = n;
  $('xSum').innerHTML = `<div><dt>${esc(t.label)}</dt><dd>${money(t.base)}</dd></div>${n > t.upto ? `<div><dt>${n - t.upto} extra × ${money(t.extra)}</dt><dd>${money((n - t.upto) * t.extra)}</dd></div>` : ''}${t.pp ? `<div><dt>BYO fee, ${n} × ${money(t.pp)}</dt><dd>${money(n * t.pp)}</dd></div>` : ''}<div class="sum"><dt>Split ${payers} ways</dt><dd>${round(each)}</dd></div>`;
  $('xNeed').textContent = more ? `You need ${more} more ${more === 1 ? 'person' : 'people'}` : ''; $('copied').textContent = '';
}
function detailBoat(id) {
  const b = boat(id), pick = tiers(b)[0] ?? b.tiers[0];
  let tier = b.tiers.indexOf(pick); if (b.tiers[tier].max < people()) tier = Math.max(0, b.tiers.findIndex(t => t.max >= people()));
  P = {id, tier, n: b.tiers[tier].max, by: 'all'};
  const cap = Math.max(...b.tiers.map(t => t.max)), small12 = b.len !== null && b.len < 8;
  const st = [[cap, b.infant ? 'Most people, babies count' : 'Most people for the night'], [b.loos === null ? 'Ask' : b.loos || 'None', b.loos ? `Toilet${b.loos > 1 ? 's' : ''}, ${Math.ceil(cap / b.loos)} people ${b.loos > 1 ? 'each' : 'to one'} when full` : 'Toilets'], [!b.crew ? 'One of you' : b.said ? 'Included' : 'Likely, ask', 'Skipper'], [drinkText(b), 'Drinks'], [timeText(b), b.start === null ? 'Length' : showText(b)], [b.len ? `${b.len} m` : 'Ask', b.len ? (b.len <= 15 ? 'Long. Farm Cove allows it' : 'Long. Too big for Farm Cove') : 'Length. Farm Cove limit is 15 m']];
  const kids = [b.kids ? 'The page says children are welcome, with an adult watching them. Confirm child lifejackets in the right sizes before you book.' : 'The page does not mention children. Ask before you book.', b.infant ? 'Babies count towards the limit.' : 'We found no rule on babies, so we count them towards the limit.', b.loos === 0 ? 'There is no toilet for the whole trip, which is hard with small children.' : '', small12 ? 'Children under 12 must wear a lifejacket in the open areas when under way, which includes drifting.' : b.len === null ? 'The length is not listed. If it is under 8 metres, children under 12 must wear a lifejacket in the open areas when under way.' : ''].filter(Boolean);
  const gaps = [b.crew && !b.said && 'Is a skipper included in the price?', b.loos === null && 'Does it have a toilet, and how many?', b.wharf === 'To be confirmed' && 'Which wharf, both ways? The page says it will be confirmed later.', b.len === null && 'How long is it? Farm Cove only takes boats up to 15 metres.', !b.kids && S.kids.length && 'Are children allowed, and how many lifejackets do you have in their sizes?', b.drinks === 'ask' && 'Is it BYO, a bar or a package?', b.crew ? 'Which bay will you anchor in, and on which side of the Bridge?' : 'What experience does the driver need, and when is the handover?', (b.short || b.start === 1200) && 'The zones are closed when we board. How do we get to a viewing spot and back?', 'What do we get back if it is cancelled?'].filter(Boolean);
  $('dlg').innerHTML = `<div class="x"><span>${b.booked && b.year !== 2027 ? 'Booked out for 2026' : b.year === 2027 ? 'Priced for 2027' : 'Availability not checked'}</span><button data-close aria-label="Close">×</button></div><div class="in"><h2 id="dt">${esc(b.name)}</h2><p style="color:var(--mute)">${KIND[b.kind]}, ${b.group === 'self' ? 'hired' : 'listed'} by ${esc(b.by)}</p>
   <div class="gal">${boatWide(b)}</div><p class="fine credit">Illustration, not this boat. See the listing for photos.</p>
   <div class="cols"><div><div class="sec"><p>${esc(b.about)}</p></div>${b.heads.length ? `<div class="sec"><h3>Know before you book</h3><ul class="heads">${b.heads.map(h => `<li>${esc(h)}</li>`).join('')}</ul></div>` : ''}
   <div class="sec stats">${st.map(([v, t]) => `<div><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('')}</div>
   <div class="sec"><h3>Getting on</h3><p>${esc(b.wharf)}. ${b.wharf === 'To be confirmed' ? 'Many public wharves close for the night, so get this in writing.' : ''}</p></div>
   <div class="sec"><h3>Kids on board</h3><p>${kids.join(' ')}</p></div>
   ${b.crew ? `<div class="sec"><h3>Who drives</h3><p>${b.said ? 'A skipper comes with the boat.' : 'The listing does not mention a skipper. This is not listed as a self-drive boat, so one is likely, but ask.'} Skippers of commercial boats must stay under 0.02. The government suggests passengers go easy too, because falling overboard is more likely after a few drinks.</p></div>` : `<div class="sec"><h3>If one of you is driving</h3><ul class="heads">${DRIVE.map(q => `<li>${q}</li>`).join('')}</ul><p style="margin-top:10px">Your driver counts as one of the passengers.</p></div>`}
   <div class="sec"><h3>Ask them this</h3><ol class="ask">${gaps.map(g => `<li>${esc(g)}</li>`).join('')}</ol></div></div>
   <aside class="box" id="box"></aside></div></div>`;
  if (cap < people()) $('box').innerHTML = `<h3>Too small for your ${people()}</h3><p style="margin-top:8px">It holds ${cap}. Change who is coming, or look for a bigger boat.</p><button class="cta" data-save="${b.id}">${S.saved.includes(b.id) ? 'Remove from saved' : 'Save to compare'}</button><a class="cta" href="${esc(b.src)}" target="_blank" rel="noopener">Check the listing</a>`; else box();
  open(id);
}
function detailBay(id) {
  const y = bay(id), on = S.bays.includes(id), mine = S.saved.map(boat);
  const home = y.side === 'east' ? "The Bridge is closed from 8pm to about 12:45am. To go west before then, gather off Kirribilli from 9:30pm for the escorted crossing at 10pm sharp, which means missing midnight from here. Otherwise wait for the zones to lift." : 'From 8pm to about 12:45am you cannot go east under the Bridge at all. There is no escort in this direction. If your wharf is on the east side, you wait.';
  $('dlg').innerHTML = `<div class="x"><span>${ANCHOR[y.anchor]}</span><button data-close aria-label="Close">×</button></div><div class="in"><h2 id="dt">${esc(y.name)}</h2><p style="color:var(--mute)">${y.side === 'east' ? 'East' : 'West'} of the Bridge</p><div class="gal">${bayPic(y)}</div>${y.photo ? credit({id: y.photo}).replace('credit">', 'credit">Taken from the shore, not a boat. ') : '<p class="fine credit">Illustration, not a view from the bay.</p>'}
   <div class="cols"><div><div class="sec"><p>${esc(y.about)}</p></div><div class="sec stats">${[[dist(y.km), 'To the Harbour Bridge'], [y.land ? 'Land in the way' : 'Clear', 'Straight line to the Bridge'], [`${y.barges} of 8`, 'Harbour barges in clear line'], [dist(y.near), 'To the closest barge'], [y.max ? `${y.max} m` : 'None listed', 'Longest boat allowed'], [ANCHOR[y.anchor], 'On the official map']].map(([a, t]) => `<div><b>${esc(a)}</b><span>${esc(t)}</span></div>`).join('')}</div>
   ${y.heads.length ? `<div class="sec"><h3>Know before you go</h3><ul class="heads">${y.heads.map(h => `<li>${esc(h)}</li>`).join('')}</ul></div>` : ''}
   <div class="sec"><h3>What you'll see</h3><p>${y.land ? `A straight line to the Bridge crosses about ${dist(y.land)} of land from the point we measured. You may still see high fireworks above it. Moving within the bay can change the view.` : 'From the point we measured, nothing but water sits between you and the Bridge. Other boats can still block it.'}</p></div>
   <div class="sec"><h3>Getting home</h3><p>${home} After that the limit is 6 knots with no wash until 2am. That is at least 5 to 6 minutes a kilometre, and much longer in the crowd.</p></div></div>
   <aside class="box"><h3>${y.comm ? 'Crewed charters only' : 'Plan around it'}</h3>${mine.length ? `<dl>${mine.map(b => `<div><dt>${esc(b.name)}</dt><dd>${y.anchor === 'no' ? 'No anchoring' : y.comm ? b.crew ? 'Ask the skipper' : 'Not allowed' : y.max && b.len === null ? 'Ask its length' : y.max && b.len > y.max ? 'Too long' : 'Size is fine'}</dd></div>`).join('')}</dl><p class="fine">Only checked on length and type. Your skipper or hirer decides.</p>` : '<p style="margin-top:8px">Save a boat and we will check if it can go here.</p>'}
   <button class="cta" data-save="${y.id}">${on ? 'Remove from saved' : 'Save this bay'}</button><p class="fine">You can't reserve a bay. Arrive early and have a second choice.</p></aside></div></div>`;
  open(id);
}
function open(id) { if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; $('dlg').dataset.view = id; }
const detail = id => boat(id) ? detailBoat(id) : bay(id) && detailBay(id);

/* ---------- compare and share: the link holds group size and saved picks, never ages or budget ---------- */
const planLink = () => location.href.split(/[?#]/)[0] + '#plan?' + new URLSearchParams({a: S.adults, k: S.kids.length, d: want(), b: S.saved.join(','), y: S.bays.join(',')});
function readPlan() {
  if (!location.hash.startsWith('#plan?')) return null;
  const p = new URLSearchParams(location.hash.slice(6)), int = (k, lo, hi) => { const v = p.get(k); return /^\d{1,2}$/.test(v || '') && +v >= lo && +v <= hi ? +v : null; }, ids = (k, f) => [...new Set((p.get(k) || '').split(','))].filter(f);
  const adults = int('a', 1, 40), kids = int('k', 0, 12), b = ids('b', boat), y = ids('y', bay); return adults === null || kids === null || !(b.length + y.length) ? null : {adults, kids, b, y, d: ['any', 'byo', 'inc', 'all'].includes(p.get('d')) ? p.get('d') : 'any'};
}
let shared = null;
function compare(plan = null) {
  shared = plan; const B = (plan ? plan.b : S.saved).map(boat), Y = (plan ? plan.y : S.bays).map(bay), n = plan ? plan.adults + plan.kids : people(), d = plan ? plan.d : want();
  const c = b => cost(b, n, d), f = b => full(b, n, d), no = b => seats(b, d) < n;
  const small = b => !tiers(b, d).length ? 'Not offered that way' : 'Too small';
  const R = [[`Cost each for your ${n}`, b => no(b) ? null : c(b) / n, (v, b) => v === null ? small(b) : round(v), 'min'], ['Cost each if you fill it', b => f(b)?.each ?? null, (v, b) => v === null ? '–' : `${round(v)}, with ${f(b).n}`, 'min'], [`Whole boat for your ${n}`, b => no(b) ? null : c(b), v => v === null ? '–' : money(v)], ['That price is for', b => tiers(b, d).find(t => tierCost(t, n) === c(b) && !no(b))?.label ?? '–'], ['Price year', b => b.year ?? 'Not stated'], ['People', b => Math.max(...b.tiers.map(t => t.max))], ['Toilets', b => b.loos === null ? 'Ask' : b.loos || 'None'], ['Skipper', skipText], ['Drinks', drinkText], ['Shows', showText], ['Time', timeText], ['Boarding', b => b.wharf], ['Kids', b => b.kids ? 'Welcome' : 'Ask'], ['Babies count', b => b.infant ? 'Yes' : 'Assume yes'], ['Farm Cove (15 m)', b => b.len === null ? 'Ask' : b.len <= 15 ? 'Fits' : 'Too long'], ['Deposit', b => b.deposit ? b.deposit + '%' : 'Ask'], ['Status', b => b.booked && b.year !== 2027 ? 'Booked out for 2026' : 'Not checked'], ['Know before you book', b => b.heads.join(' ') || 'Check the listing']];
  const Q = [['To the Bridge', y => y.km, dist, 'min'], ['Line to the Bridge', y => y.land ? 'Land in the way' : 'Clear'], ['Barges in clear line', y => y.barges, v => `${v} of 8`, 'max'], ['Side', y => y.side === 'east' ? 'East' : 'West'], ['Anchoring', y => ANCHOR[y.anchor]], ['Longest boat', y => y.max ? y.max + ' m' : 'None listed'], ['Know before you go', y => y.heads.join(' ') || 'Check the official map']];
  const table = (list, rows, p) => `<div class="cmp"><table><thead><tr><th></th>${list.map(x => `<th>${p(x)}${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(([t, get, fmt = v => v, best]) => { const v = list.map(get), k = v.filter(q => q !== null), w = best && k.length > 1 && new Set(k).size > 1 ? Math[best](...k) : NaN; return `<tr><th>${t}</th>${v.map((q, i) => `<td class="${q === w ? 'best' : ''}">${esc(fmt(q, list[i]))}</td>`).join('')}</tr>`; }).join('')}<tr><th></th>${list.map(x => `<td>${plan ? x.src ? `<a href="${esc(x.src)}" target="_blank" rel="noopener">Check page</a>` : '' : `<button data-open="${x.id}">Details</button> &nbsp; <button data-save="${x.id}">Remove</button>`}</td>`).join('')}</tr></tbody></table></div>`;
  $('dlg').innerHTML = `<div class="x"><span id="dt">${plan ? 'Shared shortlist' : 'Saved by sea'}</span><button data-close aria-label="Close">×</button></div><div class="in">${plan ? `<h2>A boat shortlist for ${n}</h2><p style="margin:6px 0 16px">Nothing is booked. Most prices are from New Year's Eve 2026.</p>` : ''}${B.length && d !== 'any' ? `<p style="margin:0 0 14px">Prices are for ${{inc: 'packages with drinks, sometimes without food', all: 'food and drinks packages', byo: 'BYO'}[d]}.</p>` : ''}${B.length ? table(B, R, boatWide) : ''}${Y.length ? `<h3 style="margin:26px 0 8px">Where to watch</h3>${table(Y, Q, bayPic)}` : ''}
   ${B.length + Y.length ? `<p class="fine">Green marks the best figure in a row. Food and transport are extra.</p><div class="acts">${plan ? '<button class="cta" id="keep">Save these and explore</button><button class="cta" data-close>Just look around</button>' : '<button class="cta" id="share">Share this plan</button>'}</div><div id="linkbox" hidden><p id="linkmsg" role="status"></p><input id="link" readonly aria-label="Link to this plan"></div>${plan ? '' : '<p class="fine">Anyone with the link can see your boats, bays and how many adults and children. It leaves out ages and budget.</p>'}` : '<h2>Nothing saved yet</h2><p style="margin-top:8px">Tap the heart on boats and bays to compare them side by side.</p>'}</div>`;
  open('compare');
}
async function sharePlan() {
  const url = planLink();
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({title: "Our New Year's Eve boats", url}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch {}
  $('linkbox').hidden = false; $('link').value = url; $('linkmsg').textContent = ok ? 'Link copied. Paste it into your group chat.' : 'Copy this link into your group chat.'; if (!ok) $('link').select(); $('linkbox').scrollIntoView({block: 'nearest'});
}
async function copyInvite() {
  const text = invite(); let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch {}
  $('copied').innerHTML = `${ok ? 'Copied. Paste it into your group chat.' : 'Copy this into your group chat.'}<textarea id="copybox" readonly aria-label="Invite text"></textarea>`; $('copybox').value = text; if (!ok) $('copybox').select();
}

/* ---------- events ---------- */
const toggle = (a, id) => a.includes(id) ? a.filter(x => x !== id) : [...a, id];
document.addEventListener('click', e => {
  const q = a => e.target.closest(`[${a}]`), d = a => q(a)?.getAttribute(a), at = s => e.target.closest(s);
  if (q('data-pop')) { const id = d('data-pop'); return openPop($(id).hidden ? id : null); }
  if (q('data-ad')) { S.adults += +d('data-ad'); pops(); return draw(); }
  if (q('data-kid')) { S.kids = +d('data-kid') > 0 ? [...S.kids, 8] : S.kids.slice(0, -1); pops(); return draw(); }
  if (q('data-bud')) { const v = d('data-bud'); S.budget = v === 'null' ? null : +v; pops(); openPop(); return draw(); }
  if (q('data-drink')) { S.drink = d('data-drink'); if (S.cat === 'inc') S.cat = 'all'; pops(); openPop(); return draw(); }
  if (!at('.pop')) openPop();
  if (q('data-hour')) { S.hour = +d('data-hour'); save(); return drawHour(); }
  if (q('data-view') && !at('dialog')) { S.view = d('data-view'); S.chips = []; S.sort = S.view === 'bays' ? 'line' : 'fill'; $('list').scrollTop = 0; return draw(); }
  if (q('data-cat')) { S.cat = d('data-cat'); pops(); $('list').scrollTop = 0; return draw(); }
  if (q('data-chip')) { S.chips = toggle(S.chips, d('data-chip')); $('list').scrollTop = 0; return draw(); }
  if (at('#clear')) { S.chips = []; return draw(); }
  if (at('#reset')) { S.chips = []; S.budget = null; S.drink = 'any'; S.cat = 'all'; pops(); return draw(); }
  if (q('data-tier')) { const was = P.n === boat(P.id).tiers[P.tier].max; P.tier = +d('data-tier'); const m = boat(P.id).tiers[P.tier].max; P.n = was ? m : Math.min(P.n, m); return box(); }
  if (q('data-by')) { P.by = d('data-by'); return box(); }
  if (at('#invite')) return void copyInvite();
  if (q('data-save')) {
    const id = d('data-save'), key = boat(id) ? 'saved' : 'bays', v = $('dlg').open && $('dlg').dataset.view; S[key] = toggle(S[key], id); save(); labels(); drawPins();
    for (const h of document.querySelectorAll(`.heart[data-save="${id}"]`)) h.setAttribute('aria-pressed', S[key].includes(id));
    if (v === 'compare') compare(); else if (v) $('dlg').querySelector('.cta[data-save]').textContent = S[key].includes(id) ? 'Remove from saved' : key === 'bays' ? 'Save this bay' : 'Save to compare';
    return;
  }
  if (at('#share')) return void sharePlan();
  if (at('#keep')) { if (shared.d === 'all') S.cat = 'inc'; else { S.drink = shared.d; if (S.cat === 'inc') S.cat = 'all'; } pops(); S.saved = [...new Set([...S.saved, ...shared.b])]; S.bays = [...new Set([...S.bays, ...shared.y])]; $('dlg').close(); return draw(); }
  if (at('#wipe')) { try { localStorage.removeItem('harbour-night-sea'); } catch {} S = {...fresh(), adults: S.adults, kids: S.kids}; pops(); drawHour(); return draw(); }
  if (at('#saved,#tray')) return compare();
  if (q('data-close') || e.target === $('dlg')) return $('dlg').close();
  if (q('data-open')) return detail(d('data-open'));
  const c = at('.card'); if (c?.dataset.id) detail(c.dataset.id);
});
document.addEventListener('change', e => {
  if (e.target.dataset.age) { S.kids[+e.target.dataset.age] = +e.target.value; draw(); }
  if (e.target.id === 'sort') { S.sort = e.target.value; draw(); }
});
document.addEventListener('input', e => { if (e.target.id === 'fill') { P.n = +e.target.value; figures(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') openPop(); });
for (const [ev, on] of [['mouseover', true], ['mouseout', false]]) $('body').addEventListener(ev, e => { const c = e.target.closest('.card[data-id]'); if (c && !c.contains(e.relatedTarget)) light(c.dataset.id, on); });
$('toggle').onclick = () => { const on = document.body.classList.toggle('showmap'); $('toggle').textContent = on ? 'Show list' : 'Show map'; if (on) { map.invalidateSize(); fit(); thin();  } };
$('chips').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $('chips').scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false});
pops(); initMap(); drawHour(); fit(); draw();
$('dlg').addEventListener('close', () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); });
const openShared = () => { const p = readPlan(); if (p) compare(p); };
addEventListener('hashchange', openShared); openShared();
