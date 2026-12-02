import { state, GET, POST, PUT, html, raw, money, money0, qty, pct, date, dt, dateShort, badge, toast, errToast, modal, drawer, open, link, icon, $, $$, on, formData, itemCell, route, go, render, chart, PALETTE, setScanHandler, openScanner, isManager, printModal, today, addDays, csv, confirmBox } from '../core.js';
import { pageHead, locOptions, reasonOptions, pickItem, allItems, transferDialog, adjustDialog, receiveDialog, labelsHTML, editItem, rangeBar, wireRange, locName, barcodeSVG } from './common.js';

const STAFF = ['manager', 'associate'];
const tabs = (base, cur, list) => html`<div class="tabs">${list.map(([k, l, n]) => html`<a href="${base}?tab=${k}" class="${cur === k ? 'active' : ''}">${l}${n !== undefined ? html` <span class="n">${n}</span>` : ''}</a>`)}</div>`;

// =============== INVENTORY ===============
const station = { mode: 'count', location_id: 1, to_id: 3, lines: [] };
const Inventory = {
  title: 'Inventory',
  async render(view, params) {
    const tab = params.tab || 'onhand';
    const inv = await GET('/api/inventory');
    const qcId = state.meta.locations.find(l => !l.sellable).id;
    const qcRows = inv.rows.filter(r => r.qty[qcId] > 0);
    setScanHandler(tab === 'station' ? stationScan : code => GET(`/api/items/lookup?code=${encodeURIComponent(code)}`).then(it => open.item(it.id)).catch(errToast));
    const head = pageHead('Operations', 'Inventory', 'On-hand quantity by item and location, transfers, cycle counts and adjustments with reason codes, quality hold and the full inventory ledger.',
      html`<button class="btn ghost" data-xfer>Transfer</button><a class="btn ghost" href="#/staff/inventory?tab=station">${icon('scan')} Scan station</a><button class="btn" data-newprod>${icon('plus')} Add product</button>`);
    const t = tabs('#/staff/inventory', tab, [['onhand', 'On hand by location'], ['station', 'Scan to receive / count / adjust'], ['qc', 'Quality hold', qcRows.length], ['ledger', 'Ledger']]);
    if (tab === 'station') return html`${head}${t}${stationHTML()}`;
    if (tab === 'qc') return html`${head}${t}<div class="card flat"><p class="muted">Items returned for quality failures are held here (not sellable). Inspect, then repair & return to stock (transfer) or write off with a reason code.</p>
      ${qcRows.length ? html`<table class="t"><thead><tr><th>Item</th><th class="num">Qty in hold</th><th class="num">Value</th><th></th></tr></thead><tbody>${qcRows.map(r => html`<tr><td>${itemCell(r)}</td><td class="num">${qty(r.qty[qcId])}</td><td class="num">${money(r.qty[qcId] * r.avg_cost)}</td>
        <td class="right"><button class="btn ghost sm" data-qcfix="${r.id}">Repaired → restock</button> <button class="btn danger sm" data-qcwo="${r.id}">Write off</button></td></tr>`)}</tbody></table>` : html`<div class="empty">Quality hold is empty.</div>`}</div>`;
    if (tab === 'ledger') {
      const tx = await GET(`/api/inventory/txns?limit=300${params.type ? '&type=' + params.type : ''}`);
      return html`${head}${t}<div class="chips" style="margin-bottom:16px">${['', 'sale', 'return', 'receipt', 'transfer_in', 'transfer_out', 'adjust', 'production_issue', 'production_receipt', 'opening'].map(k => html`<a class="chip ${(params.type || '') === k ? 'active' : ''}" href="#/staff/inventory?tab=ledger&type=${k}">${k ? k.replace('_', ' ') : 'All'}</a>`)}</div>
        <div class="card flat"><div class="table-wrap"><table class="t compact"><thead><tr><th>When</th><th>Item</th><th>Type</th><th>Loc</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Value</th><th>Reason</th><th>Note</th><th>User</th></tr></thead><tbody>
        ${tx.map(x => html`<tr><td class="nowrap small">${dt(x.ts)}</td><td>${link('item', x.item_id, x.name)}</td><td>${x.type.replace('_', ' ')}</td><td>${x.loc}</td><td class="num" style="color:${x.qty < 0 ? 'var(--rust)' : 'var(--sage)'}">${x.qty > 0 ? '+' : ''}${qty(x.qty)}</td><td class="num">${money(x.unit_cost)}</td><td class="num">${money(x.value)}</td><td class="small">${x.reason_code || ''}</td><td class="small muted">${x.note || ''}</td><td class="small">${x.user_name || ''}</td></tr>`)}</tbody></table></div></div>`;
    }
    const cat = params.cat || '', q = (params.q || '').toLowerCase();
    const rows = inv.rows.filter(r => (!cat || r.category === cat) && (!q || (r.name + r.sku).toLowerCase().includes(q)));
    const tot = rows.reduce((s, r) => s + r.value, 0);
    return html`${head}${t}<div class="inline" style="margin-bottom:16px"><select data-cat style="width:auto"><option value="">All categories</option>${[...new Set(inv.rows.map(r => r.category))].map(c => html`<option value="${c}" ${c === cat ? 'selected' : ''}>${c}</option>`)}</select>
        <form data-s><input name="q" placeholder="Filter…" value="${params.q || ''}" style="width:220px"></form><button class="btn ghost sm" data-csv style="margin-left:auto">${icon('download')} CSV</button></div>
      <div class="card flat"><div class="table-wrap"><table class="t compact"><thead><tr><th>Item</th>${inv.locations.map(l => html`<th class="num" title="${l.name}">${l.code}${l.sellable ? '' : ' ⚠'}</th>`)}<th class="num">Total</th><th class="num">Committed</th><th class="num">On order</th><th class="num">ROP</th><th class="num">Value</th><th></th></tr></thead><tbody>
      ${rows.map(r => html`<tr><td><a href="#" data-open="item:${r.id}">${itemCell(r)}</a></td>${inv.locations.map(l => html`<td class="num ${r.qty[l.id] ? '' : 'muted'}">${qty(r.qty[l.id])}</td>`)}
        <td class="num strong" style="${r.total - r.qty[qcId] <= r.reorder_point ? 'color:var(--rust)' : ''}">${qty(r.total)}</td><td class="num">${qty(r.committed)}</td><td class="num">${qty(r.on_order)}</td><td class="num muted">${r.reorder_point}</td><td class="num">${money0(r.value)}</td>
        <td class="nowrap"><button class="btn ghost sm" data-t="${r.id}">Move</button> <button class="btn ghost sm" data-a="${r.id}">Count</button></td></tr>`)}</tbody>
      <tfoot><tr><td>${rows.length} items</td>${inv.locations.map(l => html`<td class="num">${qty(rows.reduce((s, r) => s + r.qty[l.id], 0))}</td>`)}<td></td><td></td><td></td><td></td><td class="num">${money0(tot)}</td><td></td></tr></tfoot></table></div>
      <p class="muted small" style="margin-top:10px">Red totals are at or below the reorder point. ⚠ = Quality Hold (not sellable). Locations: ${inv.locations.map(l => `${l.code} = ${l.name}`).join(' · ')}.</p></div>`;
  },
  after(view, params) {
    const tab = params.tab || 'onhand';
    $('[data-xfer]', view).addEventListener('click', () => pickItem({ title: 'Transfer which item?', onPick: it => transferDialog(it, render) }));
    const np = $('[data-newprod]', view); if (np) np.addEventListener('click', () => editItem(null, it => { render(); open.item(it.id); }));
    if (tab === 'onhand') {
      $('[data-cat]', view).addEventListener('change', e => go(`#/staff/inventory?cat=${encodeURIComponent(e.target.value)}`));
      $('[data-s]', view).addEventListener('submit', e => { e.preventDefault(); go(`#/staff/inventory?q=${encodeURIComponent(e.target.q.value)}`); });
      on(view, '[data-t]', 'click', async (e, t) => transferDialog(await GET(`/api/items/${t.dataset.t}`), render));
      on(view, '[data-a]', 'click', async (e, t) => adjustDialog(await GET(`/api/items/${t.dataset.a}`), render));
      $('[data-csv]', view).addEventListener('click', async () => { const inv = await GET('/api/inventory'); csv('inventory-by-location.csv', inv.rows, [{ label: 'SKU', key: 'sku' }, { label: 'Item', key: 'name' }, ...inv.locations.map(l => ({ label: l.code, get: r => r.qty[l.id] })), { label: 'Total', key: 'total' }, { label: 'Value', key: 'value' }]); });
    }
    if (tab === 'qc') {
      const qcId = state.meta.locations.find(l => !l.sellable).id;
      on(view, '[data-qcfix]', 'click', async (e, t) => { const it = await GET(`/api/items/${t.dataset.qcfix}`); const m = modal({ title: 'Return repaired item to stock', eyebrow: it.name, body: html`<div class="form-grid"><label class="field"><span>Quantity</span><input data-q type="number" value="1" min="1"></label><label class="field"><span>Restock at</span><select data-to>${locOptions(2)}</select></label></div>`, foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Restock</button>` }); m.el.querySelector('[data-go]').addEventListener('click', async () => { try { await POST('/api/inventory/transfer', { item_id: it.id, from_id: qcId, to_id: Number(m.el.querySelector('[data-to]').value), qty: Number(m.el.querySelector('[data-q]').value), note: 'Inspected / repaired — returned to sellable stock' }); m.close(); toast('Returned to stock', 'ok'); render(); } catch (err) { errToast(err); } }); });
      on(view, '[data-qcwo]', 'click', async (e, t) => adjustDialog(await GET(`/api/items/${t.dataset.qcwo}`), render, { mode: 'delta', qty: -1, location_id: qcId, reason_code: 'QC-WO', note: 'Quality hold disposition' }));
    }
    if (tab === 'station') wireStation(view);
  },
};
function stationHTML() {
  const modes = { count: 'Cycle count', damage: 'Damage / shrink', transfer: 'Transfer', receive: 'Receive against PO' };
  return html`<div class="grid g-1-2"><div class="card"><div class="caps" style="color:var(--brass)">Station setup</div><h3>Scan station</h3>
      <div class="chips" style="margin:12px 0 16px">${Object.entries(modes).map(([k, l]) => html`<button class="chip ${station.mode === k ? 'active' : ''}" data-mode="${k}">${l}</button>`)}</div>
      ${station.mode === 'receive' ? html`<p class="muted">Choose the purchase order being unloaded, then scan each item as it comes off the truck.</p><div data-polist>Loading open POs…</div>` : html`
      <label class="field"><span>${station.mode === 'transfer' ? 'From location' : 'Location'}</span><select data-sl>${locOptions(station.location_id, { sellableOnly: false })}</select></label>
      ${station.mode === 'transfer' ? html`<label class="field"><span>To location</span><select data-st>${locOptions(station.to_id, { sellableOnly: false })}</select></label>` : ''}
      ${station.mode === 'damage' ? html`<label class="field"><span>Reason code</span><select data-sr>${reasonOptions('adjust', station.reason || 'DMG-WH', false)}</select></label>` : ''}
      <div class="scan-box"><input placeholder="Scan (USB) or type barcode…" data-si data-scan-target><button class="btn brass" data-cam>${icon('camera')}</button></div>
      <p class="muted small">${station.mode === 'count' ? 'Each scan counts one unit. Post the count to adjust the system to what you physically counted (reason CC-CNT).' : station.mode === 'damage' ? 'Each scan removes one unit from stock with the chosen reason.' : 'Each scan moves one unit.'}</p>`}</div>
    <div class="card" data-slines>${stationLines()}</div></div>`;
}
function stationLines() {
  if (station.mode === 'receive') return html`<div class="empty">Select a PO on the left.</div>`;
  if (!station.lines.length) return html`<div class="empty"><div class="serif">Ready to scan</div><p>Plug in a USB scanner and scan, or use the camera button.</p></div>`;
  return html`<div class="card-head"><h3>${station.lines.reduce((s, l) => s + l.n, 0)} scanned</h3><div class="actions"><button class="btn ghost sm" data-sclear>Clear</button><button class="btn sm" data-spost>Post ${station.mode === 'count' ? 'count' : station.mode === 'damage' ? 'adjustments' : 'transfers'}</button></div></div>
    <table class="t"><thead><tr><th>Item</th>${station.mode === 'count' ? html`<th class="num">System</th><th class="num">Counted</th><th class="num">Variance</th>` : html`<th class="num">Qty</th>`}</tr></thead><tbody>
    ${station.lines.map((l, i) => html`<tr class="${l.flash ? 'scan-flash' : ''}"><td>${itemCell(l.it)}</td>${station.mode === 'count' ? html`<td class="num">${qty(l.system)}</td><td class="num"><input type="number" min="0" value="${l.n}" data-sn="${i}" style="width:70px" class="input-sm"></td><td class="num strong" style="color:${l.n - l.system < 0 ? 'var(--rust)' : l.n - l.system > 0 ? 'var(--sage)' : ''}">${l.n - l.system > 0 ? '+' : ''}${l.n - l.system}</td>` : html`<td class="num"><input type="number" min="0" value="${l.n}" data-sn="${i}" style="width:70px" class="input-sm"></td>`}</tr>`)}</tbody></table>`;
}
async function stationScan(code) {
  try {
    const it = await GET(`/api/items/lookup?code=${encodeURIComponent(code)}`);
    if (station.mode === 'receive') return toast('Choose a PO first', 'error');
    let l = station.lines.find(x => x.it.id === it.id);
    if (!l) { const full = await GET(`/api/items/${it.id}`); const row = full.inventory.find(r => r.location_id === station.location_id); l = { it, n: 0, system: row ? row.qty : 0 }; station.lines.unshift(l); }
    l.n++; station.lines.forEach(x => { x.flash = x === l; });
    const box = $('[data-slines]'); if (box) { box.innerHTML = String(stationLines()); wireLines(box); }
  } catch (e) { errToast(e); }
}
function wireLines(box) {
  on(box, '[data-sn]', 'change', (e, t) => { station.lines[t.dataset.sn].n = Math.max(0, Number(t.value) || 0); box.innerHTML = String(stationLines()); wireLines(box); });
  const c = $('[data-sclear]', box); if (c) c.addEventListener('click', () => { station.lines = []; box.innerHTML = String(stationLines()); });
  const p = $('[data-spost]', box);
  if (p) p.addEventListener('click', async () => {
    try {
      for (const l of station.lines) {
        if (station.mode === 'count') await POST('/api/inventory/adjust', { item_id: l.it.id, location_id: station.location_id, mode: 'count', qty: l.n, reason_code: 'CC-CNT', note: 'Scan-station cycle count' });
        if (station.mode === 'damage' && l.n) await POST('/api/inventory/adjust', { item_id: l.it.id, location_id: station.location_id, mode: 'delta', qty: -l.n, reason_code: station.reason || 'DMG-WH', note: 'Scan station' });
        if (station.mode === 'transfer' && l.n) await POST('/api/inventory/transfer', { item_id: l.it.id, from_id: station.location_id, to_id: station.to_id, qty: l.n, note: 'Scan-station transfer' });
      }
      toast(`Posted ${station.lines.length} line(s)`, 'ok'); station.lines = []; render();
    } catch (e) { errToast(e); }
  });
}
function wireStation(view) {
  on(view, '[data-mode]', 'click', (e, t) => { station.mode = t.dataset.mode; station.lines = []; render(); });
  const sl = $('[data-sl]', view); if (sl) sl.addEventListener('change', () => { station.location_id = Number(sl.value); station.lines = []; render(); });
  const st = $('[data-st]', view); if (st) st.addEventListener('change', () => { station.to_id = Number(st.value); });
  const sr = $('[data-sr]', view); if (sr) sr.addEventListener('change', () => { station.reason = sr.value; });
  const si = $('[data-si]', view); if (si) si.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = si.value.trim(); si.value = ''; if (v) stationScan(v); } });
  const cam = $('[data-cam]', view); if (cam) cam.addEventListener('click', () => openScanner({ title: 'Scan items', continuous: true, onCode: stationScan }));
  wireLines(view);
  const pl = $('[data-polist]', view);
  if (pl) GET('/api/pos').then(rows => {
    const openPOs = rows.filter(p => ['Order Sent', 'Partially Received'].includes(p.status));
    pl.innerHTML = String(html`<table class="t compact"><tbody>${openPOs.map(p => html`<tr class="click" data-rpo="${p.id}"><td class="strong">${p.number}</td><td>${p.supplier_name}</td><td class="small">exp. ${dateShort(p.expected_date)} ${p.late ? badge('late', 'b-red') : ''}</td></tr>`)}</tbody></table>`);
    on(pl, '[data-rpo]', 'click', async (e, t) => receiveDialog(await GET(`/api/pos/${t.dataset.rpo}`), render));
  });
}

// =============== ITEMS & BARCODES ===============
const sel = new Set();
const Items = {
  title: 'Items',
  async render(view, params) {
    setScanHandler(code => GET(`/api/items/lookup?code=${encodeURIComponent(code)}`).then(it => open.item(it.id)).catch(errToast));
    const tab = params.tab || 'items';
    const items = await allItems(true);
    const head = pageHead('Item master', 'Items & Barcodes', `${items.length} SKUs. Every item carries a UPC barcode — print labels, stick them on pieces, and scan them anywhere in the system.`,
      html`<button class="btn ghost" data-labels>${icon('print')} Print labels${sel.size ? ` (${sel.size})` : ' (all)'}</button><button class="btn" data-new>${icon('plus')} Add product</button>`);
    const t = tabs('#/staff/items', tab, [['items', 'Items'], ['boms', 'Bills of material']]);
    if (tab === 'boms') {
      const boms = await GET('/api/boms');
      return html`${head}${t}<div class="grid g2">${boms.map(b => html`<div class="card"><div class="card-head"><div><div class="caps">${b.sku} · parent · LT ${b.lead_time_days}d</div><h3>${link('item', b.id, b.name)}</h3></div>${isManager() ? html`<div class="actions"><button class="btn ghost sm" data-bom="${b.id}">Edit BOM</button></div>` : ''}</div>
        <table class="t compact"><thead><tr><th>Component</th><th class="num">Qty per</th><th class="num">LT</th><th class="num">Cost</th></tr></thead><tbody>${b.components.map(c => html`<tr><td>${link('item', c.component_id, c.name)}</td><td class="num">${qty(c.qty_per)} ${c.uom}</td><td class="num">${c.lead_time_days}d</td><td class="num">${money(c.qty_per * c.avg_cost)}</td></tr>`)}</tbody>
        <tfoot><tr><td colspan="3">Rolled-up cost · price ${money0(b.price)}</td><td class="num">${money(b.rolled_cost)}</td></tr></tfoot></table></div>`)}</div>`;
    }
    const q = (params.q || '').toLowerCase(), cat = params.cat || '';
    const rows = items.filter(i => (!cat || i.category === cat) && (!q || (i.name + i.sku + i.barcode + (i.supplier_name || '')).toLowerCase().includes(q)));
    return html`${head}${t}<div class="inline" style="margin-bottom:16px"><select data-cat style="width:auto"><option value="">All categories</option>${[...new Set(items.map(r => r.category))].map(c => html`<option value="${c}" ${c === cat ? 'selected' : ''}>${c}</option>`)}</select>
      <form data-s><input name="q" placeholder="Search name, SKU, barcode, vendor…" value="${params.q || ''}" style="width:280px" data-scan-target></form><span class="muted small" style="margin-left:auto">${rows.length} shown</span></div>
      <div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th><input type="checkbox" data-all></th><th>Item</th><th>Category</th><th>Type</th><th>Supplier</th><th>Barcode</th><th class="num">On hand</th><th class="num">ROP</th><th class="num">LT</th><th class="num">Avg cost</th><th class="num">Price</th></tr></thead><tbody>
      ${rows.map(i => html`<tr class="click"><td><input type="checkbox" data-sel="${i.id}" ${sel.has(i.id) ? 'checked' : ''}></td><td data-open="item:${i.id}">${itemCell(i)}</td><td>${i.category}</td><td>${i.bom_lines ? badge('Kit / built', 'b-brass') : i.kind === 'component' ? badge('Component', 'b-blue') : badge('Merch', '')}</td>
        <td class="small">${i.supplier_name || 'Workroom'}</td><td class="mono small">${i.barcode}</td><td class="num" style="${i.on_hand <= i.reorder_point ? 'color:var(--rust)' : ''}">${qty(i.on_hand)} ${i.uom}</td><td class="num">${i.reorder_point}</td><td class="num">${i.lead_time_days}d</td><td class="num">${money(i.avg_cost)}</td><td class="num">${i.sellable ? money(i.price) : '—'}</td></tr>`)}</tbody></table></div></div>`;
  },
  after(view, params) {
    $('[data-new]', view).addEventListener('click', () => editItem(null, it => { render(); open.item(it.id); }));
    $('[data-labels]', view).addEventListener('click', async () => {
      const items = (await allItems()).filter(i => !sel.size || sel.has(i.id));
      printModal(`Barcode labels · ${items.length}`, html`<p class="no-print muted">Print on plain paper or adhesive sheets, cut and attach to pieces. Scan them with a USB scanner, phone or webcam.</p>${labelsHTML(items)}`);
    });
    if ((params.tab || 'items') === 'items') {
      $('[data-cat]', view).addEventListener('change', e => go(`#/staff/items?cat=${encodeURIComponent(e.target.value)}`));
      $('[data-s]', view).addEventListener('submit', e => { e.preventDefault(); go(`#/staff/items?q=${encodeURIComponent(e.target.q.value)}`); });
      on(view, '[data-sel]', 'change', (e, t) => { t.checked ? sel.add(Number(t.dataset.sel)) : sel.delete(Number(t.dataset.sel)); $('[data-labels]', view).textContent = `Print labels (${sel.size || 'all'})`; });
      $('[data-all]', view).addEventListener('change', e => { $$('[data-sel]', view).forEach(c => { c.checked = e.target.checked; e.target.checked ? sel.add(Number(c.dataset.sel)) : sel.delete(Number(c.dataset.sel)); }); });
    }
    on(view, '[data-bom]', 'click', async (e, t) => bomEditor(Number(t.dataset.bom)));
  },
};
async function bomEditor(pid) {
  const [boms, items] = await Promise.all([GET('/api/boms'), allItems()]);
  const b = boms.find(x => x.id === pid);
  const rows = b.components.map(c => ({ component_id: c.component_id, qty_per: c.qty_per }));
  const m = modal({ title: `Bill of materials · ${b.name}`, size: 'wide', body: '', foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Save BOM</button>` });
  const draw = () => m.set(html`<table class="t"><thead><tr><th>Component</th><th class="num">Qty per parent</th><th></th></tr></thead><tbody>${rows.map((r, i) => html`<tr><td><select data-c="${i}">${items.filter(x => x.id !== pid).map(x => html`<option value="${x.id}" ${x.id === r.component_id ? 'selected' : ''}>${x.sku} · ${x.name}</option>`)}</select></td><td class="num"><input type="number" step="any" min="0" value="${r.qty_per}" data-q="${i}" style="width:90px"></td><td><button class="icon-btn" data-rm="${i}">${icon('x')}</button></td></tr>`)}</tbody></table><button class="btn ghost sm" data-add style="margin-top:10px">${icon('plus')} Add component</button>`);
  m.el.addEventListener('click', e => { const a = e.target.closest('[data-maxq]'); if (!a) return; e.preventDefault(); w.qty_planned = Number(a.dataset.maxq); draw(); });
  m.el.addEventListener('change', e => { const t = e.target; if (t.dataset.c !== undefined) rows[t.dataset.c].component_id = Number(t.value); if (t.dataset.q !== undefined) rows[t.dataset.q].qty_per = Number(t.value); });
  m.el.addEventListener('click', e => { const t = e.target.closest('[data-rm],[data-add]'); if (!t) return; if (t.dataset.rm !== undefined) rows.splice(Number(t.dataset.rm), 1); else rows.push({ component_id: items[0].id, qty_per: 1 }); draw(); });
  draw();
  m.el.querySelector('[data-go]').addEventListener('click', async () => { try { await PUT(`/api/boms/${pid}`, { components: rows }); m.close(); toast('BOM saved', 'ok'); render(); } catch (e) { errToast(e); } });
}

// =============== PURCHASING ===============
const Purchasing = {
  title: 'Purchasing',
  async render(view, params) {
    setScanHandler(null);
    const st = params.status || '';
    const rows = await GET('/api/pos');
    if (params.new) setTimeout(() => newPO({ item: Number(params.item), qty: Number(params.qty) || 1, supplier: Number(params.supplier) || null }), 60);
    const list = rows.filter(p => !st || p.status === st);
    const owed = rows.reduce((s, p) => s + Math.max(0, p.balance), 0);
    return html`${pageHead('Supply chain', 'Purchase Orders', 'Create and send POs, receive against them (scan or type), and track Order Sent → Received → Closed. Expected dates come from each supplier’s quoted lead time; actual receipt dates are compared against them.',
      html`<button class="btn" data-new>${icon('plus')} New purchase order</button>`)}
      <div class="kpis"><div class="kpi"><div class="label">Open POs</div><div class="value">${rows.filter(p => ['Order Sent', 'Partially Received'].includes(p.status)).length}</div></div>
        <div class="kpi wine"><div class="label">Past expected date</div><div class="value">${rows.filter(p => p.late).length}</div></div>
        <div class="kpi slate"><div class="label">On order (value)</div><div class="value">${money0(rows.filter(p => ['Order Sent', 'Partially Received'].includes(p.status)).reduce((s, p) => s + p.total - (p.received_value || 0), 0))}</div></div>
        <div class="kpi sage"><div class="label">Owed to suppliers</div><div class="value">${money0(owed)}</div></div></div>
      <div class="chips" style="margin-bottom:16px">${['', 'Draft', 'Order Sent', 'Partially Received', 'Received', 'Closed', 'Cancelled'].map(s => html`<a class="chip ${st === s ? 'active' : ''}" href="#/staff/purchasing?status=${encodeURIComponent(s)}">${s || 'All'}</a>`)}</div>
      <div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th>PO</th><th>Supplier</th><th>Status</th><th>Ordered</th><th>Expected</th><th>Received</th><th class="num">Units</th><th class="num">Total</th><th class="num">Balance</th><th>Due</th></tr></thead><tbody>
      ${list.map(p => html`<tr class="click" data-open="po:${p.id}"><td class="strong">${p.number}</td><td>${p.supplier_name}</td><td>${badge(p.status)} ${p.late ? badge('Late', 'b-red') : ''}</td><td class="nowrap">${date(p.order_date)}</td><td class="nowrap">${date(p.expected_date)}</td><td class="nowrap">${p.received_date ? date(p.received_date) : '—'}</td>
        <td class="num">${qty(p.units_received)}/${qty(p.units)}</td><td class="num">${money(p.total)}</td><td class="num">${p.balance > 0.005 ? money(p.balance) : '—'}</td><td class="nowrap ${p.due_date && p.due_date < today() && p.balance > 0 ? 'strong' : ''}" style="${p.due_date && p.due_date < today() && p.balance > 0 ? 'color:var(--rust)' : ''}">${p.due_date ? date(p.due_date) : ''}</td></tr>`)}</tbody></table></div></div>`;
  },
  after(view) { $('[data-new]', view).addEventListener('click', () => newPO({})); },
};
export async function newPO({ item, qty: q = 1, supplier, lines: preset, source } = {}) {
  const [items, pol] = await Promise.all([allItems(true), GET('/api/policy')]);
  const first = item ? items.find(i => i.id === item) : null;
  const po = { supplier_id: supplier || (first && first.supplier_id) || state.meta.suppliers[0].id, location_id: 2, lines: preset || (first ? [{ item_id: first.id, qty: q, unit_cost: first.avg_cost }] : []), send: true, source: source || 'Manual' };
  const m = modal({ title: 'New purchase order', eyebrow: 'Purchasing', size: 'xwide', body: '', foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn ghost" data-draft>Save draft</button><button class="btn" data-go>Create & send</button>` });
  const draw = () => {
    const sup = state.meta.suppliers.find(s => s.id === po.supplier_id);
    const sugg = pol.filter(p => p.supplier_id === po.supplier_id && p.reorder_now && !po.lines.some(l => l.item_id === p.id));
    const total = po.lines.reduce((s, l) => s + l.qty * l.unit_cost, 0);
    m.set(html`<div class="form-grid"><label class="field"><span>Supplier</span><select data-k="supplier_id">${state.meta.suppliers.map(s => html`<option value="${s.id}" ${s.id === po.supplier_id ? 'selected' : ''}>${s.name}</option>`)}</select></label>
      <label class="field"><span>Receive into</span><select data-k="location_id">${locOptions(po.location_id)}</select></label>
      <div class="field"><span class="caps muted tiny">Terms & expected</span><div style="padding-top:8px">${sup.terms_label} · lead time ${sup.lead_time_days} days → expected <b>${date(addDays(today(), sup.lead_time_days))}</b></div></div></div>
      ${sugg.length ? html`<div class="note" style="margin-bottom:14px"><b>Below reorder point from this supplier:</b> ${sugg.map(s => html`<button class="chip" style="margin:4px" data-sug="${s.id}">${s.name} · suggest ${s.suggested_qty}</button>`)}</div>` : ''}
      <table class="t"><thead><tr><th>Item</th><th class="num">On hand</th><th class="num">ROP</th><th class="num">EOQ</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Extended</th><th></th></tr></thead><tbody>
      ${po.lines.map((l, i) => { const it = items.find(x => x.id === l.item_id); const p = pol.find(x => x.id === l.item_id) || {}; return html`<tr><td>${itemCell(it)}</td><td class="num">${qty(p.on_hand)}</td><td class="num">${p.reorder_point}</td><td class="num">${p.eoq}</td><td class="num"><input type="number" min="1" step="any" value="${l.qty}" data-lq="${i}" style="width:80px" class="input-sm"></td><td class="num"><input type="number" step="0.01" value="${l.unit_cost}" data-lc="${i}" style="width:100px" class="input-sm"></td><td class="num">${money(l.qty * l.unit_cost)}</td><td><button class="icon-btn" data-rm="${i}">${icon('x')}</button></td></tr>`; })}</tbody>
      <tfoot><tr><td colspan="6">Total</td><td class="num">${money(total)}</td><td></td></tr></tfoot></table><button class="btn ghost sm" style="margin-top:10px" data-add>${icon('plus')} Add item</button>`);
  };
  m.el.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.k) { po[t.dataset.k] = Number(t.value); draw(); }
    if (t.dataset.lq !== undefined) { po.lines[t.dataset.lq].qty = Number(t.value); draw(); }
    if (t.dataset.lc !== undefined) { po.lines[t.dataset.lc].unit_cost = Number(t.value); draw(); }
  });
  m.el.addEventListener('click', e => {
    const t = e.target.closest('[data-rm],[data-add],[data-sug]'); if (!t) return;
    if (t.dataset.rm !== undefined) { po.lines.splice(Number(t.dataset.rm), 1); draw(); }
    if (t.dataset.sug) { const p = pol.find(x => x.id === Number(t.dataset.sug)); po.lines.push({ item_id: p.id, qty: p.suggested_qty, unit_cost: p.avg_cost }); draw(); }
    if (t.hasAttribute('data-add')) pickItem({ title: 'Add to PO', filter: i => !i.bom_lines, onPick: it => { po.lines.push({ item_id: it.id, qty: (pol.find(x => x.id === it.id) || {}).eoq || 1, unit_cost: it.avg_cost }); draw(); } });
  });
  draw();
  const submit = async send => { try { const r = await POST('/api/pos', { ...po, send }); m.close(); toast(`${r.number} ${send ? 'sent to ' + r.supplier_name : 'saved as draft'}`, 'ok'); open.po(r.id); render(); } catch (e) { errToast(e); } };
  m.el.querySelector('[data-go]').addEventListener('click', () => submit(true));
  m.el.querySelector('[data-draft]').addEventListener('click', () => submit(false));
}

// =============== SUPPLIERS & SCORECARDS ===============
const Suppliers = {
  title: 'Suppliers',
  async render(view, params) {
    setScanHandler(null);
    const [cards, sups] = await Promise.all([GET('/api/scorecards'), GET('/api/suppliers')]);
    const col = v => v === 'Keep' ? 'var(--sage)' : v === 'Watch' ? 'var(--amber)' : v === 'Replace' ? 'var(--rust)' : 'var(--muted)';
    const bar = (v, good = .9, ok = .8) => html`<div class="bar ${v >= good ? 'green' : v >= ok ? 'amber' : 'red'}"><i style="width:${Math.round((v || 0) * 100)}%"></i></div>`;
    if (params.focus) setTimeout(() => { const el = document.querySelector(`[data-card="${params.focus}"]`); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.style.outline = '2px solid var(--brass)'; } }, 80);
    return html`${pageHead('Supply chain', 'Suppliers & Scorecards', html`Every measure is computed from purchase-order history (not typed in): on-time delivery, actual vs quoted lead time, fill rate and payables. <b>Score = 40% on-time + 30% fill rate + 30% lead-time accuracy.</b>`,
      html`<button class="btn" data-new>${icon('plus')} Add supplier</button>`)}
      <div class="grid g2">${cards.map(c => { const s = sups.find(x => x.id === c.id); return html`<div class="card" data-card="${c.id}"><div class="card-head"><div><div class="caps">${c.terms_label} · ${c.po_count} POs · ${s.items} items</div><h3>${c.name}</h3><div class="muted small">${c.contact_name} · ${c.email} · ${c.phone}</div></div>
        <div class="actions" style="text-align:right"><div class="score" style="color:${col(c.verdict)}">${c.score ?? '—'}</div>${badge(c.verdict)}</div></div>
        <table class="t compact"><tbody>
          <tr><td>On-time delivery</td><td style="width:40%">${bar(c.on_time_rate)}</td><td class="num strong">${pct(c.on_time_rate, 0)}</td><td class="num muted small">${c.evaluated} POs</td></tr>
          <tr><td>Fill rate (received ÷ ordered)</td><td>${bar(c.fill_rate, .97, .92)}</td><td class="num strong">${pct(c.fill_rate, 1)}</td><td class="num muted small">${qty(c.units_received)}/${qty(c.units_ordered)}</td></tr>
          <tr><td>Avg actual lead time vs quoted</td><td>${bar(c.avg_actual_lead_days ? Math.min(1, c.quoted_lead_days / c.avg_actual_lead_days) : 0, .95, .85)}</td><td class="num strong">${c.avg_actual_lead_days ?? '—'}d</td><td class="num muted small">quoted ${c.quoted_lead_days}d ${c.lead_time_variance > 0 ? html`<span style="color:var(--rust)">+${c.lead_time_variance}</span>` : ''}</td></tr>
          <tr><td>Amount owed</td><td colspan="2" class="num strong">${money(c.owed)}${c.overdue ? html` <span class="badge b-red">${money0(c.overdue)} overdue</span>` : ''}</td><td class="num muted small">${c.next_due ? `next due ${dateShort(c.next_due.date)}` : 'nothing due'}</td></tr>
          <tr><td>Paid on time (our payments)</td><td colspan="2" class="num">${pct(c.paid_on_time_rate, 0)}</td><td class="num muted small">spend ${money0(c.spend)}</td></tr></tbody></table>
        <div class="inline" style="margin-top:12px"><button class="btn ghost sm" data-hist="${c.id}">PO history</button><button class="btn ghost sm" data-edit="${c.id}">Edit supplier</button><button class="btn ghost sm" data-po="${c.id}">New PO</button></div></div>`; })}</div>`;
  },
  after(view) {
    $('[data-new]', view).addEventListener('click', () => supplierForm({}));
    on(view, '[data-edit]', 'click', async (e, t) => supplierForm((await GET('/api/suppliers')).find(s => s.id === Number(t.dataset.edit))));
    on(view, '[data-po]', 'click', (e, t) => newPO({ supplier: Number(t.dataset.po) }));
    on(view, '[data-hist]', 'click', async (e, t) => {
      const [c] = (await GET('/api/scorecards')).filter(x => x.id === Number(t.dataset.hist));
      const pos = (await GET('/api/pos')).filter(p => p.supplier_id === c.id);
      drawer({ eyebrow: 'Supplier history', title: c.name, wide: true, body: html`<p class="muted">Lead-time and on-time results per completed PO (expected date = order date + quoted ${c.quoted_lead_days} days).</p><table class="t"><thead><tr><th>PO</th><th>Ordered</th><th>Expected</th><th>Delivered</th><th class="num">Actual LT</th><th>On time</th></tr></thead><tbody>
        ${c.history.slice().reverse().map(h => html`<tr><td>${h.number}</td><td>${date(h.order_date)}</td><td>${date(h.expected)}</td><td>${h.delivered ? date(h.delivered) : html`<span style="color:var(--rust)">not yet</span>`}</td><td class="num">${h.actual_lt ?? '—'}</td><td>${h.on_time ? badge('On time', 'b-green') : badge('Late', 'b-red')}</td></tr>`)}</tbody></table>
        <h4 style="margin-top:18px">All purchase orders</h4><table class="t compact"><tbody>${pos.map(p => html`<tr class="click" data-open="po:${p.id}"><td>${p.number}</td><td>${badge(p.status)}</td><td>${date(p.order_date)}</td><td class="num">${money(p.total)}</td><td class="num">${p.balance > 0 ? money(p.balance) + ' owed' : ''}</td></tr>`)}</tbody></table>` });
    });
  },
};
function supplierForm(s) {
  const m = modal({ title: s.id ? `Edit ${s.name}` : 'Add supplier', size: 'wide', body: html`<form data-f class="form-grid"><label class="field" style="grid-column:1/-1"><span>Company</span><input name="name" value="${s.name || ''}" required></label><label class="field"><span>Contact</span><input name="contact_name" value="${s.contact_name || ''}"></label><label class="field"><span>Email</span><input name="email" value="${s.email || ''}"></label><label class="field"><span>Phone</span><input name="phone" value="${s.phone || ''}"></label><label class="field"><span>Website</span><input name="website" value="${s.website || ''}"></label>
    <label class="field" style="grid-column:1/-1"><span>Address</span><input name="address" value="${s.address || ''}"></label><label class="field"><span>Quoted lead time (days)</span><input name="lead_time_days" type="number" value="${s.lead_time_days || 14}" required></label><label class="field"><span>Payment terms (days)</span><input name="payment_terms_days" type="number" value="${s.payment_terms_days || 30}" required></label><label class="field"><span>Terms label</span><input name="terms_label" value="${s.terms_label || ''}" placeholder="Net 30"></label></form>`, foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Save</button>` });
  m.el.querySelector('[data-go]').addEventListener('click', async () => { const f = m.el.querySelector('[data-f]'); if (!f.reportValidity()) return; const b = formData(f); b.lead_time_days = Number(b.lead_time_days); b.payment_terms_days = Number(b.payment_terms_days); if (!b.terms_label) b.terms_label = `Net ${b.payment_terms_days}`; try { s.id ? await PUT(`/api/suppliers/${s.id}`, b) : await POST('/api/suppliers', b); const { reloadMeta } = await import('../core.js'); await reloadMeta(); m.close(); toast('Supplier saved', 'ok'); render(); } catch (e) { errToast(e); } });
}

// =============== PRODUCTION ===============
const Production = {
  title: 'Production',
  async render(view, params) {
    setScanHandler(null);
    const tab = params.tab || 'orders';
    if (params.new) setTimeout(() => newWO(Number(params.item), Number(params.qty) || 1), 60);
    const head = pageHead('Workroom & kitting', 'Production Orders', 'Build custom upholstery and drapery in the Lindon workroom and assemble styling kits. Starting an order issues components per the BOM; completing it receives finished goods at rolled-up cost and records scrap and rework with reason codes.',
      html`<button class="btn" data-new>${icon('plus')} New work order</button>`);
    const t = tabs('#/staff/production', tab, [['orders', 'Work orders'], ['report', 'Production & quality report']]);
    if (tab === 'report') {
      const { from, to, bar } = rangeBar(params, { def: '90d' });
      const r = await GET(`/api/production/report?from=${from}&to=${to}`);
      const k = r.metrics;
      Production._r = r;
      return html`${head}${t}${bar}<div class="kpis">
        <div class="kpi sage"><div class="label">First-pass yield</div><div class="value">${pct(k.first_pass_yield)}</div><div class="delta">(good − reworked) ÷ started</div></div>
        <div class="kpi wine"><div class="label">Scrap rate</div><div class="value">${pct(k.scrap_rate)}</div><div class="delta">${k.units_scrapped} units · ${money0(k.scrap_cost)}</div></div>
        <div class="kpi"><div class="label">Rework rate</div><div class="value">${pct(k.rework_rate)}</div><div class="delta">${k.units_reworked} units reworked</div></div>
        <div class="kpi slate"><div class="label">Avg cycle time</div><div class="value">${k.avg_cycle_hours ?? '—'}h</div><div class="delta">start → finish</div></div>
        <div class="kpi"><div class="label">On-time completion</div><div class="value">${pct(k.on_time_rate, 0)}</div><div class="delta">finished by due date</div></div>
        <div class="kpi sage"><div class="label">Throughput</div><div class="value">${k.throughput_per_week}</div><div class="delta">good units / week · ${k.orders_completed} orders</div></div></div>
        <div class="grid g2" style="margin-bottom:22px"><div class="card"><h3>Yield by item</h3><div class="chart-box sm"><canvas data-c1></canvas></div></div><div class="card"><h3>Scrap & rework by reason code</h3>
          <table class="t compact"><thead><tr><th>Code</th><th>Reason</th><th>Type</th><th class="num">Units</th><th class="num">Cost</th></tr></thead><tbody>${r.reasons.map(x => html`<tr><td class="mono">${x.code}</td><td>${x.label}</td><td>${badge(x.type, x.type === 'Scrap' ? 'b-red' : 'b-amber')}</td><td class="num">${x.qty}</td><td class="num">${money(x.cost)}</td></tr>`)}</tbody></table></div></div>
        <div class="card flat"><div class="card-head"><h3>Completed orders ${date(from)} – ${date(to)}</h3><div class="actions"><button class="btn ghost sm" data-csv>${icon('download')} CSV</button></div></div><div class="table-wrap"><table class="t compact"><thead><tr><th>WO</th><th>Item</th><th>Started</th><th>Finished</th><th class="num">Hours</th><th class="num">Started</th><th class="num">Good</th><th class="num">Scrap</th><th class="num">Rework</th><th>Reason</th><th class="num">Unit cost</th><th>Due</th></tr></thead><tbody>
        ${r.orders.map(o => html`<tr class="click" data-open="wo:${o.id}"><td>${o.number}</td><td>${o.item_name}</td><td class="nowrap small">${dt(o.start_time)}</td><td class="nowrap small">${dt(o.finish_time)}</td><td class="num">${((new Date(o.finish_time.replace(' ', 'T')) - new Date(o.start_time.replace(' ', 'T'))) / 3600000).toFixed(1)}</td><td class="num">${o.qty_started}</td><td class="num">${o.qty_good}</td><td class="num" style="${o.qty_scrapped ? 'color:var(--rust)' : ''}">${o.qty_scrapped}</td><td class="num">${o.qty_reworked}</td><td class="small">${o.scrap_reason || ''} ${o.rework_reason || ''}</td><td class="num">${money(o.unit_cost)}</td><td>${o.finish_time.slice(0, 10) <= o.due_date ? badge('On time', 'b-green') : badge('Late', 'b-red')}</td></tr>`)}</tbody></table></div></div>`;
    }
    const rows = await GET('/api/production');
    const st = params.status || '';
    return html`${head}${t}<div class="chips" style="margin-bottom:16px">${['', 'Planned', 'In Progress', 'Completed', 'Cancelled'].map(s => html`<a class="chip ${st === s ? 'active' : ''}" href="#/staff/production?status=${encodeURIComponent(s)}">${s || 'All'}</a>`)}</div>
      <div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th>Order</th><th>Item</th><th>Status</th><th>Loc</th><th class="num">Planned</th><th class="num">Good</th><th class="num">Scrap</th><th>Start</th><th>Finish</th><th>Due</th><th class="num">Unit cost</th></tr></thead><tbody>
      ${rows.filter(w => !st || w.status === st).map(w => html`<tr class="click" data-open="wo:${w.id}"><td class="strong">${w.number}</td><td>${w.item_name}</td><td>${badge(w.status)}</td><td>${w.location_code}</td><td class="num">${qty(w.qty_planned)}</td><td class="num">${qty(w.qty_good)}</td><td class="num">${qty(w.qty_scrapped)}</td><td class="nowrap small">${dt(w.start_time)}</td><td class="nowrap small">${dt(w.finish_time)}</td><td class="nowrap">${date(w.due_date)}</td><td class="num">${w.unit_cost ? money(w.unit_cost) : '—'}</td></tr>`)}</tbody></table></div></div>`;
  },
  after(view, params) {
    $('[data-new]', view).addEventListener('click', () => newWO());
    if ((params.tab || 'orders') === 'report') {
      wireRange(view, params, '#/staff/production');
      const r = Production._r;
      chart($('[data-c1]', view), { type: 'bar', data: { labels: r.by_item.map(b => b.name.replace(/ (Collection|Styling Kit|Custom )/, ' ')), datasets: [{ label: 'Good', data: r.by_item.map(b => b.good), backgroundColor: PALETTE[2] }, { label: 'Scrapped', data: r.by_item.map(b => b.scrapped), backgroundColor: PALETTE[0] }] }, options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true } } } });
      $('[data-csv]', view).addEventListener('click', () => csv('production-report.csv', r.orders, [{ label: 'WO', key: 'number' }, { label: 'Item', key: 'item_name' }, { label: 'Start', key: 'start_time' }, { label: 'Finish', key: 'finish_time' }, { label: 'Started', key: 'qty_started' }, { label: 'Good', key: 'qty_good' }, { label: 'Scrapped', key: 'qty_scrapped' }, { label: 'Reworked', key: 'qty_reworked' }, { label: 'Scrap reason', key: 'scrap_reason' }, { label: 'Unit cost', key: 'unit_cost' }]));
    }
  },
};
async function newWO(itemId, q = 1) {
  const boms = await GET('/api/boms');
  const w = { item_id: itemId && boms.find(b => b.id === itemId) ? itemId : boms[0].id, qty_planned: q, location_id: 2, due_date: '' };
  const m = modal({ title: 'New work order', eyebrow: 'Production', size: 'wide', body: '', foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn ghost" data-plan>Create (planned)</button><button class="btn" data-go>Create & start now</button>` });
  const draw = async () => {
    const b = boms.find(x => x.id === w.item_id);
    if (!w.due_date) w.due_date = addDays(today(), b.lead_time_days);
    const inv = await Promise.all(b.components.map(c => GET(`/api/items/${c.component_id}`)));
    const ohs = b.components.map((c, i) => (inv[i].inventory.find(r => r.location_id === w.location_id) || {}).qty || 0);
    w._max = Math.min(...b.components.map((c, i) => Math.floor((ohs[i] + 1e-9) / c.qty_per)));
    w._short = b.components.map((c, i) => ({ name: c.name, need: c.qty_per * w.qty_planned, oh: ohs[i] })).filter(x => x.oh + 1e-9 < x.need);
    const go = m.el.querySelector('[data-go]'); if (go) { go.disabled = w._short.length > 0; go.title = w._short.length ? 'Not enough components at this location to start now' : ''; }
    m.set(html`<div class="form-grid"><label class="field"><span>Item to build</span><select data-k="item_id">${boms.map(x => html`<option value="${x.id}" ${x.id === w.item_id ? 'selected' : ''}>${x.name}</option>`)}</select></label><label class="field"><span>Quantity</span><input type="number" min="1" data-k="qty_planned" value="${w.qty_planned}"></label>
      <label class="field"><span>Workroom location</span><select data-k="location_id">${locOptions(w.location_id)}</select></label><label class="field"><span>Due date</span><input type="date" data-k="due_date" value="${w.due_date}"></label></div>
      <table class="t"><thead><tr><th>Component</th><th class="num">Per unit</th><th class="num">Required</th><th class="num">On hand here</th><th></th></tr></thead><tbody>${b.components.map((c, i) => { const oh = (inv[i].inventory.find(r => r.location_id === w.location_id) || {}).qty || 0; const need = c.qty_per * w.qty_planned; return html`<tr><td>${c.name}</td><td class="num">${qty(c.qty_per)} ${c.uom}</td><td class="num">${qty(need)}</td><td class="num">${qty(oh)}</td><td>${oh >= need ? badge('OK', 'b-green') : badge(`Short ${qty(need - oh)}`, 'b-red')}</td></tr>`; })}</tbody>
      <tfoot><tr><td colspan="2">Rolled-up cost per unit</td><td colspan="3" class="num">${money(b.rolled_cost)} × ${w.qty_planned} = ${money(b.rolled_cost * w.qty_planned)}</td></tr></tfoot></table>
      <p class="small ${w._short.length ? '' : 'muted'}" style="margin-top:10px">${w._short.length ? html`<b>Can’t start ${qty(w.qty_planned)} here.</b> Components on hand at this location cover <b>${qty(w._max)}</b> unit${w._max === 1 ? '' : 's'}. ${w._max > 0 ? html`<a href="#" data-maxq="${w._max}">Use ${qty(w._max)}</a> · ` : ''}Or create it as planned and let MRP / Purchasing cover the shortfall.` : html`Enough components on hand to start now (up to ${qty(w._max)} unit${w._max === 1 ? '' : 's'}).`}</p>`);
  };
  m.el.addEventListener('change', e => { const t = e.target; if (!t.dataset.k) return; w[t.dataset.k] = t.dataset.k === 'due_date' ? t.value : Number(t.value); if (t.dataset.k === 'item_id') w.due_date = ''; draw(); });
  draw();
  const submit = async start => {
    if (start && w._short && w._short.length) { errToast(new Error(`Not enough components to start ${w.qty_planned}: ` + w._short.map(x => `${x.name} (have ${qty(x.oh)}, need ${qty(x.need)})`).join('; '))); return; }
    try { const r = await POST('/api/production', { item_id: w.item_id, qty_planned: w.qty_planned, location_id: w.location_id, due_date: w.due_date }); if (start) await POST(`/api/production/${r.id}/start`, { qty_started: w.qty_planned }); m.close(); toast(`${r.number} ${start ? 'started — components issued' : 'planned'}`, 'ok'); open.wo(r.id); render(); } catch (e) { errToast(e); }
  };
  m.el.querySelector('[data-go]').addEventListener('click', () => submit(true));
  m.el.querySelector('[data-plan]').addEventListener('click', () => submit(false));
}

export function registerOps() {
  route(/^#\/staff\/inventory$/, Inventory, { layout: 'staff', nav: '#/staff/inventory', roles: STAFF });
  route(/^#\/staff\/items$/, Items, { layout: 'staff', nav: '#/staff/items', roles: STAFF });
  route(/^#\/staff\/purchasing$/, Purchasing, { layout: 'staff', nav: '#/staff/purchasing', roles: STAFF });
  route(/^#\/staff\/suppliers$/, Suppliers, { layout: 'staff', nav: '#/staff/suppliers', roles: STAFF });
  route(/^#\/staff\/production$/, Production, { layout: 'staff', nav: '#/staff/production', roles: STAFF });
}
