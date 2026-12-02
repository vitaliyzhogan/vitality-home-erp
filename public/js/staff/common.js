import { state, GET, POST, PUT, html, raw, money, money0, qty, pct, date, dt, badge, toast, errToast, drawer, modal, open, link, icon, $, $$, on, formData, itemCell, thumb, openScanner, refresh, isManager, printModal, today, esc, go, confirmBox } from '../core.js';
import { itemImage, logoMark } from '../art.js';

export const pageHead = (eyebrow, title, sub, actions) => html`<div class="page-head"><div><div class="caps eyebrow">${eyebrow}</div><h1>${title}</h1>${sub ? html`<div class="sub">${sub}</div>` : ''}</div>${actions ? html`<div class="actions">${actions}</div>` : ''}</div>`;
export const locOptions = (sel, { sellableOnly = true, all = false } = {}) => html`${all ? html`<option value="">All locations</option>` : ''}${state.meta.locations.filter(l => !sellableOnly || l.sellable).map(l => html`<option value="${l.id}" ${Number(sel) === l.id ? 'selected' : ''}>${l.name}</option>`)}`;
export const reasonOptions = (group, sel, blank = true) => html`${blank ? html`<option value="">Choose reason code…</option>` : ''}${state.meta.reasons[group].map(r => html`<option value="${r.code}" ${sel === r.code ? 'selected' : ''}>${r.code} — ${r.label}</option>`)}`;
export const locName = id => (state.meta.locations.find(l => l.id === Number(id)) || {}).name || '—';

export function barcodeSVG(value, opts = {}) {
  if (!window.JsBarcode) return `<span class="mono">${esc(value)}</span>`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  try { JsBarcode(svg, value, { format: /^\d{12}$/.test(value) ? 'UPC' : 'CODE128', width: 1.6, height: 48, fontSize: 13, margin: 4, background: 'transparent', ...opts }); }
  catch (_) { JsBarcode(svg, value, { format: 'CODE128', width: 1.4, height: 48, fontSize: 12, margin: 4 }); }
  svg.setAttribute('class', 'bc');
  return svg.outerHTML;
}
export function labelsHTML(items) {
  return html`<div class="labels">${items.map(it => html`<div class="bc-label"><div class="lb-top">${raw(logoMark().replace('class="mark"', 'width="16" height="16"'))} Vitality Home</div>
    <div class="lb-name">${it.name}</div>${raw(barcodeSVG(it.barcode, { height: 40, width: 1.5, fontSize: 11 }))}<div class="lb-meta"><span>${it.sku}</span><b>${money0(it.price)}</b></div></div>`)}</div>`;
}

export function rangeBar(params, { def = 'mtd' } = {}) {
  const t = today();
  const presets = { today: [t, t], '7d': [shift(t, -6), t], '30d': [shift(t, -29), t], mtd: [t.slice(0, 8) + '01', t], '90d': [shift(t, -89), t], '6m': [shift(t, -181), t] };
  const p = params.range || (params.from ? 'custom' : def);
  const [from, to] = p === 'custom' ? [params.from, params.to || t] : presets[p];
  const bar = html`<div class="inline" style="margin-bottom:20px"><div class="chips">${Object.entries({ today: 'Today', '7d': '7 days', '30d': '30 days', mtd: 'Month to date', '90d': '90 days', '6m': '6 months' }).map(([k, l]) => html`<button class="chip ${p === k ? 'active' : ''}" data-range="${k}">${l}</button>`)}</div>
    <form class="inline" data-custom style="margin-left:auto"><input type="date" name="from" value="${from}" class="input-sm" style="width:150px"><span class="muted">to</span><input type="date" name="to" value="${to}" class="input-sm" style="width:150px"><button class="btn ghost sm">Apply</button></form></div>`;
  return { from, to, bar };
}
export function wireRange(view, params, base) {
  on(view, '[data-range]', 'click', (e, t) => { const p = new URLSearchParams(params); p.set('range', t.dataset.range); p.delete('from'); p.delete('to'); go(`${base}?${p}`); });
  const f = $('[data-custom]', view);
  if (f) f.addEventListener('submit', e => { e.preventDefault(); const p = new URLSearchParams(params); p.set('range', 'custom'); p.set('from', f.from.value); p.set('to', f.to.value); go(`${base}?${p}`); });
}
function shift(s, n) { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }

// ---------- item picker (search + scan) ----------
let itemsCache = null;
export async function allItems(force) { if (!itemsCache || force) itemsCache = await GET('/api/items'); return itemsCache; }
export async function pickItem({ title = 'Add item', filter = () => true, onPick, hint } = {}) {
  const items = (await allItems(true)).filter(i => i.active && filter(i));
  const m = modal({
    title, size: 'wide', eyebrow: 'Search or scan',
    body: html`<div class="scan-box"><input placeholder="Type name, SKU or scan barcode…" data-q data-scan-target autofocus><button class="btn ghost" data-cam>${icon('camera')}</button></div>${hint ? html`<p class="muted small">${hint}</p>` : ''}
      <div class="table-wrap" style="max-height:52vh;overflow:auto"><table class="t compact"><tbody data-list></tbody></table></div>`,
  });
  const list = m.el.querySelector('[data-list]'), q = m.el.querySelector('[data-q]');
  const draw = () => {
    const s = q.value.toLowerCase();
    const f = items.filter(i => !s || (i.name + ' ' + i.sku + ' ' + i.barcode + ' ' + i.category).toLowerCase().includes(s)).slice(0, 60);
    list.innerHTML = String(html`${f.map(i => html`<tr class="click" data-id="${i.id}"><td>${itemCell(i)}</td><td class="muted small">${i.category}</td><td class="num">${qty(i.on_hand)} ${i.uom}</td><td class="num">${money(i.sellable ? i.price : i.avg_cost)}</td></tr>`)}`);
  };
  draw();
  q.addEventListener('input', draw);
  const pick = it => { m.close(); onPick && onPick(it); };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = q.value.trim(); const hit = items.find(i => i.barcode === v || i.sku.toLowerCase() === v.toLowerCase()); if (hit) pick(hit); else { const first = list.querySelector('[data-id]'); if (first) pick(items.find(i => i.id === Number(first.dataset.id))); } } });
  on(list, '[data-id]', 'click', (e, t) => pick(items.find(i => i.id === Number(t.dataset.id))));
  m.el.querySelector('[data-cam]').addEventListener('click', () => openScanner({ title, onCode: code => { const hit = items.find(i => i.barcode === code || i.sku === code); if (hit) pick(hit); else toast(`No item with barcode ${code}`, 'error'); } }));
}

// ---------- receipt ----------
// ---------- custom discount (POS & sales orders) ----------
export const DISCOUNT_REASONS = ['Price match', 'Floor model', 'Damaged / scuffed', 'Loyal customer', 'Bundle deal', 'Manager approval', 'Other'];
// Opens a dialog to set a whole-sale discount as a percentage or a dollar amount. Resolves with
// { mode: 'pct' | 'amt', value, reason } or null when there is no discount; never resolves if cancelled.
export function discountDialog({ subtotal, current, onApply }) {
  const c = current || { mode: 'pct', value: '', reason: '' };
  let mode = c.mode || 'pct';
  const m = modal({
    title: 'Custom discount', eyebrow: `Subtotal ${money(subtotal)}`,
    body: html`<form data-dc>
      <div class="seg" style="margin-bottom:14px"><button type="button" data-dm="pct" class="${mode === 'pct' ? 'on' : ''}">Percent (%)</button><button type="button" data-dm="amt" class="${mode === 'amt' ? 'on' : ''}">Amount ($)</button></div>
      <label class="field"><span data-dlab>${mode === 'pct' ? 'Discount %' : 'Discount amount ($)'}</span><input name="value" type="number" min="0" step="0.01" inputmode="decimal" value="${c.value}" required></label>
      <label class="field"><span>Reason (shown on the order)</span><select name="reason"><option value="">—</option>${DISCOUNT_REASONS.map(r => html`<option value="${r}" ${r === c.reason ? 'selected' : ''}>${r}</option>`)}</select></label>
      <p class="small" data-dprev style="margin:4px 0 0"></p><button hidden></button></form>`,
    foot: html`<button class="btn ghost" data-dclear>Remove discount</button><button class="btn ghost" data-close>Cancel</button><button class="btn" data-dapply>Apply</button>`,
  });
  const f = m.el.querySelector('[data-dc]'), prev = m.el.querySelector('[data-dprev]');
  const off = () => { const v = Number(f.value.value) || 0; return mode === 'pct' ? subtotal * v / 100 : v; };
  const upd = () => {
    const v = Number(f.value.value) || 0, o = off();
    const bad = v < 0 || (mode === 'pct' && v > 100) || (mode === 'amt' && v > subtotal);
    prev.innerHTML = String(bad ? html`<span style="color:var(--rust)">${mode === 'pct' ? 'Enter 0–100%' : `Can't be more than ${money(subtotal)}`}</span>`
      : html`<span class="muted">Discount</span> <b>−${money(o)}</b> · <span class="muted">New subtotal</span> <b>${money(subtotal - o)}</b>`);
    return !bad;
  };
  m.el.querySelectorAll('[data-dm]').forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.dm; m.el.querySelectorAll('[data-dm]').forEach(x => x.classList.toggle('on', x === b));
    m.el.querySelector('[data-dlab]').textContent = mode === 'pct' ? 'Discount %' : 'Discount amount ($)';
    f.value.max = mode === 'pct' ? 100 : subtotal; upd(); f.value.focus();
  }));
  f.value.max = mode === 'pct' ? 100 : subtotal;
  f.value.addEventListener('input', upd); upd();
  const apply = e => { if (e) e.preventDefault(); if (!upd()) return; const v = Math.round((Number(f.value.value) || 0) * 100) / 100; m.close(); onApply(v > 0 ? { mode, value: v, reason: f.reason.value } : null); };
  f.addEventListener('submit', apply);
  m.el.querySelector('[data-dapply]').addEventListener('click', apply);
  m.el.querySelector('[data-dclear]').addEventListener('click', () => { m.close(); onApply(null); });
  setTimeout(() => f.value.focus(), 40);
}

export { receiptHTML, printReceipt } from '../receipt.js';
import { printReceipt } from '../receipt.js';

// ---------- ITEM drawer ----------
open.item = async function (id) {
  const d = drawer({ title: 'Loading…', eyebrow: 'Item', wide: true });
  const load = async () => {
    const it = await GET(`/api/items/${id}`);
    const p = it.policy || {};
    const margin = it.price ? (it.price - it.avg_cost) / it.price : null;
    d.set({
      eyebrow: html`${it.category} · ${it.kind === 'kit' ? 'Built in-house (BOM)' : it.kind === 'component' ? 'Component' : 'Merchandise'}`, title: it.name,
      body: html`<div class="grid g-1-2" style="margin-bottom:22px"><div><div style="aspect-ratio:5/4;background:var(--stone);overflow:hidden">${raw(itemImage(it))}</div><div style="background:#fff;margin-top:10px;padding:6px;text-align:center">${raw(barcodeSVG(it.barcode))}</div></div>
        <div><dl class="spec" style="margin-top:0"><dt>SKU</dt><dd class="mono">${it.sku}</dd><dt>Barcode</dt><dd class="mono">${it.barcode}</dd><dt>Supplier</dt><dd>${it.supplier_name ? link('supplier', it.supplier_id, it.supplier_name) : it.kind === 'kit' ? 'Lindon workroom' : '—'}</dd>
          <dt>Price</dt><dd>${it.sellable ? money(it.price) : 'Not sold individually'}</dd><dt>Avg cost (WAC)</dt><dd>${money(it.avg_cost)} ${margin !== null && it.sellable ? html`<span class="muted small">· ${pct(margin)} margin</span>` : ''}</dd>
          <dt>Lead time</dt><dd>${it.lead_time_days} days</dd><dt>Reorder point</dt><dd>${it.reorder_point} <span class="muted small">(recommended ${p.rop_recommended})</span></dd>${it.dimensions ? html`<dt>Dimensions</dt><dd>${it.dimensions}</dd>` : ''}${it.finish ? html`<dt>Finish</dt><dd>${it.finish}</dd>` : ''}${it.fabric ? html`<dt>Fabric</dt><dd>${it.fabric}</dd>` : ''}${it.source_url ? html`<dt>Source</dt><dd><a href="${it.source_url}" target="_blank" style="color:var(--wine)">Vendor page ↗</a></dd>` : ''}</dl>
          <div class="inline"><button class="btn sm" data-edit>Edit</button><button class="btn ghost sm" data-label>${icon('print')} Label</button><button class="btn ghost sm" data-xfer>Transfer</button><button class="btn ghost sm" data-adj>Adjust</button>${it.supplier_id ? html`<button class="btn ghost sm" data-po>Order</button>` : ''}${it.bom.length ? html`<button class="btn ghost sm" data-wo>Build</button>` : ''}</div></div></div>
        <h4>Stock by location</h4><div class="table-wrap"><table class="t compact"><thead><tr><th>Location</th><th class="num">On hand</th><th class="num">Committed</th><th class="num">Available</th></tr></thead><tbody>
          ${it.inventory.map(r => html`<tr><td>${r.name}${r.sellable ? '' : html` <span class="badge b-red plain">not sellable</span>`}</td><td class="num">${qty(r.qty)}</td><td class="num">${qty(r.committed)}</td><td class="num strong">${qty(r.qty - r.committed)}</td></tr>`)}</tbody>
          <tfoot><tr><td>Total · inventory position (on hand + on order − committed)</td><td class="num">${qty(p.on_hand)}</td><td class="num">${qty(p.committed)}</td><td class="num">IP ${qty(p.inventory_position)}</td></tr></tfoot></table></div>
        <h4 style="margin-top:22px">Inventory policy (from ${p.history_weeks} weeks of usage history)</h4>
        <div class="formula"><div>Avg weekly usage <b>${p.avg_weekly}</b> · σ weekly <b>${p.sd_weekly}</b> → d = ${p.avg_daily}/day, σ<sub>d</sub> = ${p.sd_daily}</div>
          <div><span class="f">ROP = d·L + z·σ<sub>d</sub>·√L</span> = ${p.avg_daily}×${p.lead_time_days} + ${p.z}×${p.sd_daily}×√${p.lead_time_days} = <b>${p.rop_recommended}</b> <span class="sub">(safety stock ${p.safety_stock})</span></div>
          <div><span class="f">EOQ = √(2DS/H)</span> = √(2×${p.annual_demand}×${money0(p.ordering_cost)} / ${money(p.holding_cost_unit)}) = <b>${p.eoq}</b></div>
          <div>${p.reorder_now ? html`<span class="badge b-red">Reorder now</span> suggest <b>${p.suggested_qty}</b> (order by ${date(p.order_by)})` : html`<span class="badge b-green">OK</span> next order by ${date(p.order_by)}`}</div></div>
        ${it.bom.length ? html`<h4 style="margin-top:22px">Bill of materials (per 1 ${it.uom})</h4><table class="t compact"><thead><tr><th>Component</th><th class="num">Qty per</th><th class="num">Avg cost</th><th class="num">Extended</th></tr></thead><tbody>${it.bom.map(c => html`<tr><td>${link('item', c.component_id, c.name)} <span class="muted small">${c.sku}</span></td><td class="num">${qty(c.qty_per)} ${c.uom}</td><td class="num">${money(c.avg_cost)}</td><td class="num">${money(c.qty_per * c.avg_cost)}</td></tr>`)}</tbody>
          <tfoot><tr><td colspan="3">Rolled-up standard cost</td><td class="num">${money(it.bom.reduce((s, c) => s + c.qty_per * c.avg_cost, 0))}</td></tr></tfoot></table>` : ''}
        ${it.where_used.length ? html`<h4 style="margin-top:22px">Used in</h4><p>${it.where_used.map(w => html`${link('item', w.id, w.name)} (${qty(w.qty_per)} per) &nbsp; `)}</p>` : ''}
        ${it.open_pos.length ? html`<h4 style="margin-top:22px">Open purchase orders</h4><table class="t compact"><tbody>${it.open_pos.map(p2 => html`<tr><td>${link('po', p2.id, p2.number)}</td><td>${badge(p2.status)}</td><td class="num">${qty(p2.qty_ordered - p2.qty_received)} due ${date(p2.expected_date)}</td></tr>`)}</tbody></table>` : ''}
        <h4 style="margin-top:22px">Inventory ledger</h4><div class="table-wrap" style="max-height:320px;overflow:auto"><table class="t compact"><thead><tr><th>When</th><th>Type</th><th>Loc</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Value</th><th>Reason / ref</th><th>By</th></tr></thead><tbody>
          ${it.txns.map(t => html`<tr><td class="nowrap small">${dt(t.ts)}</td><td>${t.type.replace('_', ' ')}</td><td>${t.loc}</td><td class="num ${t.qty < 0 ? 'neg' : ''}" style="color:${t.qty < 0 ? 'var(--rust)' : 'var(--sage)'}">${t.qty > 0 ? '+' : ''}${qty(t.qty)}</td><td class="num">${money(t.unit_cost)}</td><td class="num">${money(t.value)}</td><td class="small">${t.reason_code || ''} ${t.note || ''}</td><td class="small muted">${t.user_name || ''}</td></tr>`)}</tbody></table></div>`,
    });
    const b = d.el;
    b.querySelector('[data-edit]').addEventListener('click', () => editItem(it, load));
    b.querySelector('[data-label]').addEventListener('click', () => printModal(`Label · ${it.sku}`, labelsHTML([it, it, it])));
    b.querySelector('[data-xfer]').addEventListener('click', () => transferDialog(it, load));
    b.querySelector('[data-adj]').addEventListener('click', () => adjustDialog(it, load));
    const po = b.querySelector('[data-po]'); if (po) po.addEventListener('click', () => { d.close(); go(`#/staff/purchasing?new=1&item=${it.id}&qty=${p.suggested_qty || p.eoq || 1}`); });
    const wo = b.querySelector('[data-wo]'); if (wo) wo.addEventListener('click', () => { d.close(); go(`#/staff/production?new=1&item=${it.id}`); });
  };
  try { await load(); } catch (e) { d.set({ body: html`<p class="note red">${e.message}</p>` }); }
};

export function editItem(it, after) {
  const cats = Object.keys({ Sofas: 1, Sectionals: 1, Chairs: 1, Tables: 1, 'Side Tables': 1, Nightstands: 1, Dressers: 1, Beds: 1, Cabinets: 1, Bookshelves: 1, Benches: 1, Lighting: 1, Rugs: 1, 'Wall Art': 1, Mirrors: 1, Baskets: 1, Books: 1, Decor: 1, Textiles: 1, Window: 1, 'Styling Kits': 1, Components: 1 });
  const isNew = !it;
  it = it || { category: 'Decor', price: '', avg_cost: '', lead_time_days: 14, reorder_point: 0, safety_stock: 0, active: 1, sellable: 1 };
  const markup = Number(state.meta && state.meta.default_markup) || 2.4;
  const locs = (state.meta && state.meta.locations) || [];
  const m = modal({
    title: isNew ? 'Add product' : `Edit ${it.sku}`, size: 'wide', eyebrow: isNew ? 'Item master' : it.name,
    body: html`<form data-f class="form-grid"><label class="field" style="grid-column:1/-1"><span>Name</span><input name="name" value="${it.name || ''}" required></label>
      <label class="field"><span>${isNew ? 'SKU (blank = auto)' : 'SKU'}</span><input name="sku" value="${it.sku || ''}" placeholder="${isNew ? 'e.g. VH-LGT-610' : ''}" ${isNew ? '' : 'required'} autocapitalize="characters" spellcheck="false" style="text-transform:uppercase"></label>
      <label class="field"><span>${isNew ? 'Barcode (blank = auto UPC)' : 'Barcode (UPC)'}</span><input name="barcode" value="${it.barcode || ''}" inputmode="numeric" pattern="[0-9]{8,14}" title="8–14 digits" ${isNew ? '' : 'required'} spellcheck="false"></label>
      <label class="field"><span>Category</span><select name="category">${cats.map(c => html`<option value="${c}" ${c === it.category ? 'selected' : ''}>${c}</option>`)}</select></label>
      <label class="field"><span>Supplier</span><select name="supplier_id"><option value="">—</option>${state.meta.suppliers.map(s => html`<option value="${s.id}" ${s.id === it.supplier_id ? 'selected' : ''}>${s.name}</option>`)}</select></label>
      ${isNew ? html`<label class="field"><span>Type</span><select name="kind"><option value="merchandise">Merchandise (resell)</option><option value="component">Component (for builds)</option></select></label>
        <label class="field"><span>Unit cost</span><input name="cost" type="number" min="0" step="0.01" required data-cost></label>` : ''}
      <label class="field"><span>Retail price</span><input name="price" type="number" min="0" step="0.01" value="${it.price}" ${isNew ? html`placeholder="Auto: cost × ${markup}"` : ''} data-price></label><label class="field"><span>Lead time (days)</span><input name="lead_time_days" type="number" value="${it.lead_time_days}"></label>
      <label class="field"><span>Reorder point</span><input name="reorder_point" type="number" value="${it.reorder_point}"></label><label class="field"><span>Lot size Q (0 = lot-for-lot)</span><input name="lot_size" type="number" value="${it.lot_size || 0}"></label>
      <label class="field"><span>Dimensions</span><input name="dimensions" value="${it.dimensions || ''}"></label><label class="field"><span>Finish</span><input name="finish" value="${it.finish || ''}"></label><label class="field"><span>Fabric</span><input name="fabric" value="${it.fabric || ''}"></label>
      <label class="field"><span>Photo</span><input type="file" accept="image/*" data-img></label>
      <label class="field" style="grid-column:1/-1"><span>Description</span><textarea name="description">${it.description || ''}</textarea></label>
      ${isNew ? html`<label class="field"><span>Opening stock (optional)</span><input name="opening_qty" type="number" min="0" step="1" placeholder="0"></label>
        <label class="field"><span>At location</span><select name="opening_location_id">${locs.map(l => html`<option value="${l.id}" ${l.code === 'WHS' ? 'selected' : ''}>${l.name}</option>`)}</select></label>` : ''}
      <label class="field"><span><input type="checkbox" name="sellable" ${it.sellable ? 'checked' : ''}> Sell in the online store</span></label>
      ${isNew ? '' : html`<label class="field"><span><input type="checkbox" name="active" ${it.active ? 'checked' : ''}> Active</span></label>`}</form>`,
    foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-save>${isNew ? 'Add product' : 'Save item'}</button>`,
  });
  if (isNew) {
    const kind = m.el.querySelector('[name=kind]'), sell = m.el.querySelector('[name=sellable]'), cost = m.el.querySelector('[data-cost]'), price = m.el.querySelector('[data-price]');
    kind.addEventListener('change', () => { sell.checked = kind.value !== 'component'; });
    cost.addEventListener('input', () => { price.placeholder = cost.value ? `Auto: ${money(Number(cost.value) * markup)}` : `Auto: cost × ${markup}`; });
  }
  let image;
  m.el.querySelector('[data-img]').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { image = r.result; }; r.readAsDataURL(f); });
  m.el.querySelector('[data-save]').addEventListener('click', async () => {
    const f = m.el.querySelector('[data-f]'); if (!f.reportValidity()) return;
    const b = formData(f);
    for (const k of ['price', 'lead_time_days', 'reorder_point', 'lot_size', 'cost', 'opening_qty', 'opening_location_id']) if (b[k] !== undefined && b[k] !== '') b[k] = Number(b[k]);
    if (b.price === '') delete b.price;
    b.supplier_id = b.supplier_id ? Number(b.supplier_id) : null;
    if (b.active !== undefined) b.active = b.active ? 1 : 0;
    b.sellable = b.sellable ? 1 : 0;
    if (b.sku !== undefined) b.sku = String(b.sku).trim().toUpperCase();
    try {
      if (image) b.image = (await POST('/api/uploads', { image })).url;
      const r = isNew ? await POST('/api/items', b) : await PUT(`/api/items/${it.id}`, b);
      m.close(); toast(`${r.sku} saved`, 'ok'); after && after(r);
    } catch (e) { errToast(e); }
  });
}
export function transferDialog(it, after) {
  const m = modal({
    title: 'Transfer stock', eyebrow: it ? it.name : 'Between locations',
    body: html`<form data-f>${it ? '' : html`<p class="muted">Choose the item first.</p>`}<div class="form-grid"><label class="field"><span>From</span><select name="from_id">${locOptions(2, { sellableOnly: false })}</select></label><label class="field"><span>To</span><select name="to_id">${locOptions(1, { sellableOnly: false })}</select></label>
      <label class="field"><span>Quantity</span><input name="qty" type="number" min="1" value="1" required></label></div><label class="field"><span>Note</span><input name="note" placeholder="e.g. Floor sample for Park City"></label></form>`,
    foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Transfer</button>`,
  });
  m.el.querySelector('[data-go]').addEventListener('click', async () => {
    const b = formData(m.el.querySelector('[data-f]'));
    try { await POST('/api/inventory/transfer', { ...b, item_id: it.id, from_id: Number(b.from_id), to_id: Number(b.to_id), qty: Number(b.qty) }); m.close(); toast('Transfer posted', 'ok'); after && after(); } catch (e) { errToast(e); }
  });
}
export function adjustDialog(it, after, preset = {}) {
  const m = modal({
    title: 'Adjust / cycle count', eyebrow: it.name,
    body: html`<form data-f><div class="chips" style="margin-bottom:14px"><label class="chip"><input type="radio" name="mode" value="count" ${preset.mode !== 'delta' ? 'checked' : ''}> Cycle count (enter counted qty)</label><label class="chip"><input type="radio" name="mode" value="delta" ${preset.mode === 'delta' ? 'checked' : ''}> Adjust by +/−</label></div>
      <div class="form-grid"><label class="field"><span>Location</span><select name="location_id">${locOptions(preset.location_id || 1, { sellableOnly: false })}</select></label><label class="field"><span>Quantity</span><input name="qty" type="number" step="any" required value="${preset.qty ?? ''}"></label></div>
      <label class="field"><span>Reason code (required)</span><select name="reason_code" required>${reasonOptions('adjust', preset.reason_code)}</select></label><label class="field"><span>Note</span><input name="note" value="${preset.note || ''}"></label></form>`,
    foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Post adjustment</button>`,
  });
  m.el.querySelector('[data-go]').addEventListener('click', async () => {
    const f = m.el.querySelector('[data-f]'); if (!f.reportValidity()) return;
    const b = formData(f);
    try { const r = await POST('/api/inventory/adjust', { ...b, item_id: it.id, location_id: Number(b.location_id), qty: Number(b.qty) }); m.close(); toast(r.message || `Adjusted ${r.delta > 0 ? '+' : ''}${r.delta} (${money(r.value)})`, 'ok'); after && after(); } catch (e) { errToast(e); }
  });
}

// ---------- ORDER drawer ----------
open.order = async function (id) {
  const d = drawer({ title: 'Loading…', eyebrow: 'Sales order', wide: true });
  const load = async () => {
    const o = await GET(`/api/orders/${id}`);
    const steps = ['Order Placed', 'Fulfilled', 'Closed'];
    const idx = o.status === 'Cancelled' ? 0 : steps.indexOf(o.status);
    const gp = o.total - o.tax - o.cogs;
    d.set({
      eyebrow: html`${o.channel} · ${o.location_name}`, title: html`${o.number} ${badge(o.status)}`,
      body: html`<div class="timeline">${steps.map((s, i) => html`<div class="step ${i <= idx ? 'done' : ''}">${s}<small>${i <= idx ? dt([o.order_date, o.fulfilled_date, o.closed_date][i]) : ''}</small></div>`)}${o.status === 'Cancelled' ? html`<div class="step cancel done">Cancelled<small>${dt(o.cancelled_date)}</small></div>` : ''}</div>
        <dl class="spec"><dt>Customer</dt><dd>${o.customer_name} ${o.customer_kind === 'Trade' ? badge('Trade', 'b-brass') : ''}</dd><dt>${o.fulfillment === 'delivery' ? 'Delivery' : o.fulfillment === 'pickup' ? 'Pickup' : 'Requested'}</dt><dd>${date(o.requested_date)}${o.fulfillment === 'pickup' ? html` · ${o.location_name}` : ''}</dd>${o.ship_address ? html`<dt>Deliver to</dt><dd>${o.ship_address}</dd>` : ''}<dt>Payment</dt><dd>${o.payment_method || '—'} ${o.payment_status ? badge(o.payment_status, o.payment_status === 'Paid' ? 'b-green' : o.payment_status === 'Refunded' ? 'b-wine' : 'b-amber') : ''}</dd>${o.notes ? html`<dt>Notes</dt><dd>${o.notes}</dd>` : ''}${o.cancel_reason ? html`<dt>Cancel reason</dt><dd>${o.cancel_reason}</dd>` : ''}</dl>
        <div class="table-wrap"><table class="t"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Disc</th><th class="num">Line</th><th class="num">Unit cost</th><th>Status</th></tr></thead><tbody>
          ${o.lines.map(l => html`<tr><td>${itemCell(l)}</td><td class="num">${qty(l.qty)}</td><td class="num">${money(l.unit_price)}</td><td class="num">${l.discount_pct ? l.discount_pct + '%' : ''}</td><td class="num">${money(l.qty * l.unit_price * (1 - l.discount_pct / 100))}</td><td class="num muted">${l.unit_cost ? money(l.unit_cost) : '—'}</td>
            <td>${l.backorder_qty > 0 && o.status === 'Order Placed' ? html`<span class="badge b-amber">Backorder ${qty(l.backorder_qty)} · ETA ${date(l.eta_date)}</span>` : ''}${l.returned_qty ? html`<span class="badge b-wine">Returned ${qty(l.returned_qty)}</span>` : ''}</td></tr>`)}</tbody></table></div>
        <div class="grid g2" style="margin-top:16px"><div>${o.returns.length ? html`<h4>Returns</h4>${o.returns.map(r => html`<div>${link('return', r.id, r.number)} ${badge(r.kind)} refund ${money(r.refund)}</div>`)}` : ''}</div>
          <div class="totals"><div><span>Subtotal</span><span>${money(o.subtotal)}</span></div><div><span>Discount</span><span>−${money(o.discount)}</span></div><div><span>Tax</span><span>${money(o.tax)}</span></div><div class="grand"><span>Total</span><span>${money(o.total)}</span></div>
          ${o.cogs ? html`<div class="muted small"><span>COGS ${money(o.cogs)} · gross profit</span><span>${money(gp)} (${pct(gp / (o.total - o.tax))})</span></div>` : ''}</div></div>`,
      foot: html`${o.status === 'Order Placed' ? html`<button class="btn danger" data-a="cancel">Cancel order</button><button class="btn" data-a="fulfill">${o.fulfillment === 'delivery' ? 'Fulfill (load for delivery)' : o.fulfillment === 'pickup' ? 'Fulfill (ready for pickup)' : 'Fulfill (pick & ship from stock)'}</button>` : ''}
        ${o.status === 'Fulfilled' ? html`<button class="btn" data-a="close">${o.fulfillment === 'delivery' ? 'Close (delivered)' : 'Close (picked up & paid)'}</button>` : ''}
        ${['Fulfilled', 'Closed'].includes(o.status) ? html`<button class="btn ghost" data-a="return">Return / Exchange</button>` : ''}<button class="btn ghost" data-a="print">${icon('print')} Receipt</button>`,
    });
    on(d.el, '[data-a]', 'click', async (e, t) => {
      const a = t.dataset.a;
      if (a === 'print') return printReceipt(o);
      if (a === 'return') { d.close(); go(`#/staff/returns?order=${o.id}`); return; }
      if (a === 'cancel') { const reason = prompt('Reason for cancelling?', 'Customer request'); if (reason === null) return; try { await POST(`/api/orders/${o.id}/cancel`, { reason }); toast(`${o.number} cancelled`, 'ok'); await load(); } catch (err) { errToast(err); } return; }
      try { await POST(`/api/orders/${o.id}/${a}`); toast(`${o.number} ${a === 'fulfill' ? 'fulfilled — inventory reduced, revenue & COGS recorded' : 'closed'}`, 'ok'); await load(); } catch (err) { errToast(err); }
    });
  };
  try { await load(); } catch (e) { d.set({ body: html`<p class="note red">${e.message}</p>` }); }
};
open.return = async function (id) {
  const r = await GET(`/api/returns/${id}`);
  drawer({
    eyebrow: html`${r.kind} on ${r.order_number}`, title: r.number,
    body: html`<dl class="spec"><dt>Customer</dt><dd>${r.customer_name}</dd><dt>Date</dt><dd>${dt(r.date)}</dd><dt>Order</dt><dd>${link('order', r.order_id, r.order_number)}</dd>${r.exchange_number ? html`<dt>Replacement</dt><dd>${link('order', r.exchange_order_id, r.exchange_number)} (${money(r.exchange_total)})</dd>` : ''}${r.notes ? html`<dt>Notes</dt><dd>${r.notes}</dd>` : ''}</dl>
      <table class="t"><thead><tr><th>Item</th><th class="num">Qty</th><th>Reason</th><th>Disposition</th><th class="num">Refund</th><th class="num">Cost back</th></tr></thead><tbody>${r.lines.map(l => html`<tr><td>${l.name}</td><td class="num">${qty(l.qty)}</td><td class="small">${l.reason_code}</td><td>${badge(l.disposition)} <span class="small muted">${l.location_name}</span></td><td class="num">${money(l.qty * l.unit_price)}</td><td class="num">${money(l.qty * l.unit_cost)}</td></tr>`)}</tbody></table>
      <div class="totals"><div><span>Revenue reversed (sales returns)</span><span>${money(r.refund)}</span></div><div><span>Tax refunded</span><span>${money(r.tax_refund)}</span></div><div><span>COGS reversed → back to inventory</span><span>${money(r.cogs_reversed)}</span></div>
      <div class="grand"><span>${r.amount_due >= 0 ? 'Customer paid' : 'Refunded to customer'}</span><span>${money(Math.abs(r.amount_due))}</span></div></div>`,
  });
};

// ---------- PO drawer ----------
open.po = async function (id) {
  const d = drawer({ title: 'Loading…', eyebrow: 'Purchase order', wide: true });
  const load = async () => {
    const po = await GET(`/api/pos/${id}`);
    const openStatus = ['Order Sent', 'Partially Received'].includes(po.status);
    d.set({
      eyebrow: html`${po.supplier_name} · ${po.terms_label}`, title: html`${po.number} ${badge(po.status)}`,
      body: html`<div class="timeline">${['Order Sent', 'Received', 'Closed'].map((s, i) => { const done = i === 0 ? po.status !== 'Draft' : i === 1 ? ['Received', 'Closed'].includes(po.status) || po.receipts.length : po.status === 'Closed'; return html`<div class="step ${done ? 'done' : ''}">${s}<small>${i === 0 ? date(po.order_date) : i === 1 ? date(po.received_date || po.last_receipt) : date(po.closed_date)}</small></div>`; })}</div>
        <div class="grid g2"><dl class="spec" style="margin:0"><dt>Ordered</dt><dd>${date(po.order_date)}</dd><dt>Quoted lead</dt><dd>${po.quoted_lead_days} days</dd><dt>Expected</dt><dd><b>${date(po.expected_date)}</b> <span class="muted small">(order date + lead time)</span></dd>
          <dt>Received</dt><dd>${po.received_date ? date(po.received_date) : po.last_receipt ? `Partial · ${date(po.last_receipt)}` : '—'} ${po.days_late !== null ? (po.days_late > 0 ? html`<span class="badge b-red">${po.days_late} days late</span>` : html`<span class="badge b-green">${po.days_late === 0 ? 'On time' : `${-po.days_late} days early`}</span>`) : ''}</dd>
          <dt>Ship to</dt><dd>${po.location_name}</dd><dt>Source</dt><dd>${po.source}</dd></dl>
          <dl class="spec" style="margin:0"><dt>PO total</dt><dd>${money(po.total)}</dd><dt>Received value</dt><dd>${money(po.received_value)}</dd><dt>Paid</dt><dd>${money(po.paid_amount)}</dd><dt>Balance owed</dt><dd><b>${money(po.balance)}</b></dd><dt>Due date</dt><dd>${po.due_date ? html`${date(po.due_date)} ${po.due_date < today() && po.balance > 0 ? badge('Overdue', 'b-red') : ''}` : 'Set on receipt'} <span class="muted small">(${po.terms_label})</span></dd></dl></div>
        <h4 style="margin-top:18px">Lines</h4><table class="t"><thead><tr><th>Item</th><th class="num">Ordered</th><th class="num">Received</th><th class="num">Unit cost</th><th class="num">Extended</th></tr></thead><tbody>${po.lines.map(l => html`<tr><td>${link('item', l.item_id, l.name)} <span class="small muted">${l.sku}</span></td><td class="num">${qty(l.qty_ordered)}</td><td class="num">${qty(l.qty_received)}</td><td class="num">${money(l.unit_cost)}</td><td class="num">${money(l.qty_ordered * l.unit_cost)}</td></tr>`)}</tbody></table>
        ${po.receipts.length ? html`<h4 style="margin-top:18px">Receipts</h4><table class="t compact"><tbody>${po.receipts.map(r => html`<tr><td>${date(r.date)}</td><td>${r.name}</td><td class="num">+${qty(r.qty)}</td><td>${r.location_name}</td></tr>`)}</tbody></table>` : ''}
        ${po.payments.length ? html`<h4 style="margin-top:18px">Payments</h4><table class="t compact"><tbody>${po.payments.map(p => html`<tr><td>${date(p.date)}</td><td class="num">${money(p.amount)}</td><td>${po.due_date && p.date <= po.due_date ? badge('On time', 'b-green') : badge('Late', 'b-red')}</td></tr>`)}</tbody></table>` : ''}`,
      foot: html`${po.status === 'Draft' ? html`<button class="btn" data-a="send">Send to supplier</button>` : ''}${openStatus ? html`<button class="btn" data-a="receive">${icon('scan')} Receive</button>` : ''}
        ${po.balance > 0.005 && isManager() ? html`<button class="btn ghost" data-a="pay">Record payment</button>` : ''}${['Order Sent', 'Partially Received', 'Received'].includes(po.status) ? html`<button class="btn ghost" data-a="close">${po.status === 'Order Sent' && !po.receipts.length ? 'Cancel PO' : 'Close PO'}</button>` : ''}
        <button class="btn ghost" data-a="email">${icon('mail')} Email</button><button class="btn ghost" data-a="print">${icon('print')} Print</button>`,
    });
    on(d.el, '[data-a]', 'click', async (e, t) => {
      const a = t.dataset.a;
      try {
        if (a === 'send') { await POST(`/api/pos/${po.id}/send`); toast(`${po.number} sent`, 'ok'); }
        if (a === 'receive') return receiveDialog(po, load);
        if (a === 'pay') { const amt = prompt(`Payment amount (balance ${money(po.balance)})`, po.balance.toFixed(2)); if (!amt) return; await POST(`/api/pos/${po.id}/pay`, { amount: Number(amt) }); toast('Payment recorded', 'ok'); }
        if (a === 'close') { if (!(await confirmBox('Close purchase order?', po.status === 'Partially Received' ? 'Remaining quantities will be cancelled (short-closed). This lowers the supplier’s fill rate.' : 'The PO will be closed.', 'Close PO'))) return; await POST(`/api/pos/${po.id}/close`); toast(`${po.number} closed`, 'ok'); }
        if (a === 'print' || a === 'email') {
          const body = poDoc(po);
          if (a === 'email') { const txt = `Purchase Order ${po.number}\nVitality Home — ship to ${po.location_name}\nRequested by ${date(po.expected_date)}\n\n${po.lines.map(l => `${l.qty_ordered} × ${l.sku} ${l.name} @ ${money(l.unit_cost)}`).join('\n')}\n\nTotal ${money(po.total)} · Terms ${po.terms_label}`; location.href = `mailto:${po.supplier_email}?subject=${encodeURIComponent('Purchase Order ' + po.number + ' — Vitality Home')}&body=${encodeURIComponent(txt)}`; return; }
          return printModal(po.number, body);
        }
        await load();
      } catch (err) { errToast(err); }
    });
  };
  try { await load(); } catch (e) { d.set({ body: html`<p class="note red">${e.message}</p>` }); }
};
function poDoc(po) {
  return html`<div style="background:#fff;padding:30px;color:#111"><div class="inline">${raw(logoMark().replace('class="mark"', 'width="60" height="60"'))}<div><div class="serif" style="font-size:26px;letter-spacing:.18em">VITALITY HOME</div><div class="small">Lindon Distribution Center · Lindon, UT</div></div><div style="margin-left:auto;text-align:right"><div class="caps">Purchase order</div><div class="serif" style="font-size:30px">${po.number}</div></div></div>
    <hr><div class="grid g3"><div><div class="caps muted">Supplier</div>${po.supplier_name}<br>${po.contact_name}<br>${po.supplier_email}</div><div><div class="caps muted">Ship to</div>${po.location_name}</div><div><div class="caps muted">Dates & terms</div>Ordered ${date(po.order_date)}<br>Required by ${date(po.expected_date)}<br>${po.terms_label}</div></div>
    <table class="t" style="margin-top:20px"><thead><tr><th>SKU</th><th>Description</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>${po.lines.map(l => html`<tr><td class="mono">${l.sku}</td><td>${l.name}</td><td class="num">${qty(l.qty_ordered)} ${l.uom}</td><td class="num">${money(l.unit_cost)}</td><td class="num">${money(l.qty_ordered * l.unit_cost)}</td></tr>`)}</tbody><tfoot><tr><td colspan="4">Total</td><td class="num">${money(po.total)}</td></tr></tfoot></table></div>`;
}
export function receiveDialog(po, after) {
  const counts = Object.fromEntries(po.lines.map(l => [l.id, Math.max(0, l.qty_ordered - l.qty_received)]));
  const m = modal({
    title: `Receive ${po.number}`, eyebrow: po.supplier_name, size: 'wide',
    body: html`<p class="muted small">Scan each item’s barcode to count it in (each scan adds 1), or type quantities. Expected ${date(po.expected_date)}.</p>
      <div class="scan-box"><input placeholder="Scan barcode to add 1…" data-scanin data-scan-target><button class="btn ghost" data-cam>${icon('camera')} Camera</button><button class="btn ghost" data-zero>Reset to 0</button></div>
      <div class="form-grid"><label class="field"><span>Receive into</span><select data-loc>${locOptions(po.location_id, { sellableOnly: false })}</select></label><label class="field"><span>Receipt date</span><input type="date" data-date value="${today()}"></label></div>
      <table class="t"><thead><tr><th>Item</th><th>Barcode</th><th class="num">Outstanding</th><th class="num">Receive now</th></tr></thead><tbody>${po.lines.map(l => html`<tr data-row="${l.id}"><td>${l.name}</td><td class="mono small">${l.barcode}</td><td class="num">${qty(l.qty_ordered - l.qty_received)}</td><td class="num"><input type="number" min="0" step="any" max="${l.qty_ordered - l.qty_received}" value="${counts[l.id]}" data-line="${l.id}" style="width:90px" class="input-sm"></td></tr>`)}</tbody></table>`,
    foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Post receipt</button>`,
  });
  const bump = code => {
    const l = po.lines.find(x => x.barcode === code || x.sku === code);
    if (!l) return toast(`${code} is not on ${po.number}`, 'error');
    const inp = m.el.querySelector(`[data-line="${l.id}"]`);
    inp.value = Math.min(l.qty_ordered - l.qty_received, Number(inp.value || 0) + 1);
    const row = m.el.querySelector(`[data-row="${l.id}"]`); row.classList.remove('scan-flash'); void row.offsetWidth; row.classList.add('scan-flash');
  };
  const si = m.el.querySelector('[data-scanin]');
  si.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); bump(si.value.trim()); si.value = ''; } });
  m.el.querySelector('[data-zero]').addEventListener('click', () => m.el.querySelectorAll('[data-line]').forEach(i => { i.value = 0; }));
  m.el.querySelector('[data-cam]').addEventListener('click', () => openScanner({ title: 'Scan to receive', continuous: true, onCode: bump }));
  m.el.querySelector('[data-go]').addEventListener('click', async () => {
    const lines = [...m.el.querySelectorAll('[data-line]')].map(i => ({ po_line_id: Number(i.dataset.line), qty: Number(i.value) })).filter(l => l.qty > 0);
    try { const r = await POST(`/api/pos/${po.id}/receive`, { location_id: Number(m.el.querySelector('[data-loc]').value), date: m.el.querySelector('[data-date]').value, lines }); m.close(); toast(`${r.number} → ${r.status}. Inventory increased.`, 'ok'); after && after(); } catch (e) { errToast(e); }
  });
}

// ---------- WORK ORDER drawer ----------
open.wo = async function (id) {
  const d = drawer({ title: 'Loading…', eyebrow: 'Production order', wide: true });
  const load = async () => {
    const w = await GET(`/api/production/${id}`);
    const cyc = w.start_time && w.finish_time ? ((new Date(w.finish_time.replace(' ', 'T')) - new Date(w.start_time.replace(' ', 'T'))) / 3600000) : null;
    d.set({
      eyebrow: html`${w.location_name} workroom`, title: html`${w.number} ${badge(w.status)}`,
      body: html`<div class="timeline">${['Planned', 'In Progress', 'Completed'].map((s, i) => html`<div class="step ${['Planned', 'In Progress', 'Completed'].indexOf(w.status) >= i ? 'done' : ''}">${s}<small>${i === 0 ? dt(w.created_date) : i === 1 ? dt(w.start_time) : dt(w.finish_time)}</small></div>`)}</div>
        <dl class="spec"><dt>Item</dt><dd>${link('item', w.item_id, w.item_name)} <span class="muted small">${w.sku}</span></dd><dt>Quantity</dt><dd>Planned ${qty(w.qty_planned)} · started ${qty(w.qty_started)} · good ${qty(w.qty_good)} · scrapped ${qty(w.qty_scrapped)} · reworked ${qty(w.qty_reworked)}</dd>
          <dt>Due</dt><dd>${date(w.due_date)}</dd>${cyc !== null ? html`<dt>Cycle time</dt><dd>${cyc.toFixed(1)} hours</dd>` : ''}${w.scrap_reason ? html`<dt>Scrap reason</dt><dd>${w.scrap_reason}</dd>` : ''}${w.rework_reason ? html`<dt>Rework reason</dt><dd>${w.rework_reason}</dd>` : ''}${w.notes ? html`<dt>Notes</dt><dd>${w.notes}</dd>` : ''}</dl>
        <h4>Components (bill of materials × ${qty(w.status === 'Planned' ? w.qty_planned : w.qty_started)})</h4><table class="t"><thead><tr><th>Component</th><th class="num">Per unit</th><th class="num">Required</th><th class="num">On hand @ ${w.location_name}</th><th class="num">Avg cost</th></tr></thead>
          <tbody>${w.components.map(c => html`<tr><td>${link('item', c.component_id, c.name)}</td><td class="num">${qty(c.qty_per)} ${c.uom}</td><td class="num">${qty(c.required)}</td><td class="num">${w.status === 'Planned' ? html`<span style="color:${c.on_hand >= c.required ? 'var(--sage)' : 'var(--rust)'}">${qty(c.on_hand)}</span>` : qty(c.on_hand)}</td><td class="num">${money(c.avg_cost)}</td></tr>`)}</tbody></table>
        <div class="totals"><div><span>Standard rolled-up cost / unit (current WAC)</span><span>${money(w.std_unit_cost)}</span></div>${w.component_cost ? html`<div><span>Actual components issued</span><span>${money(w.component_cost)}</span></div><div><span>Actual unit cost = issued ÷ started</span><span>${money(w.component_cost / w.qty_started)}</span></div>` : ''}${w.scrap_cost ? html`<div><span>Scrap cost (expensed)</span><span>${money(w.scrap_cost)}</span></div>` : ''}</div>
        ${w.issues.length ? html`<h4 style="margin-top:16px">Inventory movements</h4><table class="t compact"><tbody>${w.issues.map(t => html`<tr><td class="small">${dt(t.ts)}</td><td>${t.type.replace('_', ' ')}</td><td>${t.name}</td><td class="num">${t.qty > 0 ? '+' : ''}${qty(t.qty)}</td><td class="num">${money(t.value)}</td></tr>`)}</tbody></table>` : ''}`,
      foot: html`${w.status === 'Planned' ? html`<button class="btn danger" data-a="cancel">Cancel</button><button class="btn" data-a="start">Start — issue components</button>` : ''}${w.status === 'In Progress' ? html`<button class="btn" data-a="complete">Complete — record good / scrap</button>` : ''}`,
    });
    on(d.el, '[data-a]', 'click', async (e, t) => {
      try {
        if (t.dataset.a === 'cancel') { await POST(`/api/production/${w.id}/cancel`); toast('Cancelled', 'ok'); }
        if (t.dataset.a === 'start') { const q = prompt('Quantity to start', w.qty_planned); if (!q) return; await POST(`/api/production/${w.id}/start`, { qty_started: Number(q) }); toast('Components issued from inventory', 'ok'); }
        if (t.dataset.a === 'complete') return completeDialog(w, load);
        await load();
      } catch (err) { errToast(err); }
    });
  };
  try { await load(); } catch (e) { d.set({ body: html`<p class="note red">${e.message}</p>` }); }
};
function completeDialog(w, after) {
  const m = modal({
    title: `Complete ${w.number}`, eyebrow: `${qty(w.qty_started)} started`,
    body: html`<form data-f><div class="form-grid"><label class="field"><span>Good units</span><input name="qty_good" type="number" min="0" value="${w.qty_started}" required></label><label class="field"><span>Scrapped</span><input name="qty_scrapped" type="number" min="0" value="0"></label><label class="field"><span>Of the good, reworked</span><input name="qty_reworked" type="number" min="0" value="0"></label></div>
      <label class="field"><span>Scrap reason (if scrapped)</span><select name="scrap_reason">${reasonOptions('scrap')}</select></label><label class="field"><span>Rework reason (if reworked)</span><select name="rework_reason">${reasonOptions('rework')}</select></label>
      <p class="muted small">Good + scrapped must equal quantity started. Good units are received at the rolled-up component cost; scrapped units’ cost is expensed.</p></form>`,
    foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Complete</button>`,
  });
  const f = m.el.querySelector('[data-f]');
  f.qty_good.addEventListener('input', () => { f.qty_scrapped.value = Math.max(0, w.qty_started - Number(f.qty_good.value || 0)); });
  m.el.querySelector('[data-go]').addEventListener('click', async () => {
    const b = formData(f);
    try { await POST(`/api/production/${w.id}/complete`, { qty_good: Number(b.qty_good), qty_scrapped: Number(b.qty_scrapped), qty_reworked: Number(b.qty_reworked), scrap_reason: b.scrap_reason || null, rework_reason: b.rework_reason || null }); m.close(); toast('Completed — finished goods received into inventory', 'ok'); after && after(); } catch (e) { errToast(e); }
  });
}

open.supplier = id => go(`#/staff/suppliers?focus=${id}`);
