import { state, GET, POST, PUT, html, raw, money, money0, qty, pct, date, dt, dateShort, ago, time, badge, toast, errToast, modal, drawer, open, link, icon, $, $$, on, formData, itemCell, thumb, route, go, render, chart, PALETTE, setScanHandler, openScanner, isManager, printModal, today, addDays } from '../core.js';
import { itemImage } from '../art.js';
import { pageHead, locOptions, reasonOptions, pickItem, receiptHTML, allItems, locName, discountDialog, printReceipt } from './common.js';
import { dayPicker } from '../datepick.js';
import { nextBusinessDay, onOrAfterBusinessDay } from '../calendar.js';

const STAFF = ['manager', 'associate'];

// =============== DASHBOARD ===============
const Dashboard = {
  title: 'Dashboard',
  async render() {
    setScanHandler(null);
    const d = Dashboard._d = await GET('/api/dashboard');
    const hr = new Date().getHours();
    const delta = (a, b) => (b ? (a - b) / b : 0);
    const dSales = delta(d.last30.net_sales, d.prev30.net_sales);
    const recIcon = { reorder: ['R', 'b-red'], mrp: ['M', 'b-amber'], policy: ['P', 'b-blue'], supplier: ['S', 'b-wine'] };
    return html`${pageHead('Manager dashboard', `Good ${hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening'}, ${state.user.name.split(' ')[0]}`, html`Everything here is computed live from the ledger — ${date(d.today)}. Changes made by any user on any device appear instantly.`,
      html`<a class="btn ghost" href="#/staff/policy?tab=review">Periodic review</a><a class="btn" href="#/staff/mrp">Run MRP</a>`)}
      <div class="kpis">
        <div class="kpi click" data-go="#/staff/orders"><div class="label">Sales today</div><div class="value">${money0(d.booked_today ?? d.sales_today)}</div><div class="delta">${d.booked_orders_today ?? d.orders_today} orders · ${money0(d.sales_today)} fulfilled</div></div>
        <div class="kpi click wine" data-go="#/staff/finance"><div class="label">Net sales · 30 days</div><div class="value">${money0(d.last30.net_sales)}</div><div class="delta ${dSales >= 0 ? 'up' : 'down'}">${dSales >= 0 ? '▲' : '▼'} ${pct(Math.abs(dSales))} vs prior 30</div></div>
        <div class="kpi click sage" data-go="#/staff/finance"><div class="label">Gross margin · MTD</div><div class="value">${pct(d.mtd.gross_margin)}</div><div class="delta">${money0(d.mtd.gross_profit)} gross profit</div></div>
        <div class="kpi click slate" data-go="#/staff/finance?tab=valuation"><div class="label">Inventory at cost</div><div class="value">${money0(d.inventory_value)}</div><div class="delta">${money0(d.retail_value)} at retail</div></div>
        <div class="kpi click" data-go="#/staff/finance?tab=turnover"><div class="label">Inventory turnover</div><div class="value">${d.turnover.annual_turns}×</div><div class="delta">${d.turnover.days_on_hand} days on hand · GMROI ${d.turnover.gmroi}</div></div>
        <div class="kpi click wine" data-go="#/staff/reports?tab=low"><div class="label">Items to reorder</div><div class="value">${d.reorder_count}</div><div class="delta">${d.mrp_actions} MRP actions · ${d.mrp_late} late</div></div>
        <div class="kpi click" data-go="#/staff/orders?status=Order%20Placed"><div class="label">Open orders</div><div class="value">${d.open_orders}</div><div class="delta">${d.backorders.length} backordered lines</div></div>
        <div class="kpi click slate" data-go="#/staff/purchasing"><div class="label">Open POs</div><div class="value">${d.open_pos}</div><div class="delta ${d.late_pos.length ? 'down' : ''}">${d.late_pos.length} past expected date</div></div>
      </div>
      <div class="grid g-2-1" style="margin-bottom:22px"><div class="card"><div class="card-head"><div><div class="caps">26 weeks</div><h3>Weekly net sales & gross profit</h3></div></div><div class="chart-box"><canvas data-trend></canvas></div></div>
        <div class="card"><div class="card-head"><div><div class="caps">System recommendations</div><h3>What to do next</h3></div></div>
          ${d.recommendations.length ? d.recommendations.slice(0, 9).map(r => html`<div class="rec"><span class="ic badge plain ${recIcon[r.type][1]}">${recIcon[r.type][0]}</span><div style="flex:1">${r.text}${r.order_by ? html`<div class="tiny muted">order by ${date(r.order_by)}</div>` : ''}</div>
            <button class="btn ghost sm" data-rec='${JSON.stringify(r)}'>Act</button></div>`) : html`<p class="muted">All clear.</p>`}</div></div>
      <div class="grid g-2-1" style="margin-bottom:22px"><div class="card"><div class="card-head"><div><div class="caps">Reorder point triggered</div><h3>Reorder now</h3></div><div class="actions"><a class="btn ghost sm" href="#/staff/reports?tab=low">Low-stock report</a></div></div>
          <div class="table-wrap"><table class="t compact"><thead><tr><th>Item</th><th class="num">On hand</th><th class="num">Position</th><th class="num">ROP</th><th class="num">EOQ</th><th class="num">Suggest</th><th>Order by</th><th></th></tr></thead><tbody>
          ${d.reorder.map(r => html`<tr><td>${itemCell(r, r.supplier || 'Workroom build')}</td><td class="num">${qty(r.on_hand)}</td><td class="num">${qty(r.inventory_position)}</td><td class="num">${r.reorder_point}</td><td class="num">${r.eoq}</td><td class="num strong">${r.suggested_qty}</td><td>${date(r.order_by)}</td>
            <td><button class="btn sm" data-order='${JSON.stringify({ id: r.id, qty: r.suggested_qty, made: r.made_in_house })}'>${r.made_in_house ? 'Build' : 'Order'}</button></td></tr>`)}</tbody></table></div></div>
        <div class="card"><div class="card-head"><div><div class="caps">Live</div><h3>Activity</h3></div></div><ul class="feed">${d.activity.map(a => html`<li><span class="t">${ago(a.ts)}</span><span><b>${a.user_name}</b> · ${a.action}<br><span class="muted small">${a.detail}</span></span></li>`)}</ul></div></div>
      <div class="grid g3"><div class="card"><div class="card-head"><h3>Backorders</h3></div>${d.backorders.length ? html`<table class="t compact"><tbody>${d.backorders.slice(0, 8).map(b => html`<tr><td>${link('order', b.id, b.number)}<div class="tiny muted">${b.customer}</div></td><td class="small">${qty(b.backorder_qty)} × ${b.name}</td><td class="nowrap small">ETA ${dateShort(b.eta_date)}</td></tr>`)}</tbody></table>` : html`<p class="muted">None</p>`}</div>
        <div class="card"><div class="card-head"><h3>Late purchase orders</h3></div>${d.late_pos.length ? html`<table class="t compact"><tbody>${d.late_pos.map(p => html`<tr><td>${link('po', p.id, p.number)}</td><td class="small">${p.supplier}</td><td class="nowrap small" style="color:var(--rust)">exp. ${dateShort(p.expected_date)}</td></tr>`)}</tbody></table>` : html`<p class="muted">All suppliers on schedule.</p>`}</div>
        <div class="card"><div class="card-head"><h3>Top sellers · 30 days</h3></div><table class="t compact"><tbody>${d.top.map(t => html`<tr><td>${itemCell(t, `${qty(t.units)} units · ${pct(t.margin)} margin`)}</td><td class="num">${money0(t.revenue)}</td></tr>`)}</tbody></table></div></div>`;
  },
  after(view) {
    on(view, '[data-go]', 'click', (e, t) => go(t.dataset.go));
    const d = view.querySelector('[data-trend]');
    Promise.resolve(Dashboard._d).then(x => chart(d, { type: 'bar', data: { labels: x.trend.map(r => dateShort(r.period)), datasets: [{ type: 'line', label: 'Gross profit', data: x.trend.map(r => r.gross_profit), borderColor: PALETTE[1], backgroundColor: PALETTE[1], tension: .35, pointRadius: 0, borderWidth: 2 }, { label: 'Net sales', data: x.trend.map(r => r.net_sales), backgroundColor: '#7a2e26cc', borderRadius: 2 }] }, options: { scales: { y: { ticks: { callback: v => '$' + (v / 1000) + 'k' }, grid: { color: '#ece3d6' } }, x: { grid: { display: false } } } } }));
    on(view, '[data-order]', 'click', (e, t) => { const o = JSON.parse(t.dataset.order); go(o.made ? `#/staff/production?new=1&item=${o.id}&qty=${o.qty}` : `#/staff/purchasing?new=1&item=${o.id}&qty=${o.qty}`); });
    on(view, '[data-rec]', 'click', (e, t) => {
      const r = JSON.parse(t.dataset.rec);
      if (r.type === 'reorder') open.item(r.item_id);
      if (r.type === 'mrp') go('#/staff/mrp');
      if (r.type === 'policy') go('#/staff/policy');
      if (r.type === 'supplier') go(`#/staff/suppliers?focus=${r.supplier_id}`);
    });
  },
};

// =============== POINT OF SALE ===============
const pos = { lines: [], customer_id: null, location_id: Number(localStorage.getItem('vh_pos_loc')) || 1, discount: 0, custom: null, pay: 'Card', cat: '', q: '' };
let posItems = [];
const POS = {
  title: 'Point of Sale',
  async render() {
    posItems = (await GET('/api/catalog'));
    setScanHandler(addByCode);
    if (!pos.customer_id) pos.customer_id = (state.meta.customers.find(c => c.kind === 'Walk-in') || state.meta.customers[0]).id;
    return html`${pageHead('Point of sale', 'Point of Sale', 'Scan with a USB scanner, phone or webcam, or tap a piece. Completing a sale reduces inventory at this location and records revenue and cost of goods sold.',
      html`<select data-posloc style="width:auto">${locOptions(pos.location_id)}</select>`)}
      <div class="pos"><div><div class="scan-box"><input placeholder="Scan barcode or search name / SKU…" data-q data-scan-target value="${pos.q}"><button class="btn brass" data-cam>${icon('camera')} Scan</button></div>
        <div class="chips" style="margin-bottom:16px"><button class="chip ${!pos.cat ? 'active' : ''}" data-cat="">All</button>${[...new Set(posItems.map(i => i.category))].map(c => html`<button class="chip ${pos.cat === c ? 'active' : ''}" data-cat="${c}">${c}</button>`)}</div>
        <div class="pos-grid" data-grid></div></div>
      <div class="card cart" data-cart></div></div><button class="pos-bar empty" data-posbar></button>`;
  },
  after(view) {
    drawGrid(view); drawCart(view);
    $('[data-posloc]', view).addEventListener('change', e => { pos.location_id = Number(e.target.value); localStorage.setItem('vh_pos_loc', pos.location_id); drawGrid(view); drawCart(view); });
    const q = $('[data-q]', view);
    q.addEventListener('input', () => { pos.q = q.value; drawGrid(view); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = q.value.trim(); if (!v) return; const hit = posItems.find(i => i.barcode === v || i.sku.toLowerCase() === v.toLowerCase()); if (hit) { addLine(hit); q.value = ''; pos.q = ''; drawGrid(view); } else { const g = filtered(); if (g.length === 1) { addLine(g[0]); q.value = ''; pos.q = ''; drawGrid(view); } } } });
    on(view, '[data-cat]', 'click', (e, t) => { pos.cat = t.dataset.cat; $$('[data-cat]', view).forEach(c => c.classList.toggle('active', c === t)); drawGrid(view); });
    on(view, '[data-add]', 'click', (e, t) => addLine(posItems.find(i => i.id === Number(t.dataset.add))));
    $('[data-cam]', view).addEventListener('click', () => openScanner({ title: 'Scan items into the sale', continuous: true, onCode: addByCode }));
  },
  async refresh(view) { posItems = await GET('/api/catalog'); drawGrid(view); drawCart(view); },
};
function filtered() { const s = pos.q.toLowerCase(); return posItems.filter(i => (!pos.cat || i.category === pos.cat) && (!s || (i.name + i.sku + i.barcode).toLowerCase().includes(s))); }
const availAt = i => { const a = i.availability.find(x => x.location_id === pos.location_id); return a ? a.available : 0; };
function drawGrid(view) {
  const g = $('[data-grid]', view); if (!g) return;
  g.innerHTML = String(html`${filtered().map(i => { const a = availAt(i); return html`<button class="pos-tile ${a <= 0 ? 'out' : ''}" data-add="${i.id}"><div class="img">${raw(itemImage(i))}</div><div class="t"><b>${i.name}</b><div class="p"><span>${money0(i.price)}</span><span>${a > 0 ? `${a} here` : 'none here'}</span></div></div></button>`; })}`);
}
function addByCode(code) {
  const it = posItems.find(i => i.barcode === code || i.sku === code || (code.length === 13 && i.barcode === code.slice(1)));
  if (!it) { toast(`No item with barcode ${code}`, 'error'); return; }
  addLine(it); toast(html`Added <b>${it.name}</b>`, 'ok');
}
function addLine(it) {
  const cust = state.meta.customers.find(c => c.id === pos.customer_id);
  const ex = pos.lines.find(l => l.item_id === it.id);
  if (ex) ex.qty += 1; else pos.lines.push({ item_id: it.id, name: it.name, sku: it.sku, price: it.price, qty: 1, discount_pct: cust && cust.kind === 'Trade' ? state.meta.trade_discount_pct : pos.discount, art: it.art, image: it.image });
  drawCart(document.getElementById('view'));
}
function drawCart(view) {
  const c = $('[data-cart]', view); if (!c) return;
  const sub = pos.lines.reduce((s, l) => s + l.qty * l.price, 0);
  // a custom dollar discount is spread over every line as the same percentage (the server does the same)
  if (pos.custom && pos.custom.mode === 'amt') { const pct = sub > 0 ? Math.min(100, pos.custom.value / sub * 100) : 0; pos.lines.forEach(l => { l.discount_pct = pct; }); }
  const disc = pos.custom && pos.custom.mode === 'amt' && sub > 0 ? Math.min(pos.custom.value, sub) : pos.lines.reduce((s, l) => s + l.qty * l.price * l.discount_pct / 100, 0);
  const pctTxt = v => String(Math.round(v * 100) / 100);
  const tax = Math.round((sub - disc) * state.meta.tax_rate) / 100;
  const cust = state.meta.customers.find(x => x.id === pos.customer_id) || {};
  c.innerHTML = String(html`<div class="card-head"><div><div class="caps">Current sale</div><h3>${pos.lines.reduce((s, l) => s + l.qty, 0)} items</h3></div><div class="actions"><button class="btn ghost sm" data-clear>Clear</button></div></div>
    <label class="field"><span>Customer</span><select data-cust>${state.meta.customers.map(x => html`<option value="${x.id}" ${x.id === pos.customer_id ? 'selected' : ''}>${x.name}${x.kind === 'Trade' ? ' · Trade' : ''}</option>`)}</select></label>
    ${cust.kind === 'Trade' ? html`<p class="note" style="padding:8px 12px">Designer trade account — ${state.meta.trade_discount_pct}% trade discount applied.</p>` : ''}
    <div class="cart-lines">${pos.lines.length ? pos.lines.map((l, i) => { const it = posItems.find(p => p.id === l.item_id); const a = it ? availAt(it) : 0; return html`<div class="cart-line"><div class="nm">${l.name}<div class="tiny muted">${l.sku} · ${money(l.price)} ${a < l.qty ? html`<span style="color:var(--rust)">· only ${a} at this location</span>` : ''}</div></div><div class="num">${money(l.qty * l.price * (1 - l.discount_pct / 100))}</div>
      <div class="ctrl"><div class="qty"><button data-dq="${i}" data-d="-1">−</button><input value="${l.qty}" data-lq="${i}"><button data-dq="${i}" data-d="1">+</button></div><span class="tiny muted">disc %</span><input type="number" min="0" max="100" step="any" value="${pctTxt(l.discount_pct)}" data-ld="${i}"><button class="icon-btn" data-rm="${i}" style="margin-left:auto">${icon('x')}</button></div></div>`; }) : html`<div class="empty small">Scan or tap items to begin</div>`}</div>
    <div class="inline" style="margin-top:12px;flex-wrap:wrap"><span class="tiny muted caps">Discount all</span>${[0, 5, 10, 15].map(p => html`<button class="chip ${!pos.custom && pos.discount === p && pos.lines.length && pos.lines.every(l => l.discount_pct === p) && p ? 'active' : ''}" data-all="${p}">${p}%</button>`)}<button class="chip ${pos.custom ? 'active' : ''}" data-custom ${pos.lines.length ? '' : 'disabled'}>${icon('edit')} Custom</button></div>
    ${pos.custom ? html`<div class="disc-pill"><span>Custom discount: <b>${pos.custom.mode === 'pct' ? `${pos.custom.value}%` : money(pos.custom.value)}</b>${pos.custom.reason ? html` · ${pos.custom.reason}` : ''}</span><button class="icon-btn" data-nocustom title="Remove discount">${icon('x')}</button></div>` : ''}
    <div class="totals"><div><span>Subtotal</span><span>${money(sub)}</span></div><div><span>Discounts</span><span>−${money(disc)}</span></div><div><span>Tax ${state.meta.tax_rate}%</span><span>${money(tax)}</span></div><div class="grand"><span>Total</span><span>${money(sub - disc + tax)}</span></div></div>
    <div class="chips" style="margin:12px 0">${['Card', 'Apple Pay', 'Cash', 'Gift card'].map(p => html`<button class="chip ${pos.pay === p ? 'active' : ''}" data-pay="${p}">${p}</button>`)}</div>
    <button class="btn lg block" data-complete ${pos.lines.length ? '' : 'disabled'}>Complete sale · ${money(sub - disc + tax)}</button>
    <button class="btn ghost block" style="margin-top:8px" data-asorder ${pos.lines.length ? '' : 'disabled'}>Save as sales order (pickup / backorder)</button>`);
  const bar = $('[data-posbar]', view);
  if (bar) { const n = pos.lines.reduce((s2, l) => s2 + l.qty, 0); bar.classList.toggle('empty', !n); bar.innerHTML = `<span>View sale · ${n} item${n === 1 ? '' : 's'}</span><span>${money(sub - disc + tax)}</span>`; bar.onclick = () => c.scrollIntoView({ behavior: 'smooth' }); }
  c.querySelector('[data-cust]').addEventListener('change', e => { pos.customer_id = Number(e.target.value); const k = state.meta.customers.find(x => x.id === pos.customer_id); pos.lines.forEach(l => { l.discount_pct = k && k.kind === 'Trade' ? state.meta.trade_discount_pct : 0; }); drawCart(view); });
  on(c, '[data-dq]', 'click', (e, t) => { const l = pos.lines[t.dataset.dq]; l.qty = Math.max(1, l.qty + Number(t.dataset.d)); drawCart(view); });
  on(c, '[data-lq]', 'change', (e, t) => { pos.lines[t.dataset.lq].qty = Math.max(1, Number(t.value) || 1); drawCart(view); });
  on(c, '[data-ld]', 'change', (e, t) => { if (pos.custom && pos.custom.mode === 'amt') pos.custom = null; pos.lines[t.dataset.ld].discount_pct = Math.min(100, Math.max(0, Number(t.value) || 0)); drawCart(view); });
  on(c, '[data-custom]', 'click', () => {
    const subNow = pos.lines.reduce((s, l) => s + l.qty * l.price, 0);
    discountDialog({ subtotal: subNow, current: pos.custom, onApply: d => {
      pos.custom = d;
      if (!d) { pos.discount = 0; pos.lines.forEach(l => { l.discount_pct = 0; }); }
      else if (d.mode === 'pct') { pos.discount = d.value; pos.lines.forEach(l => { l.discount_pct = d.value; }); }
      drawCart(view);
    } });
  });
  on(c, '[data-nocustom]', 'click', () => { pos.custom = null; pos.discount = 0; pos.lines.forEach(l => { l.discount_pct = 0; }); drawCart(view); });
  on(c, '[data-rm]', 'click', (e, t) => { pos.lines.splice(Number(t.dataset.rm), 1); drawCart(view); });
  on(c, '[data-all]', 'click', (e, t) => { pos.custom = null; pos.discount = Number(t.dataset.all); pos.lines.forEach(l => { l.discount_pct = pos.discount; }); drawCart(view); });
  on(c, '[data-pay]', 'click', (e, t) => { pos.pay = t.dataset.pay; drawCart(view); });
  c.querySelector('[data-clear]').addEventListener('click', () => { pos.lines = []; pos.custom = null; pos.discount = 0; drawCart(view); });
  const submit = async asOrder => {
    try {
      const body = { customer_id: pos.customer_id, location_id: pos.location_id, channel: asOrder ? 'Sales Order' : 'POS', fulfill: !asOrder, payment_method: asOrder ? 'Deposit' : pos.pay, lines: pos.lines.map(l => ({ item_id: l.item_id, qty: l.qty, discount_pct: l.discount_pct })), requested_date: asOrder ? nextBusinessDay(today(), 3) : undefined,
        discount_amount: pos.custom && pos.custom.mode === 'amt' ? pos.custom.value : undefined, discount_reason: pos.custom ? pos.custom.reason || undefined : undefined };
      const o = await POST('/api/orders', body);
      pos.lines = []; pos.discount = 0; pos.custom = null;
      posItems = await GET('/api/catalog'); drawGrid(view); drawCart(view);
      if (asOrder) { toast(`${o.number} created${o.lines.some(l => l.backorder_qty) ? ' — includes backordered lines' : ''}`, 'ok'); open.order(o.id); }
      else { toast(html`<b>${o.number}</b> complete · ${money(o.total)} · inventory updated`, 'ok'); printReceipt(o); }
    } catch (e) { errToast(e); }
  };
  c.querySelector('[data-complete]').addEventListener('click', () => submit(false));
  c.querySelector('[data-asorder]').addEventListener('click', () => submit(true));
}

// =============== SALES ORDERS ===============
const Orders = {
  title: 'Sales Orders',
  async render(view, params) {
    setScanHandler(code => { GET(`/api/orders?q=${encodeURIComponent(code)}`).then(r => r[0] ? open.order(r[0].id) : toast(`No order ${code}`, 'error')); });
    const status = params.status || '', channel = params.channel || '';
    const [rows, bo] = await Promise.all([GET(`/api/orders?status=${encodeURIComponent(status)}&channel=${encodeURIComponent(channel)}&q=${encodeURIComponent(params.q || '')}`), GET('/api/backorders')]);
    const tab = params.tab || 'orders';
    return html`${pageHead('Sales', 'Sales Orders', 'Track every order through Order Placed → Fulfilled → Closed (or Cancelled). Fulfilling reduces inventory and recognizes revenue and COGS.', html`<button class="btn" data-new>${icon('plus')} New sales order</button>`)}
      <div class="tabs"><a href="#/staff/orders" class="${tab === 'orders' ? 'active' : ''}">Orders</a><a href="#/staff/orders?tab=backorders" class="${tab === 'backorders' ? 'active' : ''}">Backorders <span class="n">${bo.length}</span></a></div>
      ${tab === 'backorders' ? html`<div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th>Order</th><th>Customer</th><th>Item</th><th class="num">Ordered</th><th class="num">Backordered</th><th>Loc</th><th>Requested</th><th>Estimated available</th></tr></thead><tbody>
        ${bo.map(b => html`<tr><td>${link('order', b.id, b.number)}</td><td>${b.customer}</td><td>${link('item', b.item_id, b.name)}</td><td class="num">${qty(b.qty)}</td><td class="num strong">${qty(b.backorder_qty)}</td><td>${b.loc}</td><td>${date(b.requested_date)}</td><td>${date(b.eta_date)}</td></tr>`)}</tbody></table></div>
        <p class="muted small" style="margin-top:12px">ETA = earliest open PO arrival covering the shortfall, a transfer from another location, or today + supplier lead time. Kits add the workroom build time.</p></div>` : html`
      <div class="inline" style="margin-bottom:18px"><div class="chips">${['', 'Order Placed', 'Fulfilled', 'Closed', 'Cancelled'].map(s => html`<a class="chip ${status === s ? 'active' : ''}" href="#/staff/orders?status=${encodeURIComponent(s)}&channel=${encodeURIComponent(channel)}">${s || 'All'}</a>`)}</div>
        <select data-ch style="width:auto;margin-left:auto"><option value="">All channels</option>${['POS', 'Sales Order', 'Online Pickup', 'Online Delivery', 'Exchange'].map(c => html`<option value="${c}" ${c === channel ? 'selected' : ''}>${c}</option>`)}</select>
        <form data-s class="inline"><input name="q" placeholder="Order # or customer" value="${params.q || ''}" style="width:220px" data-scan-target></form></div>
      <div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Channel</th><th>Loc</th><th>Status</th><th class="num">Lines</th><th class="num">Total</th><th>Pickup / requested</th></tr></thead><tbody>
        ${rows.map(o => html`<tr class="click" data-open="order:${o.id}"><td class="strong">${o.number}</td><td class="nowrap">${dt(o.order_date)}</td><td>${o.customer_name}</td><td>${badge(o.channel)}</td><td>${o.location_code}</td><td>${badge(o.status)} ${o.backordered > 0 && o.status === 'Order Placed' ? badge('Backorder', 'b-amber') : ''}</td><td class="num">${o.line_count}</td><td class="num">${money(o.total)}</td><td>${date(o.requested_date)}</td></tr>`)}</tbody></table></div></div>`}`;
  },
  after(view, params) {
    const ch = $('[data-ch]', view); if (ch) ch.addEventListener('change', () => go(`#/staff/orders?status=${encodeURIComponent(params.status || '')}&channel=${encodeURIComponent(ch.value)}`));
    const s = $('[data-s]', view); if (s) s.addEventListener('submit', e => { e.preventDefault(); go(`#/staff/orders?q=${encodeURIComponent(s.q.value)}`); });
    $('[data-new]', view).addEventListener('click', () => newOrder());
  },
};
async function newOrder() {
  const catalog = await GET('/api/catalog');
  const o = { customer_id: state.meta.customers.find(c => c.kind !== 'Walk-in').id, location_id: 1, requested_date: onOrAfterBusinessDay(addDays(today(), 7)), lines: [], notes: '' };
  let showCal = false;
  const m = modal({ title: 'New sales order', eyebrow: 'Create order', size: 'wide', body: '', foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Place order</button>` });
  const draw = () => {
    const cust = state.meta.customers.find(c => c.id === o.customer_id);
    m.set(html`<div class="form-grid"><label class="field"><span>Customer</span><select data-k="customer_id">${state.meta.customers.map(c => html`<option value="${c.id}" ${c.id === o.customer_id ? 'selected' : ''}>${c.name}${c.kind === 'Trade' ? ' · Trade' : ''}</option>`)}</select></label>
      <label class="field"><span>Fulfilling location</span><select data-k="location_id">${locOptions(o.location_id)}</select></label><label class="field"><span>Requested date</span><button type="button" class="dp-btn" data-dpbtn>${date(o.requested_date)} <span class="muted">▾</span></button></label></div>
      <div data-dpwrap class="${showCal ? '' : 'hidden'}" style="max-width:360px;margin-bottom:14px"></div>
      ${cust.kind === 'Trade' ? html`<p class="note">Trade account: ${state.meta.trade_discount_pct}% discount applied automatically.</p>` : ''}
      <table class="t"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Available here</th><th class="num">Price</th><th>Result</th><th></th></tr></thead><tbody>
      ${o.lines.map((l, i) => { const it = catalog.find(c => c.id === l.item_id); const a = (it.availability.find(x => x.location_id === o.location_id) || {}).available || 0; return html`<tr><td>${itemCell(it)}</td><td class="num"><input type="number" min="1" value="${l.qty}" data-lq="${i}" style="width:70px" class="input-sm"></td><td class="num">${a}</td><td class="num">${money(it.price)}</td><td>${a >= l.qty ? badge('Reserve', 'b-green') : badge(`Backorder ${l.qty - Math.max(0, a)}`, 'b-amber')}</td><td><button class="icon-btn" data-rm="${i}">${icon('x')}</button></td></tr>`; })}</tbody></table>
      <button class="btn ghost sm" style="margin-top:12px" data-add>${icon('plus')} Add item (search or scan)</button>
      ${o.lines.length ? (() => { const sub = o.lines.reduce((s, l) => s + l.qty * (catalog.find(c => c.id === l.item_id) || {}).price, 0); const off = !o.custom ? sub * (cust.kind === 'Trade' ? state.meta.trade_discount_pct : 0) / 100 : o.custom.mode === 'pct' ? sub * o.custom.value / 100 : Math.min(o.custom.value, sub);
        return html`<div class="so-disc"><div><span class="muted">Subtotal</span> <b>${money(sub)}</b>${off ? html` · <span class="muted">Discount</span> <b>−${money(off)}</b>` : ''}${o.custom ? html` <span class="badge b-wine">${o.custom.mode === 'pct' ? `${o.custom.value}%` : money(o.custom.value)}${o.custom.reason ? ` · ${o.custom.reason}` : ''}</span>` : ''}</div>
          <button type="button" class="btn ghost sm" data-sodisc>${icon('edit')} ${o.custom ? 'Change discount' : 'Custom discount'}</button></div>`; })() : ''}
      <label class="field" style="margin-top:14px"><span>Notes</span><input data-k="notes" value="${o.notes}"></label>`);
    on(m.el, '[data-k]', 'change', (e, t) => { o[t.dataset.k] = ['customer_id', 'location_id'].includes(t.dataset.k) ? Number(t.value) : t.value; draw(); });
    dayPicker(m.el.querySelector('[data-dpwrap]'), { value: o.requested_date, min: nextBusinessDay(today(), 1), onChange: d => { o.requested_date = d; showCal = false; draw(); } });
    m.el.querySelector('[data-dpbtn]').addEventListener('click', () => { showCal = !showCal; m.el.querySelector('[data-dpwrap]').classList.toggle('hidden', !showCal); });
  };
  m.el.addEventListener('change', e => { const t = e.target; if (t.dataset.lq !== undefined) { o.lines[t.dataset.lq].qty = Math.max(1, Number(t.value)); draw(); } });
  m.el.addEventListener('click', e => {
    const t = e.target.closest('[data-rm],[data-add],[data-sodisc]'); if (!t) return;
    if (t.hasAttribute('data-sodisc')) { const sub = o.lines.reduce((s, l) => s + l.qty * (catalog.find(c => c.id === l.item_id) || {}).price, 0); discountDialog({ subtotal: sub, current: o.custom, onApply: d => { o.custom = d; draw(); } }); return; }
    if (t.dataset.rm !== undefined) { o.lines.splice(Number(t.dataset.rm), 1); draw(); }
    if (t.hasAttribute('data-add')) pickItem({ title: 'Add to order', filter: i => i.sellable, onPick: it => { o.lines.push({ item_id: it.id, qty: 1 }); draw(); } });
  });
  draw();
  m.el.querySelector('[data-go]').addEventListener('click', async () => {
    const { custom, ...body } = o;
    if (custom) { if (custom.mode === 'pct') body.discount_pct = custom.value; else body.discount_amount = custom.value; body.discount_reason = custom.reason || undefined; }
    try { const r = await POST('/api/orders', { ...body, channel: 'Sales Order' }); m.close(); toast(`${r.number} placed`, 'ok'); open.order(r.id); } catch (e) { errToast(e); }
  });
}

// =============== RETURNS & EXCHANGES ===============
const Returns = {
  title: 'Returns',
  async render(view, params) {
    setScanHandler(code => findOrder(code));
    const rows = await GET('/api/returns');
    if (params.order) setTimeout(() => returnWizard(Number(params.order)), 50);
    const q = rows.reduce((s, r) => s + r.refund, 0);
    return html`${pageHead('Customer service', 'Returns & Exchanges', 'Return items to stock (or to quality hold for failures), reverse revenue and COGS, or exchange for a different piece. Scan the receipt barcode to find the order.',
      html`<button class="btn" data-new>${icon('plus')} New return / exchange</button>`)}
      <div class="kpis"><div class="kpi"><div class="label">Returns logged</div><div class="value">${rows.length}</div></div><div class="kpi wine"><div class="label">Revenue reversed</div><div class="value">${money0(q)}</div></div>
        <div class="kpi"><div class="label">Exchanges</div><div class="value">${rows.filter(r => r.kind === 'Exchange').length}</div></div><div class="kpi sage"><div class="label">Quality failures</div><div class="value">${rows.filter(r => /^QF/.test(r.reason_code)).length}</div><div class="delta">routed to Quality Hold</div></div></div>
      <div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th>RMA</th><th>Date</th><th>Type</th><th>Order</th><th>Customer</th><th>Reason</th><th class="num">Units</th><th class="num">Refund</th><th class="num">COGS reversed</th><th class="num">Net due</th></tr></thead><tbody>
      ${rows.map(r => html`<tr class="click" data-open="return:${r.id}"><td class="strong">${r.number}</td><td class="nowrap">${dt(r.date)}</td><td>${badge(r.kind)}</td><td>${r.order_number}${r.exchange_number ? html` → ${r.exchange_number}` : ''}</td><td>${r.customer_name}</td><td><span class="badge ${/^QF/.test(r.reason_code) ? 'b-red' : ''} plain">${r.reason_code}</span></td><td class="num">${qty(r.units)}</td><td class="num">${money(r.refund)}</td><td class="num">${money(r.cogs_reversed)}</td><td class="num">${money(r.amount_due)}</td></tr>`)}</tbody></table></div></div>`;
  },
  after(view) { $('[data-new]', view).addEventListener('click', () => findOrderDialog()); },
};
function findOrderDialog() {
  const m = modal({ title: 'Find the original order', eyebrow: 'Step 1 of 2', body: html`<p class="muted">Scan the barcode on the customer’s receipt, or type the order number / customer name.</p><form class="scan-box" data-f><input name="q" placeholder="POS-10234 or customer" data-scan-target autofocus><button class="btn">Find</button><button type="button" class="btn ghost" data-cam>${icon('camera')}</button></form><div data-res></div>` });
  const f = m.el.querySelector('[data-f]');
  const search = async q => {
    const r = await GET(`/api/orders?q=${encodeURIComponent(q)}&limit=30`);
    const ok = r.filter(o => ['Fulfilled', 'Closed'].includes(o.status));
    if (ok.length === 1 && ok[0].number.toLowerCase() === q.toLowerCase()) { m.close(); returnWizard(ok[0].id); return; }
    m.el.querySelector('[data-res]').innerHTML = String(html`<table class="t compact">${ok.map(o => html`<tr class="click" data-o="${o.id}"><td>${o.number}</td><td>${o.customer_name}</td><td>${date(o.order_date)}</td><td class="num">${money(o.total)}</td></tr>`)}</table>${ok.length ? '' : html`<p class="muted">No fulfilled orders match.</p>`}`);
  };
  f.addEventListener('submit', e => { e.preventDefault(); search(f.q.value.trim()); });
  m.el.querySelector('[data-cam]').addEventListener('click', () => openScanner({ title: 'Scan receipt barcode', onCode: c => { f.q.value = c; search(c); } }));
  on(m.el, '[data-o]', 'click', (e, t) => { m.close(); returnWizard(Number(t.dataset.o)); });
}
async function findOrder(code) { const r = await GET(`/api/orders?q=${encodeURIComponent(code)}`); const o = r.find(x => ['Fulfilled', 'Closed'].includes(x.status)); if (o) returnWizard(o.id); else toast(`No returnable order ${code}`, 'error'); }
async function returnWizard(orderId) {
  const o = await GET(`/api/orders/${orderId}`);
  if (!['Fulfilled', 'Closed'].includes(o.status)) return toast(`${o.number} is ${o.status} — only fulfilled orders can be returned`, 'error');
  const catalog = await GET('/api/catalog');
  const st = { kind: 'Return', location_id: o.location_id, notes: '', lines: o.lines.map(l => ({ so_line_id: l.id, qty: 0, max: l.qty - l.returned_qty, reason_code: '', disposition: '', l })), repl: [] };
  const reasons = state.meta.reasons.return;
  const m = modal({ title: `Return on ${o.number}`, eyebrow: `Step 2 of 2 · ${o.customer_name}`, size: 'xwide', body: '', foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Process</button>` });
  const draw = () => {
    let refund = 0, cogs = 0;
    st.lines.forEach(x => { refund += x.qty * x.l.unit_price * (1 - x.l.discount_pct / 100); cogs += x.qty * x.l.unit_cost; });
    const taxR = refund * o.tax_rate;
    const replTotal = st.repl.reduce((s, r) => { const it = catalog.find(c => c.id === r.item_id); return s + r.qty * it.price * (1 - (o.lines[0] ? o.lines[0].discount_pct : 0) / 100); }, 0) * (1 + o.tax_rate);
    const due = st.kind === 'Exchange' ? replTotal - refund - taxR : -(refund + taxR);
    m.set(html`<div class="chips" style="margin-bottom:16px"><button class="chip ${st.kind === 'Return' ? 'active' : ''}" data-kind="Return">Return for refund</button><button class="chip ${st.kind === 'Exchange' ? 'active' : ''}" data-kind="Exchange">Exchange for another item</button>
      <label class="inline" style="margin-left:auto"><span class="tiny caps muted">Restock good items at</span><select data-loc style="width:auto">${locOptions(st.location_id)}</select></label></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>Item</th><th class="num">Sold</th><th class="num">Return qty</th><th>Reason code</th><th>Disposition</th><th class="num">Refund</th></tr></thead><tbody>
      ${st.lines.map((x, i) => html`<tr><td>${itemCell(x.l, `${x.l.sku} · ${money(x.l.unit_price * (1 - x.l.discount_pct / 100))} ea`)}</td><td class="num">${qty(x.l.qty)}${x.l.returned_qty ? html`<div class="tiny muted">${x.l.returned_qty} already returned</div>` : ''}</td>
        <td class="num"><input type="number" min="0" max="${x.max}" value="${x.qty}" data-q="${i}" style="width:70px" class="input-sm" ${x.max <= 0 ? 'disabled' : ''}></td>
        <td><select data-r="${i}" class="input-sm"><option value="">—</option>${reasons.map(r => html`<option value="${r.code}" ${x.reason_code === r.code ? 'selected' : ''}>${r.quality ? '⚠ ' : ''}${r.label}</option>`)}</select></td>
        <td><select data-d="${i}" class="input-sm"><option value="Restock" ${x.disposition !== 'Quality Hold' ? 'selected' : ''}>Restock (sellable)</option><option value="Quality Hold" ${x.disposition === 'Quality Hold' ? 'selected' : ''}>Quality hold (not sellable)</option></select></td><td class="num">${money(x.qty * x.l.unit_price * (1 - x.l.discount_pct / 100))}</td></tr>`)}</tbody></table></div>
      ${st.kind === 'Exchange' ? html`<h4 style="margin-top:18px">Replacement items</h4>${st.repl.map((r, i) => { const it = catalog.find(c => c.id === r.item_id); return html`<div class="inline" style="margin-bottom:6px">${itemCell(it, money(it.price))}<input type="number" min="1" value="${r.qty}" data-rq="${i}" style="width:70px" class="input-sm"><button class="icon-btn" data-rrm="${i}">${icon('x')}</button></div>`; })}<button class="btn ghost sm" data-addrepl>${icon('plus')} Add replacement (search or scan)</button>` : ''}
      <div class="grid g2" style="margin-top:18px"><div><label class="field"><span>Notes</span><textarea data-notes style="min-height:70px">${st.notes}</textarea></label><p class="note small">Quality-failure reasons (⚠) automatically route items to <b>Returns & Quality Hold</b>, a non-sellable location. They are inspected, then repaired back to stock or written off with a reason code.</p></div>
      <div class="totals"><div><span>Revenue reversed</span><span>${money(refund)}</span></div><div><span>Tax refunded</span><span>${money(taxR)}</span></div><div><span>COGS reversed (back to inventory)</span><span>${money(cogs)}</span></div>${st.kind === 'Exchange' ? html`<div><span>Replacement incl. tax</span><span>${money(replTotal)}</span></div>` : ''}
        <div class="grand"><span>${due >= 0 ? 'Customer pays' : 'Refund to customer'}</span><span>${money(Math.abs(due))}</span></div></div></div>`);
  };
  m.el.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.q !== undefined) { const x = st.lines[t.dataset.q]; x.qty = Math.min(x.max, Math.max(0, Number(t.value) || 0)); }
    if (t.dataset.r !== undefined) { const x = st.lines[t.dataset.r]; x.reason_code = t.value; x.disposition = /^QF/.test(t.value) ? 'Quality Hold' : 'Restock'; }
    if (t.dataset.d !== undefined) st.lines[t.dataset.d].disposition = t.value;
    if (t.dataset.rq !== undefined) st.repl[t.dataset.rq].qty = Math.max(1, Number(t.value) || 1);
    if (t.hasAttribute('data-loc')) st.location_id = Number(t.value);
    if (t.hasAttribute('data-notes')) { st.notes = t.value; return; }
    draw();
  });
  m.el.addEventListener('click', e => {
    const t = e.target.closest('[data-kind],[data-addrepl],[data-rrm]'); if (!t) return;
    if (t.dataset.kind) { st.kind = t.dataset.kind; draw(); }
    if (t.hasAttribute('data-addrepl')) pickItem({ title: 'Replacement item', filter: i => i.sellable, onPick: it => { st.repl.push({ item_id: it.id, qty: 1 }); draw(); } });
    if (t.dataset.rrm !== undefined) { st.repl.splice(Number(t.dataset.rrm), 1); draw(); }
  });
  draw();
  m.el.querySelector('[data-go]').addEventListener('click', async () => {
    const lines = st.lines.filter(x => x.qty > 0).map(x => ({ so_line_id: x.so_line_id, qty: x.qty, reason_code: x.reason_code, disposition: x.disposition || 'Restock' }));
    if (!lines.length) return toast('Enter a quantity to return', 'error');
    if (lines.some(l => !l.reason_code)) return toast('Every returned item needs a reason code', 'error');
    try {
      const r = await POST('/api/returns', { order_id: o.id, kind: st.kind, location_id: st.location_id, notes: st.notes, lines, new_lines: st.repl });
      m.close(); toast(`${r.number} processed — inventory, revenue and COGS adjusted`, 'ok'); open.return(r.id); render();
    } catch (e) { errToast(e); }
  });
}

// =============== CUSTOMERS ===============
const Customers = {
  title: 'Customers',
  async render() {
    setScanHandler(null);
    const rows = await GET('/api/customers');
    return html`${pageHead('Relationships', 'Customers', 'Retail clients and designer-trade accounts. Trade accounts receive an automatic trade discount.', html`<button class="btn" data-new>${icon('plus')} Add customer</button>`)}
      <div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Type</th><th>Email</th><th>Phone</th><th class="num">Orders</th><th class="num">Lifetime sales</th></tr></thead><tbody>
      ${rows.map(c => html`<tr class="click" data-c="${c.id}"><td class="strong">${c.name}</td><td>${badge(c.kind, c.kind === 'Trade' ? 'b-brass' : '')}</td><td>${c.email || ''}</td><td class="nowrap">${c.phone || ''}</td><td class="num">${c.orders}</td><td class="num">${money(c.lifetime)}</td></tr>`)}</tbody></table></div></div>`;
  },
  after(view) {
    $('[data-new]', view).addEventListener('click', () => customerForm());
    on(view, '[data-c]', 'click', async (e, t) => {
      const id = Number(t.dataset.c);
      const [orders, cs] = await Promise.all([GET(`/api/orders?limit=500`), GET('/api/customers')]);
      const c = cs.find(x => x.id === id);
      drawer({ eyebrow: c.kind, title: c.name, body: html`<dl class="spec"><dt>Email</dt><dd>${c.email || '—'}</dd><dt>Phone</dt><dd>${c.phone || '—'}</dd><dt>Address</dt><dd>${c.address || '—'}</dd><dt>Lifetime</dt><dd>${money(c.lifetime)}</dd></dl><button class="btn ghost sm" data-edit>Edit</button>
        <h4 style="margin-top:20px">Orders</h4><table class="t compact"><tbody>${orders.filter(o => o.customer_id === id).map(o => html`<tr class="click" data-open="order:${o.id}"><td>${o.number}</td><td>${date(o.order_date)}</td><td>${badge(o.status)}</td><td class="num">${money(o.total)}</td></tr>`)}</tbody></table>` }).el.querySelector('[data-edit]').addEventListener('click', () => customerForm(c));
    });
  },
};
function customerForm(c) {
  c = c || { kind: 'Retail' };
  const m = modal({ title: c.id ? 'Edit customer' : 'New customer', body: html`<form data-f><label class="field"><span>Name</span><input name="name" value="${c.name || ''}" required></label><div class="form-grid"><label class="field"><span>Type</span><select name="kind">${['Retail', 'Trade'].map(k => html`<option value="${k}" ${k === c.kind ? 'selected' : ''}>${k}</option>`)}</select></label><label class="field"><span>Phone</span><input name="phone" value="${c.phone || ''}"></label></div><label class="field"><span>Email</span><input name="email" type="email" value="${c.email || ''}"></label><label class="field"><span>Address</span><input name="address" value="${c.address || ''}"></label></form>`, foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Save</button>` });
  m.el.querySelector('[data-go]').addEventListener('click', async () => { const f = m.el.querySelector('[data-f]'); if (!f.reportValidity()) return; try { c.id ? await PUT(`/api/customers/${c.id}`, formData(f)) : await POST('/api/customers', formData(f)); const { reloadMeta } = await import('../core.js'); await reloadMeta(); m.close(); toast('Customer saved', 'ok'); render(); } catch (e) { errToast(e); } });
}

// =============== INQUIRIES ===============
const Inquiries = {
  title: 'Inquiries',
  async render() {
    setScanHandler(null);
    const rows = await GET('/api/inquiries');
    return html`${pageHead('Client care', 'Product Inquiries', 'Questions sent from the storefront. Answers appear in the customer’s account.')}
      ${rows.map(q => html`<div class="card" style="margin-bottom:14px"><div class="card-head">${badge(q.status)}<h3>${q.item_name || 'General question'}</h3><span class="muted small">${q.name} · ${q.email} · ${dt(q.date)}</span>${q.status === 'Open' ? html`<div class="actions"><button class="btn sm" data-reply="${q.id}">Reply</button></div>` : ''}</div>
        <p>${q.message}</p>${q.response ? html`<p class="note green" style="margin:0"><b>${q.responder || 'Staff'}:</b> ${q.response}</p>` : ''}</div>`)}`;
  },
  after(view) {
    on(view, '[data-reply]', 'click', (e, t) => {
      const m = modal({ title: 'Reply to inquiry', body: html`<textarea data-r placeholder="Your answer…" style="min-height:140px"></textarea>`, foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Send reply</button>` });
      m.el.querySelector('[data-go]').addEventListener('click', async () => { try { await POST(`/api/inquiries/${t.dataset.reply}/respond`, { response: m.el.querySelector('[data-r]').value }); m.close(); toast('Reply sent', 'ok'); render(); } catch (err) { errToast(err); } });
    });
  },
};

export function registerSales() {
  route(/^#\/staff\/?$/, Dashboard, { layout: 'staff', nav: '#/staff', roles: ['manager'] });
  route(/^#\/staff\/pos$/, POS, { layout: 'staff', nav: '#/staff/pos', roles: STAFF });
  route(/^#\/staff\/orders$/, Orders, { layout: 'staff', nav: '#/staff/orders', roles: STAFF });
  route(/^#\/staff\/returns$/, Returns, { layout: 'staff', nav: '#/staff/returns', roles: STAFF });
  route(/^#\/staff\/customers$/, Customers, { layout: 'staff', nav: '#/staff/customers', roles: STAFF });
  route(/^#\/staff\/inquiries$/, Inquiries, { layout: 'staff', nav: '#/staff/inquiries', roles: STAFF });
}
