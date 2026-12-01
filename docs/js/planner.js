// Room planner: "See it in your room". The customer picks a room type and enters the room's size; we draw a
// to-scale floor plan with a door, a window and the furniture that room usually has, place the product where it
// fits best, and check it against standard interior-design clearances (walkways, bed sides, dining chairs, door
// swing, rug borders). The piece can be dragged or rotated and the check updates live.
import { html, raw, esc, icon } from './core.js';

// ---------- product size & role ----------
export function parseDims(s) {
  s = String(s || '');
  let m;
  if ((m = /(\d+(?:\.\d+)?)'\s*[×x]\s*(\d+(?:\.\d+)?)'/.exec(s))) return { w: +m[1] * 12, d: +m[2] * 12 };
  if ((m = /(\d+(?:\.\d+)?)"\s*dia/i.exec(s))) { const h = /(\d+)"H/.exec(s); return { w: +m[1], d: +m[1], round: true, h: h ? +h[1] : null }; }
  if ((m = /(\d+(?:\.\d+)?)"W\s*[×x]\s*(\d+(?:\.\d+)?)"D(?:\s*[×x]\s*(\d+(?:\.\d+)?)"H)?/.exec(s))) return { w: +m[1], d: +m[2], h: m[3] ? +m[3] : null };
  if ((m = /(\d+(?:\.\d+)?)"W\s*[×x]\s*(\d+(?:\.\d+)?)"H/.exec(s))) return { w: +m[1], d: 2, h: +m[2], wall: true };
  if ((m = /2 panels,\s*(\d+)"W/.exec(s))) return { w: +m[1] * 2, d: 6, drapery: true };
  return null;
}
function roleOf(i, dm) {
  const c = i.category, n = i.name.toLowerCase();
  if (c === 'Sofas' || c === 'Sectionals') return 'sofa';
  if (c === 'Beds') return 'bed';
  if (c === 'Benches') return 'bench';
  if (c === 'Chairs') return n.includes('dining') ? 'dining-chair' : 'accent-chair';
  if (c === 'Tables') return n.includes('dining') || (dm.round && dm.w >= 42) ? 'dining-table' : 'coffee-table';
  if (c === 'Side Tables') return 'side-table';
  if (c === 'Nightstands') return 'nightstand';
  if (c === 'Dressers' || c === 'Cabinets' || c === 'Bookshelves') return 'case';
  if (c === 'Rugs') return 'rug';
  if (c === 'Lighting') return dm.h && dm.h > 50 ? 'floor-lamp' : dm.round ? 'table-lamp' : 'sconce';
  if (c === 'Mirrors') return dm.h && dm.h >= 60 ? 'floor-mirror' : 'art';
  if (c === 'Wall Art') return 'art';
  if (c === 'Window') return 'drapery';
  return null;
}
export function plannable(i) { const dm = parseDims(i.dimensions); return !!(dm && roleOf(i, dm)); }

const ROOMS = [
  ['living', 'Living room', 14, 16], ['bedroom', 'Bedroom', 12, 14], ['dining', 'Dining room', 12, 14],
  ['office', 'Home office', 10, 12], ['entry', 'Entryway', 7, 10], ['kids', "Kids' room", 10, 11],
];
const BEST_ROOM = { sofa: 'living', 'coffee-table': 'living', 'side-table': 'living', 'accent-chair': 'living', 'floor-lamp': 'living', rug: 'living', art: 'living',
  bed: 'bedroom', nightstand: 'bedroom', 'table-lamp': 'bedroom', case: 'bedroom', 'floor-mirror': 'bedroom', drapery: 'bedroom', sconce: 'bedroom',
  'dining-table': 'dining', 'dining-chair': 'dining', bench: 'entry' };
const WALLS = [['top', 'Top wall'], ['right', 'Right wall'], ['bottom', 'Bottom wall'], ['left', 'Left wall']];
const OPP = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

const FITS = {
  living: ['sofa', 'coffee-table', 'side-table', 'accent-chair', 'floor-lamp', 'table-lamp', 'rug', 'art', 'case', 'drapery', 'sconce', 'floor-mirror', 'bench'],
  bedroom: ['bed', 'nightstand', 'case', 'rug', 'art', 'table-lamp', 'floor-lamp', 'floor-mirror', 'bench', 'accent-chair', 'drapery', 'sconce', 'side-table'],
  dining: ['dining-table', 'dining-chair', 'case', 'rug', 'art', 'sconce', 'drapery', 'floor-lamp'],
  office: ['case', 'accent-chair', 'table-lamp', 'floor-lamp', 'rug', 'art', 'sconce', 'drapery', 'side-table'],
  entry: ['bench', 'case', 'floor-mirror', 'art', 'rug', 'sconce', 'side-table'],
  kids: ['bed', 'case', 'rug', 'table-lamp', 'nightstand', 'art', 'accent-chair', 'drapery'],
};
// remembers each room type's size; opens on the last room used if this product belongs there
function loadRoom(role) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('vh_rooms') || '{}') || {}; } catch (_) {}
  const last = saved._last;
  const type = last && (FITS[last] || []).includes(role) ? last : BEST_ROOM[role] || 'living';
  const def = ROOMS.find(x => x[0] === type), r = saved[type];
  return r ? { type, ...r } : { type, wf: def[2], wi: 0, lf: def[3], li: 0, door: 'bottom', win: 'top' };
}
function saveRoom(type, r) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('vh_rooms') || '{}') || {}; } catch (_) {}
  saved[type] = r; saved._last = type;
  try { localStorage.setItem('vh_rooms', JSON.stringify(saved)); } catch (_) {}
}
function savedRoom(type) { try { return (JSON.parse(localStorage.getItem('vh_rooms') || '{}') || {})[type] || null; } catch (_) { return null; } }

// ---------- HTML ----------
export function plannerHTML(i) {
  const dm = parseDims(i.dimensions), role = roleOf(i, dm);
  const r = loadRoom(role);
  const opt = (list, v) => list.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return html`<details class="planner" data-planner data-item="${JSON.stringify({ name: i.name, dimensions: i.dimensions, category: i.category })}">
    <summary>${icon('ruler')}<span><b>See it in your room</b><small>Floor-plan fit check · enter your room's size</small></span><span class="pl-chev">▾</span></summary>
    <div class="pl-body"><form class="pl-form" data-plform>
      <label class="field"><span>Type of room</span><select name="type">${raw(opt(ROOMS.map(x => [x[0], x[1]]), r.type))}</select></label>
      <div class="pl-dims"><label class="field"><span>Room width (left to right)</span><div class="ftin"><input name="wf" type="number" min="4" max="60" value="${r.wf}" inputmode="numeric"><em>ft</em><input name="wi" type="number" min="0" max="11" value="${r.wi}" inputmode="numeric"><em>in</em></div></label>
        <label class="field"><span>Room length (top to bottom)</span><div class="ftin"><input name="lf" type="number" min="4" max="60" value="${r.lf}" inputmode="numeric"><em>ft</em><input name="li" type="number" min="0" max="11" value="${r.li}" inputmode="numeric"><em>in</em></div></label></div>
      <div class="pl-dims"><label class="field"><span>Door is on the</span><select name="door">${raw(opt(WALLS, r.door))}</select></label><label class="field"><span>Window is on the</span><select name="win">${raw(opt(WALLS, r.win))}</select></label></div>
      <button class="btn block" type="submit">${icon('grid')} Show my floor plan</button></form>
      <div class="pl-out hidden" data-plout><div class="pl-verdict" data-plverdict></div><div class="pl-svg" data-plsvg></div>
        <div class="pl-tools"><button type="button" class="btn ghost sm" data-plrot>↻ Rotate</button><button type="button" class="btn ghost sm" data-plreset>Best spot</button><label class="small inline"><input type="checkbox" data-plghost checked> Show typical furniture</label></div>
        <ul class="pl-notes" data-plnotes></ul>
        <p class="tiny muted">Drag the highlighted piece to try other spots. Gray pieces show a typical layout for this room type so you can judge walkways — they aren't part of your order. 1 square = 1 ft.</p></div></div></details>`;
}

// ---------- geometry ----------
const ROT_DIMS = (w, d, rot) => (rot % 180 === 0 ? [w, d] : [d, w]);
// put a piece with its back against a wall, centred at position t along that wall
function against(wall, t, w, d, W, D) {
  if (wall === 'top') return { x: t - w / 2, y: 0, w, d, rot: 0 };
  if (wall === 'bottom') return { x: t - w / 2, y: D - d, w, d, rot: 180 };
  if (wall === 'left') return { x: 0, y: t - w / 2, w: d, d: w, rot: 270 };
  return { x: W - d, y: t - w / 2, w: d, d: w, rot: 90 };
}
const wallLen = (wall, W, D) => (wall === 'top' || wall === 'bottom' ? W : D);
const overlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.d + pad && a.y + a.d + pad > b.y;
const inside = (a, W, D) => a.x >= -0.5 && a.y >= -0.5 && a.x + a.w <= W + 0.5 && a.y + a.d <= D + 0.5;
const ctr = a => ({ cx: a.x + a.w / 2, cy: a.y + a.d / 2 });
const DOOR_W = 34;
function doorRect(r) { // the door's swing zone (36" square) just inside the wall, 8" from the left/top corner
  const o = 8, s = DOOR_W;
  if (r.door === 'top') return { x: o, y: 0, w: s, d: s };
  if (r.door === 'bottom') return { x: o, y: r.D - s, w: s, d: s };
  if (r.door === 'left') return { x: 0, y: r.D - o - s, w: s, d: s };
  return { x: r.W - s, y: r.D - o - s, w: s, d: s };
}
function winSpan(r) { const L = wallLen(r.win, r.W, r.D); const w = Math.min(72, Math.round(L * 0.4)); return { a: (L - w) / 2, b: (L + w) / 2, w }; }
const fi = n => { n = Math.round(n); const f = Math.floor(n / 12), i = n % 12; return f ? `${f}′${i ? ` ${i}″` : ''}` : `${i}″`; };

// typical furniture for each room type (in inches). Anchor wall = the one opposite the door.
function ghosts(r, size = {}) {
  const { W, D } = r, A = OPP[r.door], g = [];
  const add = (role, label, o, extra = {}) => { const b = { role, label, ...o, ...extra }; if (inside(b, W, D) && !g.some(x => x.kind !== 'rug' && b.kind !== 'rug' && overlap(x, b))) g.push(b); return b; };
  const mid = wallLen(A, W, D) / 2;
  const front = (o, gap, w, d) => { // a w×d piece centred in front of o (which has its back to wall A)
    const c = ctr(o);
    if (A === 'top') return { x: c.cx - w / 2, y: o.y + o.d + gap, w, d };
    if (A === 'bottom') return { x: c.cx - w / 2, y: o.y - gap - d, w, d };
    if (A === 'left') return { x: o.x + o.w + gap, y: c.cy - w / 2, w: d, d: w };
    return { x: o.x - gap - d, y: c.cy - w / 2, w: d, d: w };
  };
  const side = (o, gap, w, d, which) => { // beside o along the anchor wall
    const horiz = A === 'top' || A === 'bottom';
    if (horiz) { const y = A === 'top' ? o.y : o.y + o.d - d; return which < 0 ? { x: o.x - gap - w, y, w, d } : { x: o.x + o.w + gap, y, w, d }; }
    const x = A === 'left' ? o.x : o.x + o.w - d; return which < 0 ? { x, y: o.y - gap - w, w: d, d: w } : { x, y: o.y + o.d + gap, w: d, d: w };
  };
  if (r.type === 'living') {
    const sofa = add('sofa', 'Sofa', against(A, mid, ...(size.sofa || [84, 36]), W, D));
    const ct = add('coffee-table', 'Coffee table', front(sofa, 16, 48, 24));
    add('side-table', 'Side table', side(sofa, 2, 20, 20, 1));
    add('accent-chair', 'Chair', front(ct, 30, 32, 32));
    add('rug', '8×10 rug', front(sofa, -12, 120, 96), { kind: 'rug' });
  } else if (r.type === 'bedroom' || r.type === 'kids') {
    const kids = r.type === 'kids';
    const bed = add('bed', kids ? 'Twin bed' : 'Queen bed', against(A, mid, ...(size.bed || (kids ? [42, 80] : [64, 88])), W, D));
    add('nightstand', 'Nightstand', side(bed, 2, 24, 18, -1));
    if (!kids) add('nightstand', 'Nightstand', side(bed, 2, 24, 18, 1));
    const sideWall = A === 'top' || A === 'bottom' ? 'left' : 'top';
    add('case', 'Dresser', against(sideWall, wallLen(sideWall, W, D) / 2, kids ? 40 : 60, 20, W, D));
    add('rug', kids ? 'Play rug' : '8×10 rug', front(bed, -(kids ? 50 : 60), kids ? 60 : 96, kids ? 84 : 120), { kind: 'rug' });
  } else if (r.type === 'dining') {
    const long = W >= D;
    const tw = long ? 72 : 40, td = long ? 40 : 72;
    const t = add('dining-table', 'Dining table', { x: W / 2 - tw / 2, y: D / 2 - td / 2, w: tw, d: td });
    chairsAround(t).forEach(c => add('dining-chair', 'Chair', c));
    add('rug', 'Rug', { x: W / 2 - (long ? 66 : 48), y: D / 2 - (long ? 48 : 66), w: long ? 132 : 96, d: long ? 96 : 132 }, { kind: 'rug' });
  } else if (r.type === 'office') {
    const desk = add('desk', 'Desk', against(A, mid, 60, 30, W, D));
    add('accent-chair', 'Desk chair', front(desk, 4, 24, 24));
    const sideWall = A === 'top' || A === 'bottom' ? 'right' : 'bottom';
    add('case', 'Bookshelf', against(sideWall, wallLen(sideWall, W, D) / 2, 36, 15, W, D));
  } else if (r.type === 'entry') {
    const sideWall = A === 'top' || A === 'bottom' ? 'left' : 'top';
    add('case', 'Console', against(sideWall, wallLen(sideWall, W, D) / 2, 48, 16, W, D));
    add('rug', 'Runner', { x: W / 2 - 15, y: D / 2 - 48, w: 30, d: 96 }, { kind: 'rug' });
  }
  return g;
}
function chairsAround(t) {
  const cw = 19, cd = 21, out = [];
  const longX = t.w >= t.d;
  if (longX) { const n = t.w >= 70 ? 2 : 1; for (let k = 0; k < n; k++) { const x = t.x + t.w * (k + 1) / (n + 1) - cw / 2; out.push({ x, y: t.y - cd + 4, w: cw, d: cd }, { x, y: t.y + t.d - 4, w: cw, d: cd }); } out.push({ x: t.x - cd + 4, y: t.y + t.d / 2 - cw / 2, w: cd, d: cw }, { x: t.x + t.w - 4, y: t.y + t.d / 2 - cw / 2, w: cd, d: cw }); }
  else { const n = t.d >= 70 ? 2 : 1; for (let k = 0; k < n; k++) { const y = t.y + t.d * (k + 1) / (n + 1) - cw / 2; out.push({ x: t.x - cd + 4, y, w: cd, d: cw }, { x: t.x + t.w - 4, y, w: cd, d: cw }); } out.push({ x: t.x + t.w / 2 - cw / 2, y: t.y - cd + 4, w: cw, d: cd }, { x: t.x + t.w / 2 - cw / 2, y: t.y + t.d - 4, w: cw, d: cd }); }
  return out;
}

// ---------- the fit check ----------
// free space from each open side of p to the nearest wall or piece of furniture (rugs don't block walking)
function clearances(p, solids, W, D) {
  const out = {};
  const span = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1) > 1;
  const blockers = solids.filter(s => s !== p);
  let v = p.y; for (const s of blockers) if (s.y + s.d <= p.y + 0.5 && span(p.x, p.x + p.w, s.x, s.x + s.w)) v = Math.min(v, p.y - (s.y + s.d)); out.top = v;
  v = D - (p.y + p.d); for (const s of blockers) if (s.y >= p.y + p.d - 0.5 && span(p.x, p.x + p.w, s.x, s.x + s.w)) v = Math.min(v, s.y - (p.y + p.d)); out.bottom = v;
  v = p.x; for (const s of blockers) if (s.x + s.w <= p.x + 0.5 && span(p.y, p.y + p.d, s.y, s.y + s.d)) v = Math.min(v, p.x - (s.x + s.w)); out.left = v;
  v = W - (p.x + p.w); for (const s of blockers) if (s.x >= p.x + p.w - 0.5 && span(p.y, p.y + p.d, s.y, s.y + s.d)) v = Math.min(v, s.x - (p.x + p.w)); out.right = v;
  return out;
}
const FRONT = { 0: 'bottom', 90: 'left', 180: 'top', 270: 'right' };
// a piece's own companions don't block its walkway (a sofa's coffee table, a bed's nightstands, a table's chairs)
const IGNORE = { sofa: ['coffee-table', 'side-table'], bed: ['nightstand'], 'dining-table': ['dining-chair'], 'coffee-table': ['sofa'], nightstand: ['bed'], 'side-table': ['sofa', 'bed'], 'dining-chair': ['dining-table', 'dining-chair'], bench: ['bed'] };
const solidsFor = (st, p, g) => [...g.filter(x => x.kind !== 'rug' && !(IGNORE[st.role] || []).includes(x.role)), p];
const BACK = { 0: 'top', 90: 'right', 180: 'bottom', 270: 'left' };
const SIDES = { 0: ['left', 'right'], 180: ['left', 'right'], 90: ['top', 'bottom'], 270: ['top', 'bottom'] };
function evaluate(st) {
  const { r, p, role, item } = st;
  const notes = []; let level = 0; // 0 great, 1 tight, 2 won't fit
  const bump = (l, msg) => { level = Math.max(level, l); notes.push([l, msg]); };
  const wallItem = ['art', 'sconce', 'drapery'].includes(role);
  const g = st.showGhosts ? st.ghosts : [];
  if (!inside(p, r.W, r.D)) { bump(2, `Too large for this room: the ${item.name} needs ${fi(p.w)} × ${fi(p.d)} and the room is ${fi(r.W)} × ${fi(r.D)}.`); return { level, notes }; }
  if (role === 'rug') {
    const b = Math.min(p.x, p.y, r.W - p.x - p.w, r.D - p.y - p.d);
    if (b < 6) bump(1, `Only ${fi(b)} of floor shows around the rug — designers leave 12–18″ so the room doesn't feel wall-to-wall.`);
    else if (b < 12) bump(1, `${fi(b)} of floor around the rug — a little snug; 12–18″ is ideal.`);
    else notes.push([0, `${fi(b)} of floor shows around the rug — a well-proportioned border.`]);
    const seat = g.find(x => ['sofa', 'bed', 'dining-table'].includes(x.role));
    if (seat && seat.role === 'dining-table') { const t = seat; const m = Math.min(t.x - p.x, t.y - p.y, p.x + p.w - t.x - t.w, p.y + p.d - t.y - t.d); notes.push([m >= 24 ? 0 : 1, m >= 24 ? `Extends ${fi(m)} past the table, so chairs stay on the rug when pulled out.` : `Only ${fi(Math.max(0, m))} past the table edge — chairs will catch the rug edge (24″+ is ideal).`]); if (m < 24) level = Math.max(level, 1); }
    return { level, notes };
  }
  if (wallItem) {
    const wallW = wallLen(st.wall, r.W, r.D);
    if (role === 'drapery') { const ws = winSpan(r); const cover = p.w; bump(cover >= ws.w + 8 ? 0 : 1, cover >= ws.w + 8 ? `The pair spans ${fi(cover)} — enough to frame your ${fi(ws.w)} window with the panels stacked off the glass.` : `The pair spans ${fi(cover)}; for a ${fi(ws.w)} window, add a third panel so they can stack off the glass.`); }
    else {
      const under = g.find(x => ['sofa', 'bed', 'case', 'desk'].includes(x.role) && BACK[x.rot] === st.wall);
      if (under && role === 'art') { const ratio = p.w / Math.max(1, (under.rot % 180 ? under.d : under.w)); notes.push([ratio >= 0.5 && ratio <= 0.85 ? 0 : 1, ratio >= 0.5 && ratio <= 0.85 ? `${Math.round(ratio * 100)}% of the ${under.label.toLowerCase()}'s width — right in the ⅔ sweet spot designers aim for.` : ratio < 0.5 ? `Only ${Math.round(ratio * 100)}% of the ${under.label.toLowerCase()}'s width — hang it as part of a pair or gallery for balance.` : `Wider than ¾ of the ${under.label.toLowerCase()} — it will dominate; center it with 8–10″ above the furniture.`]); }
      if (p.w > wallW - 12) bump(2, `${fi(p.w)} wide won't fit on a ${fi(wallW)} wall.`); else notes.push([0, `Hangs on the ${st.wall} wall (${fi(wallW)} long) with room to spare.`]);
    }
    return { level, notes };
  }
  const solids = solidsFor(st, p, g);
  const dr = doorRect(r);
  if (overlap(p, dr)) bump(2, `It sits in the door's swing — the door couldn't open fully. Drag it away from the door.`);
  const hit = g.find(x => x.kind !== 'rug' && !(IGNORE[role] || []).includes(x.role) && overlap(p, x, -1));
  if (hit) bump(1, `Overlaps the ${hit.label.toLowerCase()} in the typical layout — you'd rearrange or skip that piece.`);
  const tall = (st.dm.h || 0) > 40 && (role === 'case' || role === 'floor-mirror');
  if (tall && BACK[p.rot] === r.win) { const ws = winSpan(r); const horiz = r.win === 'top' || r.win === 'bottom'; const a = horiz ? p.x : p.y, b = a + (horiz ? p.w : p.d); if (a < ws.b && b > ws.a) bump(1, `At ${st.dm.h}″ tall it would block part of the window — slide it along the wall.`); }
  const c = clearances(p, solids, r.W, r.D);
  const fr = c[FRONT[p.rot]];
  const sides = SIDES[p.rot].map(s => c[s]);
  const check = (val, min, ideal, what) => {
    if (val < min) bump(1, `${what}: only ${fi(Math.max(0, val))} — less than the ${fi(min)} minimum.`);
    else if (val < ideal) { bump(1, `${what}: ${fi(val)} — workable, ${fi(ideal)} is ideal.`); }
    else notes.push([0, `${what}: ${fi(val)} — comfortable (${fi(ideal)}+ recommended).`]);
  };
  if (role === 'bed') { sides.forEach((v, k) => check(v, 24, 30, `Walkway on the ${k ? 'right' : 'left'} of the bed`)); check(fr, 24, 36, 'Space at the foot of the bed'); }
  else if (role === 'dining-table') { const all = ['top', 'bottom', 'left', 'right'].map(s => c[s]); check(Math.min(...all), 32, 42, 'Room to pull out chairs (tightest side)'); }
  else if (role === 'coffee-table') { const sofa = g.find(x => x.role === 'sofa'); if (sofa) { const gap = Math.max(0, Math.min(Math.abs(p.y - (sofa.y + sofa.d)), Math.abs(sofa.y - (p.y + p.d)), Math.abs(p.x - (sofa.x + sofa.w)), Math.abs(sofa.x - (p.x + p.w)))); notes.push([gap >= 14 && gap <= 20 ? 0 : 1, gap >= 14 && gap <= 20 ? `${fi(gap)} from the sofa — within easy reach (14–18″ is the rule of thumb).` : `${fi(gap)} from the sofa — 14–18″ keeps drinks within reach and legs free.`]); if (gap < 12 || gap > 24) level = Math.max(level, 1); } check(Math.max(...['top', 'bottom', 'left', 'right'].map(s => c[s])), 24, 30, 'Walk-around space'); }
  else if (['sofa', 'case', 'bench', 'floor-mirror', 'nightstand', 'side-table'].includes(role)) check(fr, role === 'sofa' || role === 'case' ? 30 : 18, role === 'sofa' || role === 'case' ? 36 : 24, 'Walkway in front');
  else if (role === 'accent-chair' || role === 'dining-chair') check(Math.max(fr, ...sides), 18, 24, 'Space to sit down and stand up');
  else if (role === 'floor-lamp' || role === 'table-lamp') notes.push([0, 'Takes almost no floor space — tuck it beside seating or a bed.']);
  if (r.W * r.D > 0) { const used = [...g.filter(x => x.kind !== 'rug'), p].reduce((s, x) => s + x.w * x.d, 0) / (r.W * r.D); notes.push([used > 0.5 ? 1 : 0, `Furniture covers ${Math.round(used * 100)}% of the floor${used > 0.5 ? ' — over half, so the room may feel crowded.' : ' — a balanced, open room.'}`]); if (used > 0.5) level = Math.max(level, 1); }
  return { level, notes };
}

// ---------- where it goes best ----------
function suggest(st) {
  const { r, role, dm } = st;
  const { W, D } = r;
  const [w, d] = [dm.w, dm.d];
  const A = OPP[r.door];
  st.ghosts = ghosts(r, role === 'sofa' ? { sofa: [w, d] } : role === 'bed' ? { bed: [w, d] } : {});
  const same = { sofa: ['sofa'], bed: ['bed'], 'coffee-table': ['coffee-table'], 'dining-table': ['dining-table'], rug: ['rug'], 'side-table': ['side-table'], 'accent-chair': ['accent-chair'] }[role];
  const replaced = same ? st.ghosts.find(x => same.includes(x.role)) : null;
  if (same) st.ghosts = st.ghosts.filter(x => x !== replaced);
  if (role === 'nightstand') { const n = st.ghosts.find(x => x.role === 'nightstand'); if (n) { st.ghosts = st.ghosts.filter(x => x !== n); return fitTo(n, w, d); } }
  if (role === 'dining-chair') { const n = st.ghosts.find(x => x.role === 'dining-chair'); if (n) { st.ghosts = st.ghosts.filter(x => x !== n); return { x: n.x + n.w / 2 - (n.w > n.d ? d : w) / 2, y: n.y + n.d / 2 - (n.w > n.d ? w : d) / 2, w: n.w > n.d ? d : w, d: n.w > n.d ? w : d, rot: 0 }; } }
  if (['art', 'sconce', 'drapery'].includes(role)) {
    const wall = role === 'drapery' ? r.win : A;
    st.wall = wall;
    const L = wallLen(wall, W, D); const t = L / 2;
    return { ...against(wall, t, w, 4, W, D), wallItem: true };
  }
  if (role === 'rug') {
    const zone = st.ghosts.find(x => ['sofa', 'bed', 'dining-table'].includes(x.role));
    let c = { cx: W / 2, cy: D / 2 };
    if (replaced) c = ctr(replaced); else if (zone) c = ctr(zone);
    const horiz = replaced ? replaced.w >= replaced.d : W >= D;
    const [rw, rd] = horiz ? [Math.max(w, d), Math.min(w, d)] : [Math.min(w, d), Math.max(w, d)];
    let p = { x: c.cx - rw / 2, y: c.cy - rd / 2, w: rw, d: rd, rot: horiz ? 0 : 90 };
    p.x = Math.max(0, Math.min(W - p.w, p.x)); p.y = Math.max(0, Math.min(D - p.d, p.y));
    return p;
  }
  if (role === 'dining-table') {
    const long = W >= D; const [tw, td] = long ? [Math.max(w, d), Math.min(w, d)] : [Math.min(w, d), Math.max(w, d)];
    const p = { x: W / 2 - tw / 2, y: D / 2 - td / 2, w: tw, d: td, rot: long ? 0 : 90 };
    if (r.type === 'dining') { st.ghosts = st.ghosts.filter(x => x.role !== 'dining-chair' && x.kind !== 'rug'); chairsAround(p).forEach(c => st.ghosts.push({ role: 'dining-chair', label: 'Chair', ...c })); }
    return p;
  }
  if (replaced && (role === 'sofa' || role === 'bed')) return { x: replaced.x, y: replaced.y, w: replaced.w, d: replaced.d, rot: replaced.rot };
  if (replaced) return fitTo(replaced, w, d);
  if (role === 'coffee-table') { const sofa = st.ghosts.find(x => x.role === 'sofa'); if (sofa) { const p = frontOf(sofa, A, 16, w, d); if (inside(p, W, D)) return p; } return { x: W / 2 - w / 2, y: D / 2 - d / 2, w, d, rot: 0 }; }
  if (role === 'side-table' || role === 'floor-lamp' || role === 'table-lamp') {
    const host = st.ghosts.find(x => x.role === 'sofa' || x.role === 'bed');
    if (role === 'table-lamp') { const s = st.ghosts.find(x => x.role === 'nightstand' || x.role === 'side-table'); if (s) return { x: s.x + s.w / 2 - w / 2, y: s.y + s.d / 2 - d / 2, w, d, rot: 0, onTop: s.label }; }
    if (host) for (const k of [1, -1]) { const p = besideOf(host, A, role === 'side-table' ? 2 : 6, w, d, k); if (inside(p, W, D) && !st.ghosts.some(x => x.kind !== 'rug' && overlap(p, x))) return p; }
  }
  if (role === 'accent-chair') { // a corner of the anchor wall, facing into the room
    const opts = [];
    for (const wall of [A, 'left', 'right', 'top', 'bottom']) for (const tt of [0.18, 0.82]) opts.push(against(wall, wallLen(wall, W, D) * tt, w, d, W, D));
    return best(st, opts) || opts[0];
  }
  // pieces that stand against a wall: try every wall and a few spots along it, keep the best-scoring
  const opts = [];
  const order = [A, ...['top', 'right', 'bottom', 'left'].filter(x => x !== A)];
  for (const wall of order) { const L = wallLen(wall, W, D); for (const tt of [0.5, 0.3, 0.7, 0.15, 0.85]) opts.push(against(wall, L * tt, w, d, W, D)); }
  if (role === 'bench') { const bed = st.ghosts.find(x => x.role === 'bed'); if (bed) opts.unshift(frontOf(bed, A, 4, w, d)); }
  return best(st, opts) || opts[0];
}
function fitTo(o, w, d) { const horiz = o.rot === undefined || o.rot % 180 === 0; const [ew, ed] = horiz ? [w, d] : [d, w]; const c = ctr(o); return { x: c.cx - ew / 2, y: c.cy - ed / 2, w: ew, d: ed, rot: o.rot || 0 }; }
function frontOf(o, A, gap, w, d) {
  const c = ctr(o);
  if (A === 'top') return { x: c.cx - w / 2, y: o.y + o.d + gap, w, d, rot: 0 };
  if (A === 'bottom') return { x: c.cx - w / 2, y: o.y - gap - d, w, d, rot: 180 };
  if (A === 'left') return { x: o.x + o.w + gap, y: c.cy - w / 2, w: d, d: w, rot: 270 };
  return { x: o.x - gap - d, y: c.cy - w / 2, w: d, d: w, rot: 90 };
}
function besideOf(o, A, gap, w, d, k) {
  const horiz = A === 'top' || A === 'bottom', rot = { top: 0, bottom: 180, left: 270, right: 90 }[A];
  if (horiz) { const y = A === 'top' ? o.y : o.y + o.d - d; return k < 0 ? { x: o.x - gap - w, y, w, d, rot } : { x: o.x + o.w + gap, y, w, d, rot }; }
  const x = A === 'left' ? o.x : o.x + o.w - d; return k < 0 ? { x, y: o.y - gap - w, w: d, d: w, rot } : { x, y: o.y + o.d + gap, w: d, d: w, rot };
}
function best(st, opts) {
  let top = null, score = -1e9;
  for (const p of opts) {
    if (!inside(p, st.r.W, st.r.D)) continue;
    const e = evaluate({ ...st, p });
    const c = clearances(p, solidsFor(st, p, st.ghosts), st.r.W, st.r.D);
    const s = -e.level * 1000 + Math.min(60, c[FRONT[p.rot]]) - opts.indexOf(p) * 0.5;
    if (s > score) { score = s; top = p; }
  }
  return top;
}

// ---------- drawing ----------
function draw(st) {
  const { r, p, role, item } = st;
  const { W, D } = r;
  const m = 34, VW = W + m * 2, VH = D + m * 2;
  const fs = Math.max(7, Math.min(W, D) / 22);
  const e = evaluate(st);
  const color = ['var(--sage)', 'var(--amber)', 'var(--rust)'][e.level];
  const parts = [`<rect x="0" y="0" width="${W}" height="${D}" class="pl-floor"/>`];
  // 1-ft grid
  for (let x = 12; x < W; x += 12) parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${D}" class="pl-grid"/>`);
  for (let y = 12; y < D; y += 12) parts.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" class="pl-grid"/>`);
  // rugs first, then ghosts
  const g = st.showGhosts ? st.ghosts : [];
  for (const o of g.filter(x => x.kind === 'rug')) parts.push(`<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.d}" rx="3" class="pl-ghost-rug"/>`);
  for (const o of g.filter(x => x.kind !== 'rug')) parts.push(`<g class="pl-ghost"><rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.d}" rx="2"/>${o.w > fs * 4 && o.d > fs * 1.6 ? `<text x="${o.x + o.w / 2}" y="${o.y + o.d / 2 + fs * 0.35}" font-size="${fs * 0.85}">${esc(o.label)}</text>` : ''}</g>`);
  // walls, window, door
  const t = 5;
  parts.push(`<rect x="${-t / 2}" y="${-t / 2}" width="${W + t}" height="${D + t}" class="pl-wall" fill="none" stroke-width="${t}"/>`);
  const ws = winSpan(r);
  const seg = (wall, a, b) => wall === 'top' ? [a, 0, b, 0] : wall === 'bottom' ? [a, D, b, D] : wall === 'left' ? [0, a, 0, b] : [W, a, W, b];
  const [w1, w2, w3, w4] = seg(r.win, ws.a, ws.b);
  parts.push(`<line x1="${w1}" y1="${w2}" x2="${w3}" y2="${w4}" class="pl-win" stroke-width="${t + 2}"/><line x1="${w1}" y1="${w2}" x2="${w3}" y2="${w4}" class="pl-win2"/>`);
  const dr = doorRect(r);
  const dd = { top: [dr.x, 0, dr.x + DOOR_W, 0, dr.x, DOOR_W], bottom: [dr.x, D, dr.x + DOOR_W, D, dr.x, D - DOOR_W], left: [0, dr.y + DOOR_W, 0, dr.y, DOOR_W, dr.y + DOOR_W], right: [W, dr.y + DOOR_W, W, dr.y, W - DOOR_W, dr.y + DOOR_W] }[r.door];
  parts.push(`<line x1="${dd[0]}" y1="${dd[1]}" x2="${dd[2]}" y2="${dd[3]}" class="pl-doorgap" stroke-width="${t + 2}"/><path d="M${dd[0]} ${dd[1]} L${dd[4]} ${dd[5]} A${DOOR_W} ${DOOR_W} 0 0 ${r.door === 'top' || r.door === 'right' ? 0 : 1} ${dd[2]} ${dd[3]}" class="pl-swing"/>`);
  const lab = (x, y, s, anchor = 'middle', rot = 0) => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${anchor}" class="pl-lab" ${rot ? `transform="rotate(${rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
  const wl = { top: [W / 2, -fs * 1.2], bottom: [W / 2, D + fs * 2], left: [-fs * 1.2, D / 2], right: [W + fs * 1.2, D / 2] };
  parts.push(lab(...wl[r.win], 'Window', 'middle', r.win === 'left' ? -90 : r.win === 'right' ? 90 : 0));
  const dl = { top: [dr.x + DOOR_W / 2, -fs * 1.2], bottom: [dr.x + DOOR_W / 2, D + fs * 2], left: [-fs * 1.2, dr.y + DOOR_W / 2], right: [W + fs * 1.2, dr.y + DOOR_W / 2] }[r.door];
  parts.push(lab(...dl, 'Door', 'middle', r.door === 'left' ? -90 : r.door === 'right' ? 90 : 0));
  // overall size
  parts.push(`<text x="${W / 2}" y="${D + m - 6}" font-size="${fs}" text-anchor="middle" class="pl-dim">${fi(W)}</text><text x="${W + m - 8}" y="${D / 2}" font-size="${fs}" text-anchor="middle" class="pl-dim" transform="rotate(90 ${W + m - 8} ${D / 2})">${fi(D)}</text>`);
  // clearance lines from the product's open sides
  if (!p.wallItem && role !== 'rug' && !p.onTop) {
    const c = clearances(p, solidsFor(st, p, g), W, D);
    const pc = ctr(p);
    const lines = { top: [pc.cx, p.y, pc.cx, p.y - c.top], bottom: [pc.cx, p.y + p.d, pc.cx, p.y + p.d + c.bottom], left: [p.x, pc.cy, p.x - c.left, pc.cy], right: [p.x + p.w, pc.cy, p.x + p.w + c.right, pc.cy] };
    for (const [side, L] of Object.entries(lines)) {
      const v = c[side]; if (v < 3 || side === BACK[p.rot] && role !== 'dining-table' && role !== 'coffee-table') continue;
      const tx = (L[0] + L[2]) / 2, ty = (L[1] + L[3]) / 2;
      parts.push(`<line x1="${L[0]}" y1="${L[1]}" x2="${L[2]}" y2="${L[3]}" class="pl-clr"/><text x="${tx + (side === 'left' || side === 'right' ? 0 : fs * 0.4)}" y="${ty + (side === 'left' || side === 'right' ? -fs * 0.4 : fs * 0.35)}" font-size="${fs * 0.85}" text-anchor="${side === 'left' || side === 'right' ? 'middle' : 'start'}" class="pl-clrt">${fi(v)}</text>`);
    }
  }
  // the product
  const name = item.name.length > 28 ? item.name.slice(0, 26) + '…' : item.name;
  const shape = st.dm.round && !p.wallItem ? `<ellipse cx="${p.x + p.w / 2}" cy="${p.y + p.d / 2}" rx="${p.w / 2}" ry="${p.d / 2}"/>` : `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.d}" rx="${p.wallItem ? 1 : 3}"/>`;
  const front = !p.wallItem && role !== 'rug' && !st.dm.round ? (() => { const f = FRONT[p.rot]; const a = { bottom: [p.x + 3, p.y + p.d - 2, p.x + p.w - 3, p.y + p.d - 2], top: [p.x + 3, p.y + 2, p.x + p.w - 3, p.y + 2], left: [p.x + 2, p.y + 3, p.x + 2, p.y + p.d - 3], right: [p.x + p.w - 2, p.y + 3, p.x + p.w - 2, p.y + p.d - 3] }[f]; return `<line x1="${a[0]}" y1="${a[1]}" x2="${a[2]}" y2="${a[3]}" class="pl-front"/>`; })() : '';
  const big = p.w > fs * 6 && p.d > fs * 2.4;
  const tlx = p.x + p.w / 2, tly = p.wallItem ? (p.y < D / 2 ? p.y + p.d + fs * 1.3 : p.y - fs * 0.6) : p.y + p.d / 2;
  parts.push(`<g class="pl-prod ${role === 'rug' ? 'is-rug' : ''}" data-drag style="--pc:${color}">${shape}${front}${big || p.wallItem ? `<text x="${tlx}" y="${tly - (p.wallItem ? 0 : fs * 0.15)}" font-size="${fs * 0.95}" text-anchor="middle" class="pl-pn">${esc(name)}</text>${p.wallItem ? '' : `<text x="${tlx}" y="${tly + fs * 0.95}" font-size="${fs * 0.8}" text-anchor="middle" class="pl-pd">${fi(p.rot % 180 ? p.d : p.w)} × ${fi(p.rot % 180 ? p.w : p.d)}</text>`}` : ''}</g>`);
  const svg = `<svg viewBox="${-m} ${-m} ${VW} ${VH}" class="pl-plan" role="img" aria-label="Floor plan of a ${fi(W)} by ${fi(D)} ${esc((ROOMS.find(x => x[0] === r.type) || [])[1] || 'room')} with the ${esc(item.name)}">${parts.join('')}</svg>`;
  const verdict = [['Great fit', 'Fits comfortably with recommended clearances.'], ['Fits — a little tight', 'It fits, but some clearances are below what designers recommend.'], ["Won't fit as placed", 'Try a bigger room, another wall, or a smaller piece.']][e.level];
  return { svg, verdict, level: e.level, notes: e.notes, color };
}

// ---------- wiring ----------
export function wirePlanner(root) {
  const box = root.querySelector('[data-planner]');
  if (!box) return;
  const item = JSON.parse(box.dataset.item);
  const dm = parseDims(item.dimensions), role = roleOf(item, dm);
  const form = box.querySelector('[data-plform]'), out = box.querySelector('[data-plout]');
  const st = { item, dm, role, showGhosts: true };
  const paint = () => {
    const d = draw(st);
    box.querySelector('[data-plsvg]').innerHTML = d.svg;
    box.querySelector('[data-plverdict]').innerHTML = `<span class="pl-dot" style="background:${d.color}"></span><div><b>${esc(d.verdict[0])}</b><span>${esc(d.verdict[1])}</span></div>`;
    box.querySelector('[data-plverdict]').className = `pl-verdict lv${d.level}`;
    box.querySelector('[data-plnotes]').innerHTML = d.notes.map(([l, n]) => `<li class="lv${l}">${esc(n)}</li>`).join('') + (st.p.onTop ? `<li class="lv0">${esc(`Shown on the ${st.p.onTop.toLowerCase()}.`)}</li>` : '');
    box.querySelector('[data-plrot]').disabled = role === 'art' || role === 'sconce' || role === 'drapery' || st.dm.round && role !== 'rug';
  };
  const build = () => {
    const f = Object.fromEntries(new FormData(form));
    const W = Math.max(4, Math.min(60, Number(f.wf) || 0)) * 12 + Math.max(0, Math.min(11, Number(f.wi) || 0));
    const D = Math.max(4, Math.min(60, Number(f.lf) || 0)) * 12 + Math.max(0, Math.min(11, Number(f.li) || 0));
    const door = f.door, win = f.win === f.door ? OPP[f.door] : f.win;
    st.r = { type: f.type, W, D, door, win };
    saveRoom(f.type, { wf: Number(f.wf), wi: Number(f.wi) || 0, lf: Number(f.lf), li: Number(f.li) || 0, door, win });
    st.p = suggest(st);
    out.classList.remove('hidden');
    paint();
  };
  form.addEventListener('submit', e => { e.preventDefault(); build(); });
  form.elements.type.addEventListener('change', () => { const ty = form.elements.type.value, def = ROOMS.find(x => x[0] === ty), sv = savedRoom(ty) || { wf: def[2], wi: 0, lf: def[3], li: 0 }; for (const k of ['wf', 'wi', 'lf', 'li']) form.elements[k].value = sv[k]; if (sv.door) { form.elements.door.value = sv.door; form.elements.win.value = sv.win; } if (!out.classList.contains('hidden')) build(); });
  box.querySelector('[data-plreset]').addEventListener('click', () => { st.p = suggest(st); paint(); });
  box.querySelector('[data-plghost]').addEventListener('change', e => { st.showGhosts = e.target.checked; paint(); });
  box.querySelector('[data-plrot]').addEventListener('click', () => {
    const p = st.p, c = ctr(p);
    const rot = (p.rot + 90) % 360;
    const np = { ...p, w: p.d, d: p.w, rot };
    np.x = Math.max(0, Math.min(st.r.W - np.w, c.cx - np.w / 2)); np.y = Math.max(0, Math.min(st.r.D - np.d, c.cy - np.d / 2));
    st.p = np; paint();
  });
  // dragging: listeners live on the container (which survives redraws), so the pointer isn't lost mid-drag
  const holder = box.querySelector('[data-plsvg]');
  let drag = null;
  const pt = e => { const svg = holder.querySelector('svg'); const P = svg.createSVGPoint(); P.x = e.clientX; P.y = e.clientY; return P.matrixTransform(svg.getScreenCTM().inverse()); };
  holder.addEventListener('pointerdown', e => {
    if (!e.target.closest('[data-drag]')) return;
    e.preventDefault(); holder.setPointerCapture(e.pointerId);
    const q = pt(e); drag = { qx: q.x, qy: q.y, x: st.p.x, y: st.p.y };
    holder.classList.add('dragging');
  });
  holder.addEventListener('pointermove', e => {
    if (!drag) return;
    const q = pt(e), p = st.p;
    if (p.wallItem) { // slide along its wall
      const horiz = st.wall === 'top' || st.wall === 'bottom';
      if (horiz) p.x = Math.round(Math.max(0, Math.min(st.r.W - p.w, drag.x + q.x - drag.qx))); else p.y = Math.round(Math.max(0, Math.min(st.r.D - p.d, drag.y + q.y - drag.qy)));
    } else {
      p.x = Math.round(Math.max(0, Math.min(st.r.W - p.w, drag.x + q.x - drag.qx)));
      p.y = Math.round(Math.max(0, Math.min(st.r.D - p.d, drag.y + q.y - drag.qy)));
      p.onTop = null;
      // a piece pushed against a wall turns its back to that wall
      if (!st.dm.round && role !== 'rug') { const near = { top: p.y, bottom: st.r.D - p.y - p.d, left: p.x, right: st.r.W - p.x - p.w }; const wall = Object.entries(near).sort((a, b) => a[1] - b[1])[0]; if (wall[1] < 2) { const want = { top: 0, right: 90, bottom: 180, left: 270 }[wall[0]]; if ((want - p.rot + 360) % 180 === 0) p.rot = want; } }
    }
    paint();
  });
  const end = () => { drag = null; holder.classList.remove('dragging'); };
  holder.addEventListener('pointerup', end); holder.addEventListener('pointercancel', end);
  // open → draw straight away with the remembered room
  box.addEventListener('toggle', () => { if (box.open && out.classList.contains('hidden')) build(); });
}
