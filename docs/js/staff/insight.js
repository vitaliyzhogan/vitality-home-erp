import { state, GET, POST, html, raw, money, money0, qty, pct, date, dateShort, badge, toast, errToast, modal, open, link, icon, $, $$, on, formData, itemCell, route, go, render, chart, PALETTE, setScanHandler, isManager, today, csv } from '../core.js';
import { pageHead, rangeBar, wireRange } from './common.js';
import { newPO } from './ops.js';
import { localeTag } from '../i18n.js';
// 24 distinct, on-brand colours for category charts (enough that no two categories share a colour)
const CAT_COLORS = [...PALETTE, '#d4b98c', '#9b7148', '#6f8a7a', '#c98b6b', '#56657f', '#a89a4e', '#8c4a5c', '#bfae95', '#3f6b63', '#e0a458', '#6b5a7a', '#9aa6ad', '#b5523b', '#7d8f4e', '#5c3d2e', '#d9c7e0'];

const STAFF = ['manager', 'associate'];
const tabsH = (base, cur, list) => html`<div class="tabs">${list.map(([k, l]) => html`<a href="${base}?tab=${k}" class="${cur === k ? 'active' : ''}">${l}</a>`)}</div>`;
let F = {};

// =============== FINANCE ===============
const Finance = {
  title: 'Finance',
  async render(view, params) {
    setScanHandler(null);
    const tab = params.tab || 'pnl';
    const head = pageHead('Financial reporting', 'Finance', 'Every figure is computed live from sales, returns, receipts, production and adjustments. Make a sale or a return anywhere and refresh — these numbers move.');
    const t = tabsH('#/staff/finance', tab, [['pnl', 'Profit & Loss'], ['valuation', 'Inventory valuation'], ['turnover', 'Inventory turnover'], ['payables', 'Payables'], ['expenses', 'Expenses']]);
    if (tab === 'pnl') {
      const { from, to, bar } = rangeBar(params, { def: 'mtd' });
      const [p, m] = await Promise.all([GET(`/api/finance/pnl?from=${from}&to=${to}`), GET('/api/finance/monthly?months=6')]);
      F.monthly = m.map(x => ({ ...x, label: new Date(x.month + '-15T12:00:00Z').toLocaleString(localeTag(), { month: 'short', year: '2-digit', timeZone: 'UTC' }) }));
      const row = (l, v, o = {}) => html`<tr class="${o.cls || ''}"><td style="padding-left:${o.indent ? 34 : 10}px">${l}${o.note ? html` <span class="muted small">${o.note}</span>` : ''}</td><td class="num ${o.bold ? 'strong' : ''}">${v < 0 ? `(${money(-v)})` : money(v)}</td><td class="num muted small">${o.pct !== undefined && p.net_sales ? pct(o.pct / p.net_sales) : ''}</td></tr>`;
      return html`${head}${t}${bar}<div class="grid g2"><div class="card"><div class="card-head"><div><div class="caps">${date(from)} – ${date(to)}</div><h3>Income statement</h3></div></div>
        <table class="t"><tbody>${row('Gross sales', p.gross_sales, { note: `${p.orders} orders · ${qty(p.units)} units` })}${row('Less: discounts', -p.discounts, { indent: 1 })}${row('Less: sales returns & allowances', -p.returns, { indent: 1, note: `${p.return_count} returns` })}
        ${row('Net sales', p.net_sales, { bold: 1, cls: 'strong', pct: p.net_sales })}${row('Cost of goods sold', -p.cogs, { indent: 1, note: `${money0(p.cogs_sales)} sold − ${money0(p.cogs_reversed)} returned`, pct: p.cogs })}
        ${row('Gross profit', p.gross_profit, { bold: 1, pct: p.gross_profit })}<tr><td colspan="3" class="caps muted tiny" style="padding-top:16px">Operating expenses</td></tr>
        ${p.opex.map(e => row(e.label, -e.amount, { indent: 1, note: e.computed ? '(from inventory ledger)' : '', pct: e.amount }))}${row('Total operating expenses', -p.total_opex, { bold: 1, pct: p.total_opex })}
        <tr><td class="serif" style="font-size:20px">Operating income</td><td class="num serif" style="font-size:22px;color:${p.operating_income >= 0 ? 'var(--sage)' : 'var(--rust)'}">${p.operating_income < 0 ? `(${money(-p.operating_income)})` : money(p.operating_income)}</td><td class="num muted small">${pct(p.net_margin)}</td></tr></tbody></table>
        <p class="muted small" style="margin-top:14px">Memo: sales tax collected ${money(p.sales_tax_collected)} (a liability, excluded from revenue). Revenue is recognized when an order is fulfilled; COGS uses weighted-average cost at the moment of sale.</p></div>
        <div class="card"><div class="card-head"><div><div class="caps">Last 6 months</div><h3>Monthly performance</h3></div></div><div class="chart-box"><canvas data-m></canvas></div>
          <div class="table-wrap" style="margin-top:14px"><table class="t compact"><thead><tr><th>Month</th><th class="num">Net sales</th><th class="num">COGS</th><th class="num">Gross margin</th><th class="num">Opex</th><th class="num">Operating income</th></tr></thead><tbody>${F.monthly.map(x => html`<tr><td>${x.label}</td><td class="num">${money0(x.net_sales)}</td><td class="num">${money0(x.cogs)}</td><td class="num">${pct(x.gross_margin)}</td><td class="num">${money0(x.total_opex)}</td><td class="num" style="color:${x.operating_income >= 0 ? 'var(--sage)' : 'var(--rust)'}">${money0(x.operating_income)}</td></tr>`)}</tbody></table></div></div></div>`;
    }
    if (tab === 'valuation') {
      const v = await GET('/api/finance/valuation');
      F.val = v;
      return html`${head}${t}<div class="kpis"><div class="kpi"><div class="label">Inventory at cost</div><div class="value">${money0(v.total)}</div><div class="delta">${v.method}</div></div><div class="kpi sage"><div class="label">At retail</div><div class="value">${money0(v.retail_value)}</div><div class="delta">${pct(1 - v.total / v.retail_value)} potential margin</div></div>
        <div class="kpi slate"><div class="label">Ledger check</div><div class="value">${money0(v.ledger_total)}</div><div class="delta">Σ value of every inventory transaction</div></div></div>
        <div class="grid g2" style="margin-bottom:22px"><div class="card"><h3>By location</h3><table class="t"><tbody>${v.locations.map(l => html`<tr><td>${l.name}</td><td class="num">${qty(l.qty)} units</td><td class="num strong">${money(l.value)}</td></tr>`)}</tbody></table></div>
          <div class="card"><h3>By category</h3><div class="cat-split"><div class="cat-donut"><canvas data-cat></canvas><div class="cat-total"><span class="tiny muted">${v.categories.length} categories</span><b>${money0(v.total)}</b></div></div>
            <ul class="cat-legend">${v.categories.map((c, i) => html`<li data-cati="${i}"><i style="background:${CAT_COLORS[i % CAT_COLORS.length]}"></i><span class="nm">${c.category}</span><span class="pc">${pct(c.value / v.total)}</span></li>`)}</ul></div></div></div>
        <div class="card flat"><div class="card-head"><h3>By item</h3><div class="actions"><button class="btn ghost sm" data-csv>${icon('download')} CSV</button></div></div><div class="table-wrap"><table class="t compact"><thead><tr><th>Item</th><th>Category</th><th class="num">Qty</th><th class="num">Avg cost (WAC)</th><th class="num">Value</th><th class="num">% of total</th></tr></thead><tbody>
          ${v.items.map(i => html`<tr><td>${link('item', i.id, i.name)} <span class="muted small">${i.sku}</span></td><td>${i.category}</td><td class="num">${qty(i.qty)}</td><td class="num">${money(i.avg_cost)}</td><td class="num">${money(i.value)}</td><td class="num">${pct(i.value / v.total)}</td></tr>`)}</tbody></table></div>
          <p class="muted small" style="margin-top:10px">Weighted average cost: each receipt re-averages unit cost = (on-hand qty × current avg + received qty × receipt cost) ÷ new qty. Sales, transfers and adjustments move stock out at the current average.</p></div>`;
    }
    if (tab === 'turnover') {
      const { from, to, bar } = rangeBar(params, { def: '6m' });
      const tv = await GET(`/api/finance/turnover?from=${from}&to=${to}`);
      F.tv = tv;
      return html`${head}${t}${bar}<div class="kpis"><div class="kpi"><div class="label">Annualized turnover</div><div class="value">${tv.annual_turns}×</div><div class="delta">${tv.period_turns}× over ${tv.days} days</div></div><div class="kpi wine"><div class="label">Days of inventory</div><div class="value">${tv.days_on_hand ?? '—'}</div><div class="delta">365 ÷ annual turns</div></div>
        <div class="kpi slate"><div class="label">Average inventory</div><div class="value">${money0(tv.avg_inventory)}</div><div class="delta">mean of ${tv.snapshots.length} month-end snapshots</div></div><div class="kpi sage"><div class="label">GMROI</div><div class="value">${tv.gmroi}</div><div class="delta">annual gross margin $ per $ of inventory</div></div></div>
        <div class="grid g2"><div class="card"><h3>Calculation</h3><div class="formula"><div><span class="f">Turnover</span> = COGS ÷ average inventory = ${money0(tv.cogs)} ÷ ${money0(tv.avg_inventory)} = ${tv.period_turns}×</div><div>Annualized = ${tv.period_turns} × 365 ÷ ${tv.days} = <b>${tv.annual_turns}×</b></div></div>
          <h4 style="margin-top:16px">Inventory value snapshots (from ledger)</h4><div class="chart-box sm"><canvas data-snap></canvas></div></div>
          <div class="card"><h3>By category</h3><table class="t compact"><thead><tr><th>Category</th><th class="num">COGS</th><th class="num">Avg inventory</th><th class="num">Turns / yr</th><th class="num">Days</th></tr></thead><tbody>${tv.categories.map(c => html`<tr><td>${c.category}</td><td class="num">${money0(c.cogs)}</td><td class="num">${money0(c.avg_inventory)}</td><td class="num strong">${c.annual_turns}×</td><td class="num">${c.days_on_hand ?? '—'}</td></tr>`)}</tbody></table></div></div>`;
    }
    if (tab === 'payables') {
      const rows = await GET('/api/finance/payables');
      return html`${head}${t}<div class="kpis"><div class="kpi"><div class="label">Total owed</div><div class="value">${money0(rows.reduce((s, r) => s + r.balance, 0))}</div></div><div class="kpi wine"><div class="label">Overdue</div><div class="value">${money0(rows.filter(r => r.overdue).reduce((s, r) => s + r.balance, 0))}</div></div><div class="kpi sage"><div class="label">Due in 7 days</div><div class="value">${money0(rows.filter(r => !r.overdue && r.due_date <= addD(7)).reduce((s, r) => s + r.balance, 0))}</div></div></div>
        <div class="card flat"><table class="t"><thead><tr><th>PO</th><th>Supplier</th><th>Terms</th><th>Due</th><th class="num">Received value</th><th class="num">Paid</th><th class="num">Balance</th><th></th></tr></thead><tbody>${rows.map(r => html`<tr><td>${link('po', r.id, r.number)}</td><td>${r.supplier}</td><td>Net ${r.terms_days}</td><td style="${r.overdue ? 'color:var(--rust);font-weight:500' : ''}">${date(r.due_date)} ${r.overdue ? badge('Overdue', 'b-red') : ''}</td><td class="num">${money(r.received_value)}</td><td class="num">${money(r.paid_amount)}</td><td class="num strong">${money(r.balance)}</td><td><button class="btn sm" data-pay="${r.id}" data-amt="${r.balance}">Pay</button></td></tr>`)}</tbody></table></div>`;
    }
    const { from, to, bar } = rangeBar(params, { def: '90d' });
    const ex = await GET(`/api/expenses?from=${from}&to=${to}`);
    return html`${head}${t}${bar}<div class="card flat"><div class="card-head"><h3>Operating expenses</h3><div class="actions"><button class="btn sm" data-addx>${icon('plus')} Record expense</button></div></div><table class="t"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th class="num">Amount</th></tr></thead><tbody>${ex.map(e => html`<tr><td>${date(e.date)}</td><td>${e.category}</td><td>${e.description}</td><td class="num">${money(e.amount)}</td></tr>`)}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${money(ex.reduce((s, e) => s + e.amount, 0))}</td></tr></tfoot></table></div>`;
  },
  after(view, params) {
    const tab = params.tab || 'pnl';
    wireRange(view, params, `#/staff/finance?tab=${tab}`.split('?')[0]);
    if (tab === 'pnl') chart($('[data-m]', view), { type: 'bar', data: { labels: F.monthly.map(x => x.label), datasets: [{ label: 'Net sales', data: F.monthly.map(x => x.net_sales), backgroundColor: '#7a2e26cc' }, { label: 'Gross profit', data: F.monthly.map(x => x.gross_profit), backgroundColor: PALETTE[1] }, { type: 'line', label: 'Operating income', data: F.monthly.map(x => x.operating_income), borderColor: PALETTE[2], backgroundColor: PALETTE[2], tension: .3 }] }, options: { scales: { y: { ticks: { callback: v => '$' + v / 1000 + 'k' } }, x: { grid: { display: false } } } } });
    if (tab === 'valuation') {
      // the legend is plain HTML beside the doughnut (wraps into as many rows as needed, so no category is ever cut off)
      const cc = chart($('[data-cat]', view), { type: 'doughnut', data: { labels: F.val.categories.map(c => c.category), datasets: [{ data: F.val.categories.map(c => c.value), backgroundColor: F.val.categories.map((_, i) => CAT_COLORS[i % CAT_COLORS.length]), borderColor: '#fbf8f3', borderWidth: 1.5 }] }, options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => ` ${money0(x.raw)} · ${pct(x.raw / F.val.total)}` } } }, cutout: '64%' } });
      const hl = i => { if (!cc) return; const a = i === null ? [] : [{ datasetIndex: 0, index: i }]; cc.setActiveElements(a); cc.tooltip.setActiveElements(a, { x: 0, y: 0 }); cc.update(); };
      $$('[data-cati]', view).forEach(li => { li.addEventListener('mouseenter', () => hl(+li.dataset.cati)); li.addEventListener('mouseleave', () => hl(null)); });
      $('[data-csv]', view).addEventListener('click', () => csv('inventory-valuation.csv', F.val.items, [{ label: 'SKU', key: 'sku' }, { label: 'Item', key: 'name' }, { label: 'Category', key: 'category' }, { label: 'Qty', key: 'qty' }, { label: 'Avg cost', key: 'avg_cost' }, { label: 'Value', key: 'value' }]));
    }
    if (tab === 'turnover') chart($('[data-snap]', view), { type: 'line', data: { labels: F.tv.snapshots.map(s => dateShort(s.date)), datasets: [{ label: 'Inventory value', data: F.tv.snapshots.map(s => s.value), borderColor: PALETTE[0], backgroundColor: '#7a2e2622', fill: true, tension: .3 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: v => '$' + Math.round(v / 1000) + 'k' } } } } });
    on(view, '[data-pay]', 'click', async (e, t) => { const amt = prompt('Payment amount', Number(t.dataset.amt).toFixed(2)); if (!amt) return; try { await POST(`/api/pos/${t.dataset.pay}/pay`, { amount: Number(amt) }); toast('Payment recorded', 'ok'); render(); } catch (err) { errToast(err); } });
    const ax = $('[data-addx]', view);
    if (ax) ax.addEventListener('click', () => {
      const m = modal({ title: 'Record expense', body: html`<form data-f><div class="form-grid"><label class="field"><span>Date</span><input type="date" name="date" value="${today()}"></label><label class="field"><span>Category</span><select name="category">${['Occupancy', 'Payroll', 'Marketing', 'Utilities & services', 'Delivery & installation', 'Other'].map(c => html`<option value="${c}">${c}</option>`)}</select></label><label class="field"><span>Amount</span><input name="amount" type="number" step="0.01" required></label></div><label class="field"><span>Description</span><input name="description"></label></form>`, foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Save</button>` });
      m.el.querySelector('[data-go]').addEventListener('click', async () => { const f = m.el.querySelector('[data-f]'); if (!f.reportValidity()) return; try { await POST('/api/expenses', formData(f)); m.close(); toast('Expense recorded', 'ok'); render(); } catch (e) { errToast(e); } });
    });
  },
};
function addD(n) { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

// =============== REPORTS ===============
const Reports = {
  title: 'Reports',
  async render(view, params) {
    setScanHandler(null);
    const tab = params.tab || 'sales';
    const head = pageHead('Management reporting', 'Reports', 'Operational reports for managers. All are computed from stored transactions and export to CSV.');
    const t = tabsH('#/staff/reports', tab, [['sales', 'Sales by period'], ['top', 'Top sellers'], ['low', 'Low stock & reorder'], ['location', 'Inventory by location'], ['suppliers', 'Supplier performance'], ['returns', 'Returns & quality']]);
    if (tab === 'sales') {
      const { from, to, bar } = rangeBar(params, { def: '90d' });
      const g = params.group || 'week';
      const rows = F.sales = await GET(`/api/reports/sales?from=${from}&to=${to}&group=${g}`);
      const tot = k => rows.reduce((s, r) => s + r[k], 0);
      return html`${head}${t}${bar}<div class="chips" style="margin-bottom:16px">${['day', 'week', 'month'].map(x => html`<button class="chip ${g === x ? 'active' : ''}" data-group="${x}">By ${x}</button>`)}<button class="btn ghost sm" data-csv style="margin-left:auto">${icon('download')} CSV</button></div>
        <div class="card" style="margin-bottom:22px"><div class="chart-box"><canvas data-c></canvas></div></div>
        <div class="card flat"><div class="table-wrap"><table class="t compact"><thead><tr><th>${g === 'week' ? 'Week of' : g}</th><th class="num">Orders</th><th class="num">Units</th><th class="num">Gross sales</th><th class="num">Returns</th><th class="num">Net sales</th><th class="num">COGS</th><th class="num">Gross profit</th><th class="num">Margin</th></tr></thead><tbody>
        ${rows.slice().reverse().map(r => html`<tr><td>${g === 'month' ? r.period : date(r.period)}</td><td class="num">${r.orders}</td><td class="num">${qty(r.units)}</td><td class="num">${money(r.gross_sales)}</td><td class="num">${r.returns ? money(-r.returns) : ''}</td><td class="num strong">${money(r.net_sales)}</td><td class="num">${money(r.cogs)}</td><td class="num">${money(r.gross_profit)}</td><td class="num">${pct(r.margin)}</td></tr>`)}</tbody>
        <tfoot><tr><td>Total</td><td class="num">${tot('orders')}</td><td class="num">${qty(tot('units'))}</td><td class="num">${money(tot('gross_sales'))}</td><td class="num">${money(-tot('returns'))}</td><td class="num">${money(tot('net_sales'))}</td><td class="num">${money(tot('cogs'))}</td><td class="num">${money(tot('gross_profit'))}</td><td class="num">${pct(tot('gross_profit') / (tot('net_sales') || 1))}</td></tr></tfoot></table></div></div>`;
    }
    if (tab === 'top') {
      const { from, to, bar } = rangeBar(params, { def: '90d' });
      const rows = F.top = await GET(`/api/reports/top?from=${from}&to=${to}&limit=15`);
      return html`${head}${t}${bar}<div class="card flat"><div class="card-head"><h3>Top 15 by revenue (net of returns)</h3><div class="actions"><button class="btn ghost sm" data-csv>${icon('download')} CSV</button></div></div><table class="t"><thead><tr><th>#</th><th>Item</th><th class="num">Units</th><th class="num">Revenue</th><th class="num">COGS</th><th class="num">Gross profit</th><th class="num">Margin</th><th style="width:20%"></th></tr></thead><tbody>
        ${rows.map((r, i) => html`<tr><td class="serif" style="font-size:20px">${i + 1}</td><td>${itemCell(r, r.category)}</td><td class="num">${qty(r.units)}</td><td class="num strong">${money(r.revenue)}</td><td class="num">${money(r.cogs)}</td><td class="num">${money(r.gross_profit)}</td><td class="num">${pct(r.margin)}</td><td><div class="bar"><i style="width:${Math.round(r.revenue / rows[0].revenue * 100)}%"></i></div></td></tr>`)}</tbody></table></div>`;
    }
    if (tab === 'low') {
      const rows = F.low = await GET('/api/reports/low-stock');
      return html`${head}${t}<div class="card flat"><div class="card-head"><div><div class="caps">Inventory position ≤ reorder point, or on hand ≤ ROP</div><h3>Low stock with suggested order quantities</h3></div><div class="actions"><button class="btn ghost sm" data-csv>${icon('download')} CSV</button></div></div>
        <div class="table-wrap"><table class="t"><thead><tr><th>Item</th><th>Supplier</th><th class="num">On hand</th><th class="num">On order</th><th class="num">Committed</th><th class="num">Position</th><th class="num">ROP</th><th class="num">EOQ</th><th class="num">Suggested qty</th><th>Order by</th><th>Stock-out</th><th></th></tr></thead><tbody>
        ${rows.map(r => html`<tr><td>${itemCell(r)}</td><td class="small">${r.supplier || 'Workroom'}</td><td class="num">${qty(r.on_hand)}</td><td class="num">${qty(r.on_order)}</td><td class="num">${qty(r.committed)}</td><td class="num strong">${qty(r.inventory_position)}</td><td class="num">${r.reorder_point}</td><td class="num">${r.eoq}</td><td class="num strong">${r.suggested_qty || '—'}</td>
          <td class="nowrap" style="${r.reorder_now ? 'color:var(--rust);font-weight:500' : ''}">${r.reorder_now ? 'Today' : date(r.order_by)}</td><td class="nowrap small">${date(r.stockout_date)}</td><td>${r.suggested_qty ? html`<button class="btn sm" data-o='${JSON.stringify({ id: r.id, q: r.suggested_qty, m: r.made_in_house })}'>${r.made_in_house ? 'Build' : 'Order'}</button>` : html`<span class="badge b-blue">covered by open PO</span>`}</td></tr>`)}</tbody></table></div>
        <p class="muted small" style="margin-top:10px">Order-by date = today if position ≤ ROP, otherwise today + (position − ROP) ÷ daily usage. Stock-out = today + on hand ÷ daily usage.</p></div>`;
    }
    if (tab === 'location') {
      const inv = F.inv = await GET('/api/inventory');
      const byCat = {};
      for (const r of inv.rows) for (const l of inv.locations) { byCat[r.category] = byCat[r.category] || {}; byCat[r.category][l.id] = (byCat[r.category][l.id] || 0) + r.qty[l.id] * r.avg_cost; }
      return html`${head}${t}<div class="grid g4" style="margin-bottom:22px">${inv.locations.map(l => html`<div class="kpi ${l.sellable ? '' : 'wine'}"><div class="label">${l.name}</div><div class="value">${money0(inv.rows.reduce((s, r) => s + r.qty[l.id] * r.avg_cost, 0))}</div><div class="delta">${qty(inv.rows.reduce((s, r) => s + r.qty[l.id], 0))} units · ${inv.rows.filter(r => r.qty[l.id] > 0).length} SKUs</div></div>`)}</div>
        <div class="card flat"><div class="card-head"><h3>Value by category and location (at cost)</h3><div class="actions"><a class="btn ghost sm" href="#/staff/inventory">Item detail</a></div></div><table class="t"><thead><tr><th>Category</th>${inv.locations.map(l => html`<th class="num">${l.code}</th>`)}<th class="num">Total</th></tr></thead><tbody>
        ${Object.entries(byCat).map(([c, v]) => html`<tr><td>${c}</td>${inv.locations.map(l => html`<td class="num">${v[l.id] ? money0(v[l.id]) : '—'}</td>`)}<td class="num strong">${money0(Object.values(v).reduce((s, x) => s + x, 0))}</td></tr>`)}</tbody></table></div>`;
    }
    if (tab === 'suppliers') {
      const cards = F.sup = await GET('/api/scorecards');
      return html`${head}${t}<div class="card" style="margin-bottom:22px"><h3>Average actual vs quoted lead time</h3><div class="chart-box"><canvas data-lt></canvas></div></div>
        <div class="card flat"><table class="t"><thead><tr><th>Supplier</th><th class="num">POs</th><th class="num">Quoted LT</th><th class="num">Actual LT</th><th class="num">Variance</th><th class="num">On-time</th><th class="num">Fill rate</th><th class="num">Owed</th><th class="num">Score</th><th>Verdict</th></tr></thead><tbody>
        ${cards.map(c => html`<tr><td>${link('supplier', c.id, c.name)}</td><td class="num">${c.po_count}</td><td class="num">${c.quoted_lead_days}d</td><td class="num">${c.avg_actual_lead_days ?? '—'}d</td><td class="num" style="${c.lead_time_variance > 0 ? 'color:var(--rust)' : ''}">${c.lead_time_variance > 0 ? '+' : ''}${c.lead_time_variance ?? ''}</td><td class="num">${pct(c.on_time_rate, 0)}</td><td class="num">${pct(c.fill_rate)}</td><td class="num">${money0(c.owed)}</td><td class="num strong">${c.score}</td><td>${badge(c.verdict)}</td></tr>`)}</tbody></table></div>`;
    }
    const { from, to, bar } = rangeBar(params, { def: '6m' });
    const r = F.ret = await GET(`/api/reports/returns?from=${from}&to=${to}`);
    return html`${head}${t}${bar}<div class="kpis"><div class="kpi"><div class="label">Return rate</div><div class="value">${pct(r.return_rate)}</div><div class="delta">${qty(r.units_returned)} of ${qty(r.units_sold)} units sold</div></div><div class="kpi wine"><div class="label">Quality failure rate</div><div class="value">${pct(r.quality_rate)}</div><div class="delta">${qty(r.quality_units)} units with QF- codes</div></div></div>
      <div class="grid g2"><div class="card"><h3>By reason code</h3><table class="t"><thead><tr><th>Code</th><th>Reason</th><th class="num">Returns</th><th class="num">Units</th><th class="num">Value</th></tr></thead><tbody>${r.reasons.map(x => html`<tr><td class="mono">${x.reason_code}</td><td>${x.label} ${x.quality ? badge('Quality', 'b-red') : ''}</td><td class="num">${x.returns}</td><td class="num">${x.units}</td><td class="num">${money(x.value)}</td></tr>`)}</tbody></table></div>
        <div class="card"><h3>Quality vs customer-driven</h3><div class="chart-box sm"><canvas data-q></canvas></div></div></div>`;
  },
  after(view, params) {
    const tab = params.tab || 'sales';
    wireRange(view, params, '#/staff/reports');
    if (tab === 'sales') {
      on(view, '[data-group]', 'click', (e, t) => { const p = new URLSearchParams(params); p.set('group', t.dataset.group); go(`#/staff/reports?${p}`); });
      chart($('[data-c]', view), { type: 'bar', data: { labels: F.sales.map(r => r.period.length > 7 ? dateShort(r.period) : r.period), datasets: [{ label: 'Net sales', data: F.sales.map(r => r.net_sales), backgroundColor: '#7a2e26cc' }, { type: 'line', label: 'Gross profit', data: F.sales.map(r => r.gross_profit), borderColor: PALETTE[1], pointRadius: 0, tension: .3 }] }, options: { scales: { y: { ticks: { callback: v => '$' + Math.round(v / 1000) + 'k' } }, x: { grid: { display: false } } } } });
      $('[data-csv]', view).addEventListener('click', () => csv('sales-by-period.csv', F.sales, ['period', 'orders', 'units', 'gross_sales', 'returns', 'net_sales', 'cogs', 'gross_profit', 'margin'].map(k => ({ label: k, key: k }))));
    }
    if (tab === 'top') $('[data-csv]', view).addEventListener('click', () => csv('top-sellers.csv', F.top, ['sku', 'name', 'category', 'units', 'revenue', 'cogs', 'gross_profit', 'margin'].map(k => ({ label: k, key: k }))));
    if (tab === 'low') {
      $('[data-csv]', view).addEventListener('click', () => csv('low-stock.csv', F.low, ['sku', 'name', 'supplier', 'on_hand', 'on_order', 'committed', 'inventory_position', 'reorder_point', 'eoq', 'suggested_qty', 'order_by', 'stockout_date'].map(k => ({ label: k, key: k }))));
      on(view, '[data-o]', 'click', (e, t) => { const o = JSON.parse(t.dataset.o); o.m ? go(`#/staff/production?new=1&item=${o.id}&qty=${o.q}`) : newPO({ item: o.id, qty: o.q }); });
    }
    if (tab === 'suppliers') chart($('[data-lt]', view), { type: 'bar', data: { labels: F.sup.map(c => c.name.split(' ')[0]), datasets: [{ label: 'Quoted lead time (days)', data: F.sup.map(c => c.quoted_lead_days), backgroundColor: PALETTE[4] }, { label: 'Average actual (days)', data: F.sup.map(c => c.avg_actual_lead_days), backgroundColor: PALETTE[0] }] } });
    if (tab === 'returns') chart($('[data-q]', view), { type: 'doughnut', data: { labels: ['Quality failure', 'Customer-driven'], datasets: [{ data: [F.ret.quality_units, F.ret.units_returned - F.ret.quality_units], backgroundColor: [PALETTE[0], PALETTE[1]] }] }, options: { cutout: '60%' } });
  },
};

export function registerInsight() {
  route(/^#\/staff\/finance$/, Finance, { layout: 'staff', nav: '#/staff/finance', roles: ['manager'] });
  route(/^#\/staff\/reports$/, Reports, { layout: 'staff', nav: '#/staff/reports', roles: STAFF });
}
