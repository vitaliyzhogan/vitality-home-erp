import { state, GET, POST, PUT, html, raw, money, money0, qty, pct, date, dateShort, badge, toast, errToast, modal, drawer, open, link, icon, $, $$, on, itemCell, route, go, render, chart, PALETTE, setScanHandler, isManager, today, addDays, csv, reloadMeta } from '../core.js';
import { pageHead } from './common.js';
import { newPO } from './ops.js';

const STAFF = ['manager', 'associate'];

// =============== MRP ===============
let mrpData = null;
const MRP = {
  title: 'MRP',
  async render(view, params) {
    setScanHandler(null);
    const weeks = Number(params.weeks || 4), net = params.net !== '0', all = params.all === '1';
    const r = mrpData = await GET(`/api/mrp?weeks=${weeks}&net=${net ? 1 : 0}`);
    const active = x => all || x.gross.some(v => v) || x.scheduled.some(v => v) || x.planned.length;
    const comps = r.components.filter(active), parents = r.parents.filter(active);
    const late = r.suggestions.filter(s => s.late);
    return html`${pageHead('Material requirements planning', 'MRP', html`Parent quantities on confirmed sales orders are multiplied through each bill of materials, netted against on-hand stock and open purchase orders, and offset by lead time to produce what to order and when. Weekly buckets starting ${date(r.week1)}.`,
      html`<button class="btn ghost" data-csv>${icon('download')} CSV</button>${r.suggestions.some(s => s.level === 1) ? html`<button class="btn" data-allpo>Create all suggested POs</button>` : ''}`)}
      <div class="grid g4" style="margin-bottom:22px">
        <div class="card flat"><div class="caps" style="color:var(--brass)">Step 1 · Demand</div><p class="small" style="margin:6px 0 0">Gross requirements for parents come from open sales orders (status <b>Order Placed</b>), bucketed by requested date.</p></div>
        <div class="card flat"><div class="caps" style="color:var(--brass)">Step 2 · Net & explode</div><p class="small" style="margin:6px 0 0">Parent net requirement = gross − on hand − scheduled work orders. Planned releases × BOM qty-per = component gross requirements.</p></div>
        <div class="card flat"><div class="caps" style="color:var(--brass)">Step 3 · Net components</div><p class="small" style="margin:6px 0 0">Subtract component on-hand and open PO quantities (scheduled receipts, by expected date). Lot size Q rounds up.</p></div>
        <div class="card flat"><div class="caps" style="color:var(--brass)">Step 4 · Offset</div><p class="small" style="margin:6px 0 0">Order-by date = requirement date − lead time. If that date has passed the order is <b style="color:var(--rust)">late — expedite</b>.</p></div></div>
      <div class="inline" style="margin-bottom:18px"><span class="caps muted tiny">Horizon</span>${[4, 6, 8].map(w => html`<a class="chip ${weeks === w ? 'active' : ''}" href="#/staff/mrp?weeks=${w}&net=${net ? 1 : 0}&all=${all ? 1 : 0}">${w} weeks</a>`)}
        <label class="chip" style="display:inline-flex;gap:6px;align-items:center;margin-left:10px"><input type="checkbox" data-net ${net ? 'checked' : ''}> Net parent on-hand & scheduled work orders</label>
        <label class="chip" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-all ${all ? 'checked' : ''}> Show items with no activity</label></div>
      <div class="card" style="margin-bottom:26px"><div class="card-head"><div><div class="caps">Planned order releases</div><h3>Action messages · ${r.suggestions.length}</h3></div>${late.length ? html`<span class="badge b-red">${late.length} late</span>` : ''}</div>
        ${r.suggestions.length ? html`<div class="table-wrap"><table class="t"><thead><tr><th>Item</th><th>Action</th><th>Source</th><th class="num">Qty</th><th>Needed</th><th>Order by</th><th>Release</th><th class="num">Est. cost</th><th></th></tr></thead><tbody>
        ${r.suggestions.map(s => html`<tr><td>${link('item', s.item_id, s.name)}<div class="tiny muted">${s.sku} · level ${s.level}</div></td><td>${badge(s.action, s.level ? 'b-blue' : 'b-brass')}</td><td class="small">${s.supplier || 'Lindon workroom'}</td><td class="num strong">${qty(s.qty)} ${s.uom}</td><td class="nowrap">${date(s.need_date)}</td>
          <td class="nowrap ${s.late ? 'strong' : ''}" style="${s.late ? 'color:var(--rust)' : ''}">${date(s.order_by)}${s.late ? html` <span class="badge b-red">late</span>` : ''}</td><td>${s.release_bucket}</td><td class="num">${money(s.est_cost)}</td>
          <td><button class="btn sm" data-act='${JSON.stringify({ id: s.item_id, qty: s.qty, level: s.level, supplier: s.supplier_id, due: s.need_date })}'>${s.level ? 'Create PO' : 'Create WO'}</button></td></tr>`)}</tbody></table></div>` : html`<p class="muted">No planned orders needed in this horizon — on-hand and scheduled receipts cover all requirements.</p>`}
        ${(() => { const ex = [...r.parents, ...r.components].flatMap(x => (x.expedite || []).map(e => ({ ...e, sku: x.sku, name: x.name, id: x.id }))); return ex.length ? html`<div class="mrp-exp"><div class="caps" style="color:var(--rust)">Already ordered — expedite</div>
          <p class="tiny muted" style="margin:4px 0 8px">These needs are covered by an order you already placed, but it is due later than needed. Ask the supplier or workroom to deliver sooner.</p>
          <ul>${ex.map(e => html`<li><b>${e.ref}</b> · ${link('item', e.id, e.name)} · ${qty(e.qty)} · <span class="muted">needed</span> ${date(e.need_date)}</li>`)}</ul></div>` : ''; })()}</div>
      <div class="legend" style="margin-bottom:14px"><span><i style="background:#f4e7d2"></i>Planned order (receipt / release)</span><span><i style="background:var(--rust-bg)"></i>Release is past due — expedite</span><span>LT = lead time (weeks, rounded up from days) · Q = lot size (L4L = lot-for-lot)</span></div>
      <h2 style="margin-top:10px">Level 0 · Parent items</h2><p class="muted small">Workroom builds and styling kits — demand comes from customer orders.</p>
      ${parents.map(p => grid(p, r))}
      <h2 style="margin-top:34px">Level 1 · Components</h2><p class="muted small">Dependent demand exploded from parent planned releases (and firm planned work orders).</p>
      ${comps.map(c => grid(c, r))}`;
  },
  after(view, params) {
    const nav = (k, v) => { const p = new URLSearchParams(params); p.set(k, v); go(`#/staff/mrp?${p}`); };
    $('[data-net]', view).addEventListener('change', e => nav('net', e.target.checked ? 1 : 0));
    $('[data-all]', view).addEventListener('change', e => nav('all', e.target.checked ? 1 : 0));
    on(view, '[data-peg]', 'click', (e, t) => { const el = view.querySelector(`[data-pegbox="${t.dataset.peg}"]`); el.classList.toggle('hidden'); });
    on(view, '[data-act]', 'click', async (e, t) => {
      if (t.disabled || document.querySelector('.overlay')) return; // one action at a time — no double clicks, no stacked dialogs
      const a = JSON.parse(t.dataset.act);
      t.disabled = true;
      try {
        if (a.level) await newPO({ item: a.id, qty: a.qty, supplier: a.supplier, source: 'MRP' });
        else { const w = await POST('/api/production', { item_id: a.id, qty_planned: a.qty, due_date: a.due, notes: 'From MRP planned order' }); toast(`${w.number} created as a firm planned order`, 'ok'); render(); }
      } catch (err) { errToast(err); }
      finally { if (t.isConnected) t.disabled = false; }
    });
    const all = $('[data-allpo]', view);
    if (all) all.addEventListener('click', async () => {
      const bySup = {};
      for (const s of mrpData.suggestions.filter(x => x.level === 1)) (bySup[s.supplier_id] = bySup[s.supplier_id] || []).push(s);
      try {
        const made = [];
        for (const [sup, list] of Object.entries(bySup)) { const items = await GET('/api/items'); const po = await POST('/api/pos', { supplier_id: Number(sup), source: 'MRP', lines: list.map(s => ({ item_id: s.item_id, qty: s.qty, unit_cost: (items.find(i => i.id === s.item_id) || {}).avg_cost })) }); made.push(po.number); }
        toast(`Created ${made.join(', ')}`, 'ok'); render();
      } catch (err) { errToast(err); }
    });
    $('[data-csv]', view).addEventListener('click', () => {
      const rows = [];
      for (const x of [...mrpData.parents, ...mrpData.components]) for (const [lab, key] of [['Gross requirements', 'gross'], ['Scheduled receipts', 'scheduled'], ['Projected on hand', 'projected'], ['Net requirements', 'net'], ['Planned order receipts', 'planned_receipts'], ['Planned order releases', 'planned_releases']]) rows.push({ sku: x.sku, name: x.name, LT: x.lt_weeks, Q: x.lot_size || 'L4L', row: lab, ...Object.fromEntries(mrpData.buckets.map((b, i) => [b.label, x[key][i]])) });
      csv('mrp.csv', rows, [{ label: 'SKU', key: 'sku' }, { label: 'Item', key: 'name' }, { label: 'LT (wks)', key: 'LT' }, { label: 'Q', key: 'Q' }, { label: 'Row', key: 'row' }, ...mrpData.buckets.map(b => ({ label: b.label, key: b.label }))]);
    });
  },
};
function grid(x, r) {
  const n = r.buckets.length;
  const cell = (v, cls = '') => html`<td class="${cls} ${!v ? 'zero' : ''}">${v ? qty(v) : '·'}</td>`;
  return html`<div class="mrp-card"><div class="mh"><h4>${link('item', x.id, x.name)}</h4><span class="kv">Item <b class="mono" style="font-size:13px">${x.sku}</b></span><span class="kv">LT = <b>${x.lt_weeks}</b> wk <span class="muted">(${x.lead_time_days} days)</span></span><span class="kv">Q = <b>${x.lot_size || 'L4L'}</b></span>
      <span class="kv">On hand = <b>${qty(x.on_hand)}</b></span>${x.supplier ? html`<span class="kv">Supplier: ${x.supplier}</span>` : ''}${x.parents && x.parents.length ? html`<span class="kv">Used by: ${x.parents.join(', ')}</span>` : ''}
      <button class="btn ghost sm" data-peg="${x.id}" style="margin-left:auto">Order Reservation</button></div>
    <div class="table-wrap"><table class="mrp"><thead><tr><th style="text-align:left">Period</th><th>Start</th>${r.buckets.map(b => html`<th>${b.label}<small>${b.start ? dateShort(b.start) : 'before ' + dateShort(r.week1)}</small></th>`)}</tr></thead><tbody>
      <tr><td class="rl">Gross requirements</td><td></td>${x.gross.map(v => cell(v))}</tr>
      <tr><td class="rl">Scheduled receipts</td><td></td>${x.scheduled.map(v => cell(v))}</tr>
      <tr class="key"><td class="rl">Projected on hand</td><td>${qty(x.on_hand)}</td>${x.projected.map(v => html`<td class="${v < 0 ? 'neg' : ''}">${qty(v)}</td>`)}</tr>
      <tr><td class="rl">Net requirements</td><td></td>${x.net.map(v => cell(v))}</tr>
      <tr class="key"><td class="rl">Planned order receipts</td><td></td>${x.planned_receipts.map(v => cell(v, v ? 'hl' : ''))}</tr>
      <tr class="key"><td class="rl">Planned order releases</td><td></td>${x.planned_releases.map((v, i) => html`<td class="${v ? (i === 0 ? 'late' : 'hl') : 'zero'}">${v ? qty(v) : '·'}${v && x.release_dates[i] ? html`<div style="font-size:10px;font-weight:400">by ${dateShort(x.release_dates[i])}</div>` : ''}</td>`)}</tr>
    </tbody></table></div>
    <div class="hidden" data-pegbox="${x.id}" style="padding:10px 16px;border-top:1px solid var(--line)"><div class="caps muted tiny" style="margin-bottom:6px">Where the numbers come from</div>
      ${x.pegging.length ? html`<table class="t compact"><tbody>${x.pegging.map(p => html`<tr><td>${p.ref}</td><td>${p.customer}</td><td class="num">${p.receipt ? '+' : ''}${qty(p.qty)}</td><td>${date(p.date)}</td><td>${p.bucket == null || !r.buckets[p.bucket] ? 'After horizon' : r.buckets[p.bucket].label}${p.expedite ? html` <span class="badge b-amber">Expedite</span>` : ''}</td></tr>`)}</tbody></table>` : html`<span class="muted small">No demand or receipts in the horizon.</span>`}</div></div>`;
}

// =============== INVENTORY POLICY ===============
let polRows = [];
const Policy = {
  title: 'Inventory Policy',
  async render(view, params) {
    setScanHandler(code => GET(`/api/items/lookup?code=${encodeURIComponent(code)}`).then(it => calcDrawer(it.id)).catch(errToast));
    const tab = params.tab || 'rop';
    const [rows, settings, reviews] = await Promise.all([GET('/api/policy'), isManager() ? GET('/api/settings') : Promise.resolve([]), GET('/api/policy/reviews')]);
    polRows = rows;
    const sv = k => (settings.find(s => s.key === k) || {}).value;
    const head = pageHead('Planning', 'Inventory Policy', html`Reorder points include lead-time demand plus safety stock; EOQ uses average usage from the last ${rows[0] ? rows[0].history_weeks : 26} weeks of sales and production history with editable ordering and holding costs. Periodic review orders up to a target level every R days.`);
    const t = html`<div class="tabs"><a href="#/staff/policy?tab=rop" class="${tab === 'rop' ? 'active' : ''}">Continuous review · ROP & EOQ</a><a href="#/staff/policy?tab=review" class="${tab === 'review' ? 'active' : ''}">Periodic review</a><a href="#/staff/policy?tab=formulas" class="${tab === 'formulas' ? 'active' : ''}">Formulas</a></div>`;
    const settingsCard = isManager() ? html`<div class="card" style="margin-bottom:22px"><div class="card-head"><div><div class="caps">Editable settings — change one and every number recalculates</div><h3>Cost & service parameters</h3></div><div class="actions"><button class="btn sm" data-save>Save & recalculate</button></div></div>
      <div class="form-grid" data-settings>${[['ordering_cost', 'Ordering cost S ($/PO)'], ['setup_cost', 'Workroom setup cost ($/WO)'], ['holding_cost_rate', 'Holding cost H (% of cost / yr)'], ['service_level', 'Service level (%)'], ['review_period_days', 'Review period R (days)'], ['history_days', 'History window (days)']].map(([k, l]) => html`<label class="field"><span>${l}</span><input type="number" step="any" name="${k}" value="${sv(k)}"></label>`)}</div></div>` : '';
    if (tab === 'formulas') return html`${head}${t}${formulas(rows[0])}`;
    if (tab === 'review') {
      const last = reviews[0];
      const items = rows.filter(r => r.avg_daily > 0 || r.periodic_qty > 0);
      return html`${head}${t}${settingsCard}<div class="grid g3" style="margin-bottom:22px"><div class="kpi"><div class="label">Last review</div><div class="value">${last ? dateShort(last.date) : '—'}</div><div class="delta">${last ? `${last.user_name} · ${last.pos_created} orders` : ''}</div></div>
        <div class="kpi ${last && last.next_review <= today() ? 'wine' : 'sage'}"><div class="label">Next review due</div><div class="value">${last ? dateShort(last.next_review) : 'Now'}</div><div class="delta">every ${rows[0].review_period} days</div></div><div class="kpi"><div class="label">Items to order this review</div><div class="value">${items.filter(r => r.periodic_qty > 0).length}</div></div></div>
        <div class="card"><div class="card-head"><div><div class="caps">Order-up-to policy · T = R + L</div><h3>Periodic review worksheet</h3></div>${isManager() ? html`<div class="actions"><button class="btn" data-review>Approve & create orders</button></div>` : ''}</div>
        <p class="muted small">Order-up-to level S = d·(R+L) + z·σ<sub>d</sub>·√(R+L). Suggested = S − inventory position. Adjust quantities as needed, then approve — POs are grouped by supplier and work orders are created for workroom items.</p>
        <div class="table-wrap"><table class="t compact"><thead><tr><th><input type="checkbox" data-checkall checked></th><th>Item</th><th>Supplier</th><th class="num">d / wk</th><th class="num">R+L (days)</th><th class="num">Order-up-to S</th><th class="num">Position</th><th class="num">Order qty</th><th class="num">Est. cost</th></tr></thead><tbody>
        ${items.map(r => html`<tr><td><input type="checkbox" data-rc="${r.id}" ${r.periodic_qty > 0 ? 'checked' : ''}></td><td>${link('item', r.id, r.name)}<div class="tiny muted">${r.sku}</div></td><td class="small">${r.supplier || 'Workroom'}</td><td class="num">${r.avg_weekly}</td><td class="num">${r.review_period + r.lead_time_days}</td><td class="num">${r.order_up_to}</td><td class="num">${r.inventory_position}</td><td class="num"><input type="number" min="0" value="${r.periodic_qty}" data-rq="${r.id}" style="width:76px" class="input-sm"></td><td class="num">${money0(r.periodic_qty * r.avg_cost)}</td></tr>`)}</tbody></table></div></div>
        <div class="card flat" style="margin-top:22px"><h3>Review log</h3><table class="t compact"><thead><tr><th>Date</th><th>By</th><th class="num">Items reviewed</th><th class="num">Orders created</th><th>Next review</th><th>Notes</th></tr></thead><tbody>${reviews.map(v => html`<tr><td>${date(v.date)}</td><td>${v.user_name}</td><td class="num">${v.items_reviewed}</td><td class="num">${v.pos_created}</td><td>${date(v.next_review)}</td><td class="small">${v.notes}</td></tr>`)}</tbody></table></div>`;
    }
    const stale = rows.filter(r => r.rop_recommended !== r.reorder_point);
    return html`${head}${t}${settingsCard}
      <div class="inline" style="margin-bottom:14px"><span class="muted small">${rows.filter(r => r.reorder_now).length} items at/below reorder point · ${stale.length} stored ROPs differ from the recommendation</span>
        ${isManager() ? html`<button class="btn ghost sm" data-apply-sel style="margin-left:auto">Apply recommended ROP to selected</button><button class="btn sm" data-apply-all>Apply to all (${stale.length})</button>` : ''}</div>
      <div class="card flat"><div class="table-wrap"><table class="t compact"><thead><tr><th><input type="checkbox" data-checkall></th><th>Item</th><th class="num" title="average weekly usage">d/wk</th><th class="num" title="std dev of weekly usage">σ/wk</th><th class="num">L (d)</th><th class="num">LT demand</th><th class="num">Safety stock</th><th class="num">ROP rec.</th><th class="num">ROP stored</th><th class="num">EOQ</th><th class="num">Annual cost</th><th class="num">Position</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => html`<tr class="click" data-calc="${r.id}"><td><input type="checkbox" data-sel="${r.id}"></td><td>${itemCell(r)}</td><td class="num">${r.avg_weekly}</td><td class="num">${r.sd_weekly}</td><td class="num">${r.lead_time_days}</td><td class="num">${r.lead_time_demand}</td><td class="num">${r.safety_stock}</td>
        <td class="num strong">${r.rop_recommended}</td><td class="num" style="${r.rop_recommended !== r.reorder_point ? 'color:var(--amber);font-weight:500' : ''}">${r.reorder_point}</td><td class="num strong">${r.eoq}</td><td class="num">${money0(r.annual_ordering_cost + r.annual_holding_cost)}</td><td class="num">${r.inventory_position}</td>
        <td>${r.reorder_now ? html`<span class="badge b-red">Order ${r.suggested_qty}</span>` : html`<span class="badge b-green">OK</span>`}</td></tr>`)}</tbody></table></div><p class="muted small" style="margin-top:10px">Click any row for the full calculation with the numbers substituted. z = ${rows[0] ? rows[0].z : ''} for the target service level.</p></div>`;
  },
  after(view, params) {
    const tab = params.tab || 'rop';
    const save = $('[data-save]', view);
    if (save) save.addEventListener('click', async () => {
      const body = Object.fromEntries($$('[data-settings] input', view).map(i => [i.name, i.value]));
      try { await PUT('/api/settings', body); await reloadMeta(); toast('Settings saved — ROP, EOQ and order-up-to levels recalculated', 'ok'); render(); } catch (e) { errToast(e); }
    });
    const ca = $('[data-checkall]', view); if (ca) ca.addEventListener('change', e => $$('[data-sel],[data-rc]', view).forEach(c => { c.checked = e.target.checked; }));
    on(view, '[data-calc]', 'click', (e, t) => { if (e.target.closest('input')) return; calcDrawer(Number(t.dataset.calc)); });
    const apply = async body => { try { const r = await POST('/api/policy/apply', body); toast(r.message, 'ok'); render(); } catch (e) { errToast(e); } };
    const as = $('[data-apply-sel]', view); if (as) as.addEventListener('click', () => { const ids = $$('[data-sel]:checked', view).map(c => Number(c.dataset.sel)); if (!ids.length) return toast('Select items first', 'error'); apply({ item_ids: ids }); });
    const aa = $('[data-apply-all]', view); if (aa) aa.addEventListener('click', () => apply({ all: true }));
    const rv = $('[data-review]', view);
    if (rv) rv.addEventListener('click', async () => {
      const lines = $$('[data-rc]', view).filter(c => c.checked).map(c => ({ item_id: Number(c.dataset.rc), qty: Number(view.querySelector(`[data-rq="${c.dataset.rc}"]`).value) })).filter(l => l.qty > 0);
      const notes = prompt('Review notes (optional)', `Periodic review — ${lines.length} items ordered`);
      if (notes === null) return;
      try { const r = await POST('/api/policy/review', { lines, notes, reviewed_ids: $$('[data-rc]', view).map(c => Number(c.dataset.rc)) }); toast(r.message, 'ok'); render(); } catch (e) { errToast(e); }
    });
  },
};
function formulas(p) {
  return html`<div class="grid g2"><div class="card"><h3>Continuous review (s, Q)</h3><div class="formula">
    <div><span class="f">d</span> = average daily usage = (units sold + units consumed in production − units returned) ÷ days of history</div>
    <div><span class="f">σ<sub>d</sub></span> = σ<sub>weekly</sub> ÷ √7 &nbsp; <span class="sub">(weekly buckets smooth day-of-week noise)</span></div>
    <div><span class="f">Safety stock</span> = z · σ<sub>d</sub> · √L &nbsp; <span class="sub">z from the service-level setting</span></div>
    <div><span class="f">ROP</span> = d · L + safety stock &nbsp; <span class="sub">lead-time demand + buffer</span></div>
    <div><span class="f">EOQ</span> = √(2 · D · S ÷ H) &nbsp; <span class="sub">D = d × 365, S = ordering (or setup) cost, H = holding % × unit cost</span></div>
    <div><span class="f">Trigger</span>: when inventory position (on hand + on order − committed) ≤ ROP, order EOQ (in multiples, so position ends above ROP)</div></div></div>
  <div class="card"><h3>Periodic review (R, S)</h3><div class="formula"><div><span class="f">T</span> = R + L &nbsp; <span class="sub">protection interval</span></div><div><span class="f">S</span> = d · T + z · σ<sub>d</sub> · √T</div><div><span class="f">Order qty</span> = S − inventory position, every R days</div></div>
    <h3 style="margin-top:22px">MRP (dependent demand)</h3><div class="formula"><div>Gross req. (parent) = Σ open sales-order qty in the week</div><div>Net req. = max(0, gross − projected on hand − scheduled receipts)</div><div>Planned receipt = lot-size(net) &nbsp; Planned release = receipt shifted back LT weeks</div><div>Component gross = parent planned release × BOM qty-per</div></div></div></div>
  ${p ? html`<div class="card" style="margin-top:22px"><h3>Worked example · ${p.name}</h3><div class="formula">
    <div>d = ${p.total_usage} units ÷ ${p.history_weeks * 7} days = <b>${p.avg_daily}</b>/day · σ<sub>weekly</sub> = ${p.sd_weekly} → σ<sub>d</sub> = ${p.sd_daily}</div>
    <div>SS = ${p.z} × ${p.sd_daily} × √${p.lead_time_days} = <b>${p.safety_stock}</b> · ROP = ${p.avg_daily} × ${p.lead_time_days} + ${p.safety_stock} = <b>${p.rop_recommended}</b></div>
    <div>EOQ = √(2 × ${p.annual_demand} × ${p.ordering_cost} ÷ ${p.holding_cost_unit}) = <b>${p.eoq}</b></div></div></div>` : ''}`;
}
async function calcDrawer(id) {
  const p = (await GET('/api/policy')).find(x => x.id === id);
  const d = drawer({
    eyebrow: html`${p.sku} · ${p.made_in_house ? 'workroom build' : p.supplier}`, title: p.name, wide: true,
    body: html`<div class="chart-box sm" style="margin-bottom:16px"><canvas data-u></canvas></div>
      <div class="formula"><div><b>Demand history:</b> ${p.total_usage} units used over ${p.history_weeks} weeks → avg <b>${p.avg_weekly}/wk</b> (d = ${p.avg_daily}/day), σ<sub>wk</sub> = ${p.sd_weekly} → σ<sub>d</sub> = ${p.sd_daily}</div>
      <div><span class="f">Safety stock</span> = z·σ<sub>d</sub>·√L = ${p.z} × ${p.sd_daily} × √${p.lead_time_days} = <b>${p.safety_stock}</b></div>
      <div><span class="f">ROP</span> = d·L + SS = ${p.avg_daily} × ${p.lead_time_days} + ${p.safety_stock} = ${p.lead_time_demand} + ${p.safety_stock} → <b>${p.rop_recommended}</b> <span class="sub">(stored: ${p.reorder_point})</span></div>
      <div><span class="f">EOQ</span> = √(2DS/H) = √(2 × ${p.annual_demand} × ${money(p.ordering_cost)} ÷ ${money(p.holding_cost_unit)}) = <b>${p.eoq}</b></div>
      <div><span class="sub">At EOQ: ${p.eoq ? (p.annual_demand / p.eoq).toFixed(1) : 0} orders/yr · ordering ${money0(p.annual_ordering_cost)} + holding ${money0(p.annual_holding_cost)} per year</span></div>
      <div><span class="f">Periodic</span>: S = d(R+L) + zσ<sub>d</sub>√(R+L) = <b>${p.order_up_to}</b> with R = ${p.review_period}</div>
      <div><span class="f">Position</span> = on hand ${p.on_hand} + on order ${p.on_order} − committed ${p.committed} = <b>${p.inventory_position}</b> → ${p.reorder_now ? html`<b style="color:var(--rust)">order ${p.suggested_qty} now</b>` : html`OK; next order by ${date(p.order_by)}`}</div>
      ${p.days_of_supply !== null ? html`<div><span class="sub">Days of supply on hand: ${p.days_of_supply} · projected stock-out ${date(p.stockout_date)}</span></div>` : ''}</div>`,
  });
  chart(d.el.querySelector('[data-u]'), { type: 'bar', data: { labels: p.weekly_usage.map((_, i) => `W${i + 1 - p.weekly_usage.length}`), datasets: [{ label: 'Weekly usage', data: p.weekly_usage, backgroundColor: PALETTE[1] }, { type: 'line', label: 'Average', data: p.weekly_usage.map(() => p.avg_weekly), borderColor: PALETTE[0], pointRadius: 0, borderDash: [4, 4] }] } });
}

export function registerPlanning() {
  route(/^#\/staff\/mrp$/, MRP, { layout: 'staff', nav: '#/staff/mrp', roles: STAFF });
  route(/^#\/staff\/policy$/, Policy, { layout: 'staff', nav: '#/staff/policy', roles: STAFF });
}
