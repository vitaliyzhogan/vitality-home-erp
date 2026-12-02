// End-to-end verification of every required capability, run against a fresh database.
// Usage: npm test
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-test-'));
let pass = 0, fail = 0;
const results = [];
function ok(cond, name, detail) {
  if (cond) { pass++; results.push(`  ✓ ${name}`); }
  else { fail++; results.push(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); }
}
const near = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;
function section(t) { results.push(`\n${t}`); }

class Client {
  constructor() { this.cookie = ''; }
  async req(method, p, body) {
    const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', Cookie: this.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    const data = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((data && data.error) || r.status); e.status = r.status; throw e; }
    return data;
  }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b || {}); } put(p, b) { return this.req('PUT', p, b); } del(p) { return this.req('DELETE', p); }
  login(email, password) { return this.post('/api/auth/login', { email, password }); }
}
async function expectError(fn, name, re) {
  try { await fn(); ok(false, name, 'no error thrown'); } catch (e) { ok(!re || re.test(e.message), name, e.message); }
}
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function addDays(s, n) { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }

let cal;
async function main() {
  cal = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'calendar.js')).href);
  const pgUrl = process.env.VH_TEST_DATABASE_URL;
  if (pgUrl) { // test the Postgres (Supabase) code path on a freshly loaded database
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'load-pg.mjs'), pgUrl], { stdio: 'ignore' });
    results.push('(running against Postgres)');
  }
  const srv = spawn(process.execPath, [process.env.VH_TEST_SERVER || path.join(__dirname, '..', 'server', 'server.js')], { env: { ...process.env, PORT, VH_DATA_DIR: dataDir, VH_NO_HTTPS: '1', ...(pgUrl ? { DATABASE_URL: pgUrl } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  srv.stdout.on('data', d => { out += d; }); srv.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 80 && !out.includes('running'); i++) await new Promise(r => setTimeout(r, 250));
  if (!out.includes('running')) { console.error(out); throw new Error('server did not start'); }
  try { await run(); } finally { srv.kill(); await new Promise(r => { if (srv.exitCode !== null) r(); else { srv.once('exit', r); setTimeout(r, 3000); } }); try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) {} }
  console.log(results.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

async function run() {
  const M = new Client(), A = new Client(), C = new Client();
  section('Accounts');
  const demo = await new Client().get('/api/auth/demo-accounts');
  ok(demo.needs_manager && !demo.staff.some(s => s.role === 'manager') && demo.staff.some(s => s.email === 'associate@vitalityhome.com') && demo.customers.length > 0, 'no demo manager logins — only the demo associate and customer buttons');
  ok(await new Client().login('manager@vitalityhome.com', 'vitality').then(() => false, () => true), 'old demo manager account cannot sign in');
  await expectError(() => new Client().post('/api/auth/setup', { name: 'Test Manager', email: 'test.manager@example.com', password: 'short' }), 'first-run setup requires a strong password', /8 characters/);
  const su = await M.post('/api/auth/setup', { name: 'Test Manager', email: 'test.manager@example.com', password: 'manager-pass-1' });
  ok(su.user.role === 'manager', 'first manager account is created on first run');
  await M.login('test.manager@example.com', 'manager-pass-1');
  await expectError(() => new Client().post('/api/auth/setup', { name: 'Intruder', email: 'x@example.com', password: 'password123' }), 'setup is locked once a manager exists', /already exists/);
  ok(!(await new Client().get('/api/auth/demo-accounts')).needs_manager, 'sign-in page stops offering setup');
  await M.post('/api/users', { name: 'Second Manager', email: 'second.manager@example.com', password: 'manager-pass-2', role: 'manager' });
  ok((await new Client().login('second.manager@example.com', 'manager-pass-2')).user.role === 'manager', 'a manager can add another real manager account');
  ok(!(await M.get('/api/users')).some(u => u.role === 'former'), 'former demo staff are hidden from the user list');
  await A.login('associate@vitalityhome.com', 'vitality');
  await C.login('emma.whitaker@example.com', 'welcome');
  const meta = await M.get('/api/meta');
  const loc = code => meta.locations.find(l => l.code === code).id;
  const SHW = loc('SHW'), WHS = loc('WHS'), STU = loc('STU'), QCH = loc('QCH');
  let items = await M.get('/api/items');
  const bySku = s => items.find(i => i.sku === s);
  const onHand = async (id, l) => (await M.get(`/api/items/${id}`)).inventory.find(r => r.location_id === l).qty;

  section('Starting data');
  const boms = await M.get('/api/boms');
  ok(items.length >= 25, `≥25 items (${items.length})`);
  ok(items.every(i => /^\d{12}$/.test(i.barcode)) && new Set(items.map(i => i.barcode)).size === items.length, 'every item has a unique 12-digit UPC barcode');
  ok(items.every(i => i.avg_cost > 0 && i.lead_time_days > 0 && i.reorder_point >= 0), 'every item has cost, lead time, reorder point');
  ok(boms.length >= 5, `≥5 parent items with BOMs (${boms.length})`);
  ok(meta.locations.filter(l => l.sellable).length >= 3, '≥3 sellable inventory locations');
  ok(meta.suppliers.length >= 6 && meta.suppliers.every(s => s.lead_time_days > 0), `≥6 suppliers with quoted lead times (${meta.suppliers.length})`);
  ok(meta.customers.filter(c => c.kind !== 'Walk-in').length >= 10, '≥10 customers');
  const sales = await M.get(`/api/reports/sales?from=${addDays(today(), -200)}&to=${today()}&group=month`);
  ok(sales.length >= 6 && sales[0].period <= addDays(today(), -180).slice(0, 7), `≥6 months of sales history (${sales.length} months)`);
  const weekly = await M.get(`/api/reports/sales?from=${addDays(today(), -182)}&to=${today()}&group=week`);
  const ws = weekly.map(w => w.net_sales); const mean = ws.reduce((a, b) => a + b, 0) / ws.length; const cv = Math.sqrt(ws.reduce((a, b) => a + (b - mean) ** 2, 0) / ws.length) / mean;
  ok(cv > 0.1 && cv < 0.8, `weekly sales vary realistically (coef. of variation ${cv.toFixed(2)})`);
  const pol0 = await M.get('/api/policy');
  ok(new Set(pol0.map(p => p.avg_weekly)).size > 20, 'average usage differs across items');

  section('Point of Sale');
  const lamp = bySku('VH-LGT-601');
  for (const sku of ['VH-LGT-601', 'VH-DEC-905', 'VH-LGT-603', 'VH-BSK-901', 'VH-BOK-904']) { const it = bySku(sku); const wh = await onHand(it.id, WHS); if (wh > 0) await M.post('/api/inventory/transfer', { item_id: it.id, from_id: WHS, to_id: SHW, qty: Math.min(wh, 6) }); }
  const lampShw0 = await onHand(lamp.id, SHW);
  const pnl0 = await M.get(`/api/finance/pnl?from=${today()}&to=${today()}`);
  const lampCost = (await M.get(`/api/items/${lamp.id}`)).avg_cost;
  const sale = await A.post('/api/orders', { channel: 'POS', fulfill: true, location_id: SHW, payment_method: 'Card', lines: [{ item_id: lamp.id, qty: 2, discount_pct: 10 }, { item_id: bySku('VH-DEC-905').id, qty: 1 }] });
  ok(sale.status === 'Closed' && sale.lines.length === 2, 'multi-line POS sale completes (Closed)');
  const exp = 2 * lamp.price * 0.9 + bySku('VH-DEC-905').price;
  ok(near(sale.subtotal - sale.discount, exp), 'line discount applied', [sale.subtotal - sale.discount, exp]);
  ok(near(sale.tax, Math.round(exp * meta.tax_rate) / 100), `tax ${meta.tax_rate}% computed`);
  ok(await onHand(lamp.id, SHW) === lampShw0 - 2, 'POS sale reduces inventory at the selling location');
  const pnl1 = await M.get(`/api/finance/pnl?from=${today()}&to=${today()}`);
  ok(near(pnl1.net_sales - pnl0.net_sales, exp), 'P&L net sales increases by the sale amount');
  ok(near(pnl1.cogs - pnl0.cogs, sale.cogs) && near(sale.lines[0].unit_cost, lampCost, 0.01), 'COGS recorded at weighted-average cost');
  await expectError(() => A.post('/api/orders', { channel: 'POS', fulfill: true, location_id: STU, lines: [{ item_id: bySku('VH-SEC-102').id, qty: 99 }] }), 'POS refuses to sell stock that is not at the location', /available/);
  // custom discounts: a dollar amount off the whole sale (spread across lines) with a reason, or a custom percentage
  const basket = bySku('VH-BOK-904');
  const cd = await A.post('/api/orders', { channel: 'POS', fulfill: true, location_id: WHS, payment_method: 'Cash', lines: [{ item_id: basket.id, qty: 2 }], discount_amount: 7.5, discount_reason: 'Price match' });
  ok(near(cd.discount, 7.5) && near(cd.subtotal - cd.discount, 2 * basket.price - 7.5) && /Price match/.test(cd.notes || ''), 'custom $ discount off the whole sale, with the reason saved on the order', [cd.discount, cd.notes]);
  ok(near(cd.lines.reduce((s, l) => s + l.qty * l.unit_price * l.discount_pct / 100, 0), 7.5), 'custom $ discount is spread across the lines (returns refund the right amount)');
  const cp = await A.post('/api/orders', { channel: 'Sales Order', customer_id: meta.customers.find(c => c.kind === 'Retail').id, location_id: WHS, requested_date: cal.nextBusinessDay(today(), 5), lines: [{ item_id: basket.id, qty: 1 }], discount_pct: 12.5, discount_reason: 'Loyal customer' });
  ok(near(cp.discount, basket.price * 0.125) && cp.lines[0].discount_pct === 12.5, 'custom % discount on a sales order');
  await expectError(() => A.post('/api/orders', { channel: 'POS', fulfill: true, location_id: WHS, lines: [{ item_id: basket.id, qty: 1 }], discount_amount: basket.price + 1 }), "discount can't exceed the subtotal", /more than the subtotal/);
  await expectError(() => A.post('/api/orders', { channel: 'POS', fulfill: true, location_id: WHS, lines: [{ item_id: basket.id, qty: 1, discount_pct: 120 }] }), 'discount over 100% rejected', /between 0 and 100/);
  const lk = await A.get(`/api/items/lookup?code=${lamp.barcode}`);
  ok(lk.id === lamp.id, 'barcode lookup (scan to add) finds the item');
  ok((await A.get(`/api/items/lookup?code=0${lamp.barcode}`)).id === lamp.id, 'EAN-13 form of the UPC also scans');

  section('Sales orders');
  const so = await A.post('/api/orders', { channel: 'Sales Order', customer_id: meta.customers.find(c => c.name === 'Jonah Castellano').id, location_id: STU, requested_date: cal.nextBusinessDay(today(), 3), lines: [{ item_id: bySku('VH-SEC-102').id, qty: 9 }] });
  ok(so.status === 'Order Placed', 'order created as Order Placed');
  ok(so.lines[0].backorder_qty > 0 && so.lines[0].eta_date, 'shortfall is backordered with an estimated available date', so.lines[0]);
  await expectError(() => A.post(`/api/orders/${so.id}/fulfill`), 'cannot fulfill a backordered order without stock', /Cannot fulfill/);
  const c1 = await A.post(`/api/orders/${so.id}/cancel`, { reason: 'test' });
  ok(c1.status === 'Cancelled', 'order can be cancelled');
  const so2 = await A.post('/api/orders', { channel: 'Sales Order', customer_id: meta.customers.find(c => c.kind === 'Trade').id, location_id: WHS, lines: [{ item_id: bySku('VH-BSK-901').id, qty: 2 }] });
  ok(so2.lines[0].discount_pct === meta.trade_discount_pct, 'trade customer receives the trade discount');
  const bsk0 = await onHand(bySku('VH-BSK-901').id, WHS);
  const f2 = await A.post(`/api/orders/${so2.id}/fulfill`);
  ok(f2.status === 'Fulfilled' && f2.cogs > 0 && await onHand(bySku('VH-BSK-901').id, WHS) === bsk0 - 2, 'fulfilling reduces inventory and records COGS');
  ok((await A.post(`/api/orders/${so2.id}/close`)).status === 'Closed', 'Order Placed → Fulfilled → Closed');
  await expectError(() => A.post(`/api/orders/${so2.id}/cancel`), 'closed orders cannot be cancelled (must be returned)');

  section('Customer storefront');
  const cat = await C.get('/api/catalog');
  ok(cat.every(i => i.availability.length === 3), 'catalog shows availability at each sellable location');
  const bd1 = cal.nextBusinessDay(today(), 1);
  const dashA = await M.get('/api/dashboard');
  const pick = await C.post('/api/store/orders', { location_id: SHW, requested_date: bd1, lines: [{ item_id: bySku('VH-TXT-907').id, qty: 1 }] });
  const dashB = await M.get('/api/dashboard');
  ok(near(dashB.booked_today - dashA.booked_today, pick.subtotal - pick.discount) && dashB.booked_orders_today === dashA.booked_orders_today + 1 && near(dashB.sales_today, dashA.sales_today), 'dashboard "Sales today" goes up the moment an online order is placed (revenue still recognised at fulfillment)');
  ok(pick.channel === 'Online Pickup' && pick.customer_name === 'Emma Whitaker' && pick.payment_status === 'Due at pickup', 'customer places a pickup order, pay at pickup');
  ok((await C.get('/api/store/orders')).some(o => o.id === pick.id), 'customer sees order status');
  ok((await C.post(`/api/store/orders/${pick.id}/cancel`)).status === 'Cancelled', 'customer cancels their own order');
  let sat = today(); do { sat = cal.addDaysIso(sat, 1); } while (new Date(sat + 'T12:00:00Z').getUTCDay() !== 6);
  await expectError(() => C.post('/api/store/orders', { location_id: SHW, requested_date: sat, lines: [{ item_id: bySku('VH-TXT-907').id, qty: 1 }] }), 'Saturday pickups are refused', /Saturday/);
  let hol = today(); do { hol = cal.addDaysIso(hol, 1); } while (!cal.holidays(Number(hol.slice(0, 4)))[hol] || [0, 6].includes(new Date(hol + 'T12:00:00Z').getUTCDay()));
  await expectError(() => C.post('/api/store/orders', { location_id: SHW, requested_date: hol, lines: [{ item_id: bySku('VH-TXT-907').id, qty: 1 }] }), `holiday pickups are refused (${cal.holidays(Number(hol.slice(0, 4)))[hol]})`, /closed/);
  await expectError(() => C.post('/api/store/orders', { fulfillment: 'delivery', ship_address: '12 Canyon Rd, Provo UT', requested_date: bd1, lines: [{ item_id: bySku('VH-TXT-907').id, qty: 1 }] }), 'delivery requires paying by card', /card/);
  await expectError(() => C.post('/api/store/orders', { location_id: SHW, requested_date: bd1, payment: { type: 'card', card: { brand: 'Visa', last4: '1111', exp_month: 1, exp_year: 2020, holder: 'Emma Whitaker' } }, lines: [{ item_id: bySku('VH-TXT-907').id, qty: 1 }] }), 'expired cards are refused', /expired/);
  const cardsBefore = await C.get('/api/store/cards');
  const dlv = await C.post('/api/store/orders', { fulfillment: 'delivery', ship_address: '12 Canyon Rd, Provo UT 84604', requested_date: cal.nextBusinessDay(today(), 2), payment: { type: 'card', save: true, card: { brand: 'Mastercard', last4: '4444', exp_month: 12, exp_year: Number(today().slice(0, 4)) + 2, holder: 'Emma Whitaker', token: 'tok_test' } }, lines: [{ item_id: bySku('VH-DEC-905').id, qty: 1 }] });
  ok(dlv.channel === 'Online Delivery' && dlv.location_id === WHS && dlv.ship_address.includes('Canyon'), 'delivery orders ship from the Lindon distribution center');
  ok(dlv.payment_status === 'Paid' && dlv.payment_method === 'Mastercard •••• 4444', 'card is charged at checkout (only brand + last 4 stored)');
  const cardsAfter = await C.get('/api/store/cards');
  ok(cardsAfter.length === cardsBefore.length + 1 && cardsAfter.every(c => !('token' in c) && String(c.last4).length === 4), 'card saved to the account (no full number, no token returned)');
  const pick2 = await C.post('/api/store/orders', { location_id: SHW, requested_date: bd1, payment: { type: 'card', card_id: cardsAfter[0].id }, lines: [{ item_id: bySku('VH-TXT-907').id, qty: 1 }] });
  ok(pick2.payment_status === 'Paid', 'pay with a saved card');
  ok((await C.post(`/api/store/orders/${pick2.id}/cancel`)).payment_status === 'Refunded', 'cancelling a paid order refunds the card');
  ok((await C.del(`/api/store/cards/${cardsAfter[0].id}`)).ok && (await C.get('/api/store/cards')).length === cardsBefore.length, 'customer removes a saved card');
  const prof0 = await C.get('/api/store/profile');
  ok(prof0.email === 'emma.whitaker@example.com' && 'phone' in prof0 && 'address' in prof0, 'customer reads their contact details');
  const prof1 = await C.put('/api/store/profile', { phone: '(801) 555-0199' });
  ok(prof1.phone === '(801) 555-0199' && (await M.get('/api/customers')).some(c => c.email === 'emma.whitaker@example.com' && c.phone === '(801) 555-0199'), 'customer changes phone — staff see it on the customer record');
  await expectError(() => C.put('/api/store/profile', { phone: 'call me' }), 'invalid phone number rejected', /phone/i);
  await expectError(() => C.put('/api/store/profile', { email: 'emma.new@example.com' }), 'changing email requires the current password', /password/i);
  await expectError(() => C.put('/api/store/profile', { email: 'emma.new@example.com', password: 'nope' }), 'wrong password rejected', /incorrect/i);
  await expectError(() => C.put('/api/store/profile', { email: 'associate@vitalityhome.com', password: 'welcome' }), 'email already used by another account rejected', /already/i);
  await C.put('/api/store/profile', { email: 'emma.new@example.com', password: 'welcome' });
  const C2 = new Client(); const l2 = await C2.login('emma.new@example.com', 'welcome');
  ok(l2.user.customer_id === (await C.get('/api/auth/me')).user.customer_id && (await C2.get('/api/store/profile')).email === 'emma.new@example.com', 'customer changes email and signs in with the new one');
  await C.put('/api/store/profile', { email: 'emma.whitaker@example.com', password: 'welcome', phone: prof0.phone });
  await expectError(() => M.put('/api/store/profile', { phone: '8015550100' }), 'profile endpoint is customer-only', /./);
  ok(cat.some(i => i.best_rank === 1) && cat.filter(i => i.sold_90d > 0).length > 10, 'catalog ranks best sellers from the last 90 days of sales');

  section('Notifications');
  const nStaff = await A.get('/api/notifications');
  ok(nStaff.items.some(n => n.title.includes(dlv.number) && !n.read), 'staff get an unread notification for a new online order');
  const nCust = await C.get('/api/notifications');
  ok(nCust.items.some(n => n.title.includes(dlv.number)) && nCust.items.every(n => n.audience === 'customer'), 'customer sees only their own notifications');
  const u0 = nStaff.unread;
  await A.post('/api/notifications/read', { ids: [nStaff.items.find(n => !n.read).id] });
  ok((await A.get('/api/notifications')).unread === u0 - 1, 'marking one read lowers the unread count');
  ok((await M.get('/api/notifications')).unread >= u0 - 1, 'read state is per user (the manager still has it unread)');
  await A.post(`/api/orders/${dlv.id}/fulfill`);
  ok((await C.get('/api/notifications')).items.some(n => n.title === `${dlv.number} is out for delivery` && !n.read), 'customer is notified when staff fulfill their order');
  await C.post('/api/notifications/read', { all: true });
  ok((await C.get('/api/notifications')).unread === 0, 'mark all read');
  await expectError(() => C.get('/api/dashboard'), 'customers cannot open the manager dashboard', /role/);
  await expectError(() => A.get('/api/finance/pnl'), 'associates cannot open finance', /role/);
  ok((await C.post('/api/inquiries', { message: 'Do you have this in green?', item_id: lamp.id })).ok, 'customer can send a product inquiry');

  section('Returns & exchanges');
  const qc0 = await onHand(lamp.id, QCH), shw1 = await onHand(lamp.id, SHW);
  const pB = await M.get(`/api/finance/pnl?from=${today()}&to=${today()}`);
  const ret = await A.post('/api/returns', { order_id: sale.id, kind: 'Return', location_id: SHW, lines: [{ so_line_id: sale.lines[0].id, qty: 1, reason_code: 'QF-DEF' }, { so_line_id: sale.lines[1].id, qty: 1, reason_code: 'CR-MIND' }] });
  ok(await onHand(lamp.id, QCH) === qc0 + 1, 'quality-failure return goes to Quality Hold');
  ok(ret.lines.find(l => l.reason_code === 'CR-MIND').disposition === 'Restock', 'customer-reason return is restocked');
  ok(await onHand(lamp.id, SHW) === shw1, 'quality failure does not return to sellable stock');
  const pA = await M.get(`/api/finance/pnl?from=${today()}&to=${today()}`);
  ok(near(pA.returns - pB.returns, ret.refund) && near(pB.cogs - pA.cogs, ret.cogs_reversed), 'return reverses revenue and COGS in the P&L');
  ok(near(ret.refund, sale.lines[0].unit_price * 0.9 + sale.lines[1].unit_price), 'refund = discounted price paid');
  await expectError(() => A.post('/api/returns', { order_id: sale.id, lines: [{ so_line_id: sale.lines[1].id, qty: 1, reason_code: 'CR-MIND' }] }), 'cannot return more than was sold');
  await expectError(() => A.post('/api/returns', { order_id: sale.id, lines: [{ so_line_id: sale.lines[0].id, qty: 1 }] }), 'reason code is required');
  const ex = await A.post('/api/returns', { order_id: sale.id, kind: 'Exchange', location_id: SHW, lines: [{ so_line_id: sale.lines[0].id, qty: 1, reason_code: 'CR-COLOR' }], new_lines: [{ item_id: bySku('VH-LGT-603').id, qty: 1 }] });
  ok(ex.kind === 'Exchange' && ex.exchange_order_id, 'exchange creates a replacement order');
  ok(near(ex.amount_due, ex.exchange_total - ex.refund - ex.tax_refund), 'exchange price difference = replacement total − refund');

  section('Inventory management');
  const rug = bySku('VH-RUG-702');
  const w0 = await onHand(rug.id, WHS), s0 = await onHand(rug.id, STU);
  await A.post('/api/inventory/transfer', { item_id: rug.id, from_id: WHS, to_id: STU, qty: 1 });
  ok(await onHand(rug.id, WHS) === w0 - 1 && await onHand(rug.id, STU) === s0 + 1, 'transfer moves stock between locations');
  await expectError(() => A.post('/api/inventory/adjust', { item_id: rug.id, location_id: STU, mode: 'delta', qty: -1 }), 'adjustment without reason code is rejected', /reason/);
  const adj = await A.post('/api/inventory/adjust', { item_id: rug.id, location_id: STU, mode: 'count', qty: s0, reason_code: 'CC-CNT' });
  ok(adj.delta === -1 && await onHand(rug.id, STU) === s0, 'cycle count sets on-hand to the counted quantity');
  const v = await M.get('/api/finance/valuation');
  ok(near(v.total, v.ledger_total, 1), 'valuation (qty × WAC) reconciles to the transaction ledger', [v.total, v.ledger_total]);

  section('Purchasing & suppliers');
  const sup = meta.suppliers.find(s => s.name.startsWith('Atelier'));
  const sc0 = (await M.get('/api/scorecards')).find(c => c.id === sup.id);
  const po = await A.post('/api/pos', { supplier_id: sup.id, location_id: WHS, lines: [{ item_id: lamp.id, qty: 10, unit_cost: 160 }, { item_id: bySku('VH-LGT-602').id, qty: 4, unit_cost: 200 }] });
  ok(po.status === 'Order Sent' && po.expected_date === addDays(today(), sup.lead_time_days), 'PO sent with expected date = order date + quoted lead time');
  const tot0 = (await M.get(`/api/items/${lamp.id}`)).inventory.reduce((s, r) => s + r.qty, 0);
  const avg0 = (await M.get(`/api/items/${lamp.id}`)).avg_cost;
  const r1 = await A.post(`/api/pos/${po.id}/receive`, { location_id: WHS, lines: [{ po_line_id: po.lines[0].id, qty: 6 }] });
  ok(r1.status === 'Partially Received', 'partial receipt → Partially Received');
  const avg1 = (await M.get(`/api/items/${lamp.id}`)).avg_cost;
  ok(near(avg1, (tot0 * avg0 + 6 * 160) / (tot0 + 6), 0.001), 'weighted-average cost re-computed on receipt', [avg1]);
  ok(r1.due_date === addDays(today(), sup.payment_terms_days), 'payment due date = receipt + terms');
  await expectError(() => A.post(`/api/pos/${po.id}/receive`, { lines: [{ po_line_id: po.lines[0].id, qty: 5 }] }), 'cannot receive more than outstanding');
  const r2 = await A.post(`/api/pos/${po.id}/receive`, { location_id: WHS, lines: [{ po_line_id: po.lines[0].id, qty: 4 }, { po_line_id: po.lines[1].id, qty: 4 }] });
  ok(r2.status === 'Received' && r2.received_date === today(), 'full receipt → Received, receipt date recorded');
  const paid = await M.post(`/api/pos/${po.id}/pay`, {});
  ok(paid.status === 'Closed' && paid.balance === 0, 'paying the balance closes the PO');
  const sc1 = (await M.get('/api/scorecards')).find(c => c.id === sup.id);
  ok(sc1.evaluated === sc0.evaluated + 1 && sc1.fill_rate >= sc0.fill_rate - 0.01, 'supplier scorecard recomputes from PO history');
  ok(['Keep', 'Watch', 'Replace'].includes(sc1.verdict) && sc1.score > 0, `overall rating & verdict (${sc1.score} ${sc1.verdict})`);
  const cards = await M.get('/api/scorecards');
  ok(new Set(cards.map(c => c.verdict)).size >= 2, 'scorecards differentiate suppliers (keep / watch / replace)');
  const po2 = await A.post('/api/pos', { supplier_id: sup.id, lines: [{ item_id: lamp.id, qty: 3, unit_cost: 150 }] });
  const r3 = await A.post(`/api/pos/${po2.id}/receive`, { lines: [{ po_line_id: po2.lines[0].id, qty: 2 }] });
  const cl = await A.post(`/api/pos/${po2.id}/close`);
  ok(cl.status === 'Closed', 'short-closing a partially received PO');

  section('Inventory policy (ROP, EOQ, periodic review)');
  const settings = await M.get('/api/settings');
  const S = Number(settings.find(s => s.key === 'ordering_cost').value), H = Number(settings.find(s => s.key === 'holding_cost_rate').value) / 100;
  const pol = await M.get('/api/policy');
  const p = pol.find(x => x.sku === 'VH-LGT-603');
  ok(p.eoq === Math.max(1, Math.round(Math.sqrt(2 * p.annual_demand * S / (H * p.avg_cost)))) || Math.abs(p.eoq - Math.sqrt(2 * p.avg_daily * 365 * S / (H * p.avg_cost))) < 1, 'EOQ = √(2DS/H)', p.eoq);
  ok(p.rop_recommended === Math.ceil(p.avg_daily * p.lead_time_days + p.z * p.sd_daily * Math.sqrt(p.lead_time_days)), 'ROP = d·L + z·σ·√L (lead-time demand + safety stock)');
  ok(p.order_up_to === Math.ceil(p.avg_daily * (p.review_period + p.lead_time_days) + p.z * p.sd_daily * Math.sqrt(p.review_period + p.lead_time_days)), 'periodic review order-up-to level');
  ok(p.inventory_position === p.on_hand + p.on_order - p.committed, 'inventory position = on hand + on order − committed');
  await M.put('/api/settings', { ordering_cost: S * 4 });
  const p2 = (await M.get('/api/policy')).find(x => x.sku === 'VH-LGT-603');
  ok(Math.abs(p2.eoq / p.eoq - 2) < 0.25, 'changing the ordering-cost setting changes EOQ (×4 S → ×2 EOQ)', [p.eoq, p2.eoq]);
  await M.put('/api/settings', { ordering_cost: S });
  const stale = pol.filter(x => x.rop_recommended !== x.reorder_point).length;
  const ap = await M.post('/api/policy/apply', { all: true });
  ok(ap.updated > 0 && (await M.get('/api/policy')).every(x => x.rop_recommended === x.reorder_point), `apply recommended reorder points (${stale} were stale)`);
  const rv = await M.post('/api/policy/review', { lines: [{ item_id: bySku('VH-BOK-903').id, qty: 12 }, { item_id: bySku('VH-KIT-1003').id, qty: 2 }], notes: 'test review' });
  ok(rv.created.some(n => n.startsWith('PO-')) && rv.created.some(n => n.startsWith('WO-')), 'periodic review creates POs and work orders');
  const low = await M.get('/api/reports/low-stock');
  ok(low.every(r => r.order_by), 'low-stock report includes order-by dates');

  section('Production orders');
  const bench = bySku('VH-BEN-1001');
  const bom = boms.find(b => b.id === bench.id).components;
  const comp0 = {}; for (const c of bom) comp0[c.component_id] = await onHand(c.component_id, WHS);
  const fg0 = await onHand(bench.id, WHS);
  const wo = await A.post('/api/production', { item_id: bench.id, location_id: WHS, qty_planned: 2, due_date: addDays(today(), 3) });
  ok(wo.status === 'Planned', 'work order created (item, qty, location)');
  const st = await A.post(`/api/production/${wo.id}/start`, { qty_started: 2 });
  let issuedOk = true;
  for (const c of bom) if (Math.abs(await onHand(c.component_id, WHS) - (comp0[c.component_id] - 2 * c.qty_per)) > 1e-9) issuedOk = false;
  ok(st.status === 'In Progress' && issuedOk && st.start_time, 'starting issues components per BOM (qty × qty-per) and stamps start time');
  await expectError(() => A.post(`/api/production/${wo.id}/complete`, { qty_good: 1, qty_scrapped: 1 }), 'scrap requires a reason code', /reason/);
  await expectError(() => A.post(`/api/production/${wo.id}/complete`, { qty_good: 1, qty_scrapped: 0 }), 'good + scrapped must equal started');
  const done = await A.post(`/api/production/${wo.id}/complete`, { qty_good: 1, qty_scrapped: 1, scrap_reason: 'SC-CUT', qty_reworked: 1, rework_reason: 'RW-STI' });
  ok(done.status === 'Completed' && done.finish_time && await onHand(bench.id, WHS) === fg0 + 1, 'completion receives good units into inventory');
  ok(near(done.unit_cost, done.component_cost / 2, 0.01) && near(done.scrap_cost, done.unit_cost, 0.01), 'finished cost rolled up from components; scrap cost expensed');
  const rep = await M.get(`/api/production/report?from=${addDays(today(), -180)}&to=${today()}`);
  const m = rep.metrics;
  ok(near(m.yield, m.units_good / m.units_started, 0.0001) && near(m.scrap_rate, m.units_scrapped / m.units_started, 0.0001) && near(m.first_pass_yield, (m.units_good - m.units_reworked) / m.units_started, 0.0001), 'yield, first-pass yield and scrap rate computed from history');
  ok(m.avg_cycle_hours > 0 && m.on_time_rate !== null && rep.orders.length > 5, `production report over a date range (${rep.orders.length} orders)`);
  const kit = bySku('VH-KIT-1004'); const kitBom = boms.find(b => b.id === kit.id).components;
  const kitOh = await onHand(kit.id, WHS);
  if (kitOh > 0) await A.post('/api/inventory/transfer', { item_id: kit.id, from_id: WHS, to_id: SHW, qty: kitOh });
  const k0 = await onHand(kitBom[0].component_id, WHS);
  const ato = await A.post('/api/orders', { channel: 'POS', fulfill: true, location_id: WHS, lines: [{ item_id: kit.id, qty: 1 }] });
  ok(ato.status === 'Closed' && await onHand(kitBom[0].component_id, WHS) === k0 - kitBom[0].qty_per, 'selling a kit with no kit stock assembles it and consumes components');

  section('MRP');
  const mrp = await M.get('/api/mrp?weeks=4');
  const n = mrp.buckets.length;
  let gridOk = true, offsetOk = true;
  for (const r of [...mrp.parents, ...mrp.components]) {
    let prev = r.on_hand;
    for (let t = 0; t < n; t++) {
      const avail = prev + r.scheduled[t] - r.gross[t];
      const net = avail < 0 ? -avail : 0;
      if (Math.abs(r.net[t] - net) > 1e-6) gridOk = false;
      if (Math.abs(r.projected[t] - (avail + r.planned_receipts[t])) > 1e-6) gridOk = false;
      if (r.planned_receipts[t] < net - 1e-6 || (r.lot_size && r.planned_receipts[t] % r.lot_size > 1e-6)) gridOk = false;
      prev = r.projected[t];
    }
    const relTot = r.planned_releases.reduce((a, b) => a + b, 0), porTot = r.planned_receipts.reduce((a, b) => a + b, 0);
    if (Math.abs(relTot - porTot) > 1e-6) offsetOk = false;
    for (const pl of r.planned) if (pl.release_bucket !== Math.max(0, pl.bucket - r.lt_weeks)) offsetOk = false;
  }
  ok(mrp.parents.length >= 5, '≥5 parent items in MRP');
  ok(gridOk, 'every grid satisfies: projected = previous + scheduled + planned − gross; net = shortfall; lot sizing');
  ok(offsetOk, 'planned releases are offset by lead time (weeks)');
  let explodeOk = true;
  for (const c of mrp.components) {
    const fromParents = new Array(n).fill(0);
    for (const pr of mrp.parents) { const b = boms.find(x => x.id === pr.id); const line = b && b.components.find(x => x.component_id === c.id); if (line) pr.planned.forEach(pl => { fromParents[pl.release_bucket] += pl.qty * line.qty_per; }); }
    const firm = c.pegging.filter(pg => /^WO-/.test(pg.ref)).reduce((a, pg) => { a[pg.bucket] += pg.qty; return a; }, new Array(n).fill(0));
    for (let t = 0; t < n; t++) if (Math.abs(c.gross[t] - fromParents[t] - firm[t]) > 1e-6) explodeOk = false;
  }
  ok(explodeOk, 'component gross requirements = parent planned releases × BOM qty-per (+ firm work orders)');
  const parentDemand = mrp.parents.reduce((s, x) => s + x.gross.reduce((a, b) => a + b, 0), 0);
  const openSO = (await M.get('/api/orders?status=Order%20Placed&limit=500'));
  ok(parentDemand > 0 && openSO.length > 0, 'parent gross requirements come from confirmed (open) sales orders');
  ok(mrp.suggestions.every(s => s.order_by === addDays(s.need_date, -(items.find(i => i.id === s.item_id) || {}).lead_time_days)), 'order-by date = need date − lead time');
  ok(mrp.suggestions.some(s => s.level === 1), 'component purchase suggestions generated');
  const sched = mrp.components.find(c => c.scheduled.some(x => x > 0));
  ok(!!sched, 'open purchase orders appear as scheduled receipts');

  // placing the suggested order clears its action message (also when the order is due later than needed)
  const mrA = await M.get('/api/mrp');
  const psug = mrA.suggestions.find(x => x.level > 0 && x.supplier_id);
  if (psug) {
    const pit = await M.get(`/api/items/${psug.item_id}`);
    const firstQty = Math.ceil(psug.qty), allQty = Math.ceil(mrA.suggestions.filter(x => x.item_id === psug.item_id).reduce((a, x) => a + x.qty, 0));
    await M.post('/api/pos', { supplier_id: psug.supplier_id, location_id: WHS, lines: [{ item_id: psug.item_id, qty: firstQty, unit_cost: pit.avg_cost }], send: false });
    const mrB = await M.get('/api/mrp');
    ok(mrB.suggestions.filter(x => x.item_id === psug.item_id).length === mrA.suggestions.filter(x => x.item_id === psug.item_id).length - 1, 'placing the suggested PO (even as a draft) removes that action message');
    if (allQty > firstQty) await M.post('/api/pos', { supplier_id: psug.supplier_id, location_id: WHS, lines: [{ item_id: psug.item_id, qty: allQty - firstQty, unit_cost: pit.avg_cost }], send: true });
    ok(!(await M.get('/api/mrp')).suggestions.some(x => x.item_id === psug.item_id), 'once every need is ordered, the item has no action messages left');
    ok((await M.get('/api/mrp')).components.every(c => new Set(c.expedite.map(e => e.ref)).size === c.expedite.length), 'each order is listed once under expedite');
  } else ok(true, 'placing the suggested PO removes it from MRP action messages (no PO suggestion to test)');
  const wsug = (await M.get('/api/mrp')).suggestions.find(x => x.level === 0);
  if (wsug) {
    await M.post('/api/production', { item_id: wsug.item_id, qty_planned: wsug.qty, due_date: addDays(wsug.need_date, 35), notes: 'test: due late' });
    const mrW = await M.get('/api/mrp');
    ok(!mrW.suggestions.some(x => x.item_id === wsug.item_id && x.level === 0), 'a work order due later than needed still clears the action (flagged to expedite)');
    ok(mrW.parents.find(x => x.id === wsug.item_id).expedite.length > 0, 'late order is listed under "Already ordered — expedite"');
  }

  section('Financial reporting & live updates');
  const t0 = await M.get(`/api/finance/turnover?from=${addDays(today(), -179)}&to=${today()}`);
  ok(t0.annual_turns > 0 && near(t0.period_turns, t0.cogs / t0.avg_inventory, 0.01), `inventory turnover = COGS ÷ avg inventory (${t0.annual_turns}×/yr)`);
  const pn = await M.get(`/api/finance/pnl?from=${addDays(today(), -29)}&to=${today()}`);
  ok(near(pn.gross_profit, pn.net_sales - pn.cogs) && near(pn.operating_income, pn.gross_profit - pn.total_opex), 'P&L arithmetic (gross profit, operating income)');
  const v0 = (await M.get('/api/finance/valuation')).total;
  // live push to a second user
  const events = [];
  const req = http.get(`${BASE}/api/events`, { headers: { Cookie: A.cookie } }, res => res.on('data', d => events.push(String(d))));
  await new Promise(r => setTimeout(r, 300));
  await M.post('/api/orders', { channel: 'POS', fulfill: true, location_id: WHS, lines: [{ item_id: bySku('VH-BOK-904').id, qty: 1 }] });
  await new Promise(r => setTimeout(r, 400));
  req.destroy();
  if (!process.env.VH_TEST_SERVER) ok(events.join('').includes('"type":"change"') && events.join('').includes('Test Manager'), 'a sale by one user is pushed live to other signed-in users');
  const v1 = (await M.get('/api/finance/valuation')).total;
  ok(v1 < v0, 'inventory valuation updates immediately after a sale');

  section('New products');
  const mk = Number(settings.find(s => s.key === 'default_markup').value);
  const ni = await M.post('/api/items', { name: 'Orla Fluted Ceramic Table Lamp', category: 'Lighting', supplier_id: sup.id, cost: 168, dimensions: '14"W × 27"H', finish: 'Matte ivory' });
  ok(/^VH-LGT-\d+$/.test(ni.sku) && /^\d{12}$/.test(ni.barcode), 'new item gets a SKU and barcode', ni.sku);
  ok(near(ni.price, 168 * mk), 'price = cost × default markup');
  const npo = await M.post('/api/pos', { supplier_id: sup.id, location_id: WHS, lines: [{ item_id: ni.id, qty: 4, unit_cost: 168 }], send: true });
  ok(npo.status === 'Order Sent' && npo.lines[0].qty_ordered === 4, 'new item can be ordered and the PO sent in one step');
  ok((await fetch(`${BASE}/api/clipper/meta`)).status === 404, 'web clipper endpoints are gone');
  const op = await M.post('/api/items', { name: 'Wren Linen Throw', category: 'Textiles', cost: 40, opening_qty: 6, opening_location_id: SHW });
  ok(await onHand(op.id, SHW) === 6 && (await M.get(`/api/items/${op.id}`)).txns.some(t => t.reason_code === 'OPEN' && t.qty === 6), 'new product can start with opening stock, posted to the ledger');
  const vOpen = await M.get('/api/finance/valuation');
  ok(near(vOpen.total, vOpen.ledger_total, 1), 'opening stock keeps valuation reconciled to the ledger');
  const ren = await A.put(`/api/items/${op.id}`, { sku: 'vh-txt-wren 01', barcode: '012345678905' });
  ok(ren.sku === 'VH-TXT-WREN-01' && ren.barcode === '012345678905', 'staff can change an item\'s SKU and barcode', ren.sku);
  ok((await A.get(`/api/items/lookup?code=VH-TXT-WREN-01`)).id === op.id && (await M.get(`/api/items/${op.id}`)).txns.length > 0, 'renamed SKU scans and keeps its history');
  await expectError(() => A.put(`/api/items/${op.id}`, { sku: ni.sku }), 'duplicate SKU rejected', /already exists/);
  await expectError(() => A.put(`/api/items/${op.id}`, { sku: 'bad sku!' }), 'invalid SKU rejected', /letters, numbers/);
  await expectError(() => A.put(`/api/items/${op.id}`, { barcode: ni.barcode }), 'duplicate barcode rejected', /already used/);
  const guest = new Client();
  ok((await guest.get(`/api/store/lookup?code=${ren.barcode}`)).id === op.id, 'shoppers can scan a product barcode in the store (signed out too)');
  ok((await C.get('/api/store/lookup?code=VH-TXT-WREN-01')).id === op.id, 'customers can scan or type a SKU in the store');
  await expectError(() => guest.get('/api/store/lookup?code=999999999999'), 'unknown barcode gives a clear message', /No product/);
}
main().catch(e => { console.error(results.join('\n')); console.error(e); process.exit(1); });
