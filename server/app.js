// Vitality Home ERP — every API route. Portable: runs on Node (local) and on Deno (Supabase Edge Function).
import express from 'express';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import * as db from './db.js';
import * as U from './util.js';
import * as S from './services.js';
import * as A from './analytics.js';
import * as auth from './auth.js';
import { closedReason } from '../public/js/calendar.js';

export function createApp(opts = {}) {
const broadcast = opts.broadcast || (async () => {});
const onlineCount = opts.onlineCount || (() => 0);
const app = express();
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Auth-Token, X-Clipper-Key, Authorization, apikey, x-client-info');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '15mb' }));

// ---------- auth ----------
async function currentUser(req) {
  const cookies = auth.parseCookies(req.headers.cookie);
  const token = req.headers['x-auth-token'] || cookies.vh_token;
  return await auth.userFromToken(token);
}
app.use(async (req, res, next) => { try { req.user = await currentUser(req); } catch (e) { console.error(e); req.user = null; } next(); });
const STAFF = ['manager', 'associate'];
const need = roles => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please sign in' });
  if (roles && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Your role does not have access to this function' });
  next();
};
const staff = need(STAFF), manager = need(['manager']), anyUser = need();
const ctx = req => ({ user: req.user });
const tokenOf = req => req.headers['x-auth-token'] || auth.parseCookies(req.headers.cookie).vh_token;

// wrap handlers: errors → JSON; mutations → persist + broadcast to every signed-in screen
const h = fn => async (req, res) => {
  try { const r = await fn(req, res); if (r !== undefined && !res.headersSent) res.json(r); }
  catch (e) { if (!res.headersSent) res.status(e.status || 500).json({ error: e.message }); if (!e.status) console.error(e); }
};
const mut = (topic, fn) => async (req, res) => {
  try {
    const r = await fn(req, res);
    db.scheduleSave();
    try { await broadcast({ type: 'change', topic, by: req.user ? req.user.name : 'Customer', summary: (r && (r.number || r.sku || r.message)) || '' }); } catch (_) {}
    if (!res.headersSent) res.json(r === undefined ? { ok: true } : r);
  } catch (e) { if (!res.headersSent) res.status(e.status || 500).json({ error: e.message }); if (!e.status) console.error(e); }
};

app.post('/api/auth/login', h(async (req, res) => {
  const { email, password } = req.body || {};
  const u = await db.get('SELECT * FROM users WHERE lower(email)=lower(?)', [String(email || '').trim()]);
  if (!u || !auth.verifyPassword(password || '', u.password_hash)) throw new U.HttpError(401, 'Email or password is incorrect');
  const token = await auth.createSession(u.id);
  db.scheduleSave();
  res.setHeader('Set-Cookie', `vh_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
  return { token, user: { id: u.id, name: u.name, email: u.email, role: u.role, customer_id: u.customer_id } };
}));
app.post('/api/auth/logout', h(async (req, res) => {
  const t = tokenOf(req);
  if (t) await db.run('DELETE FROM sessions WHERE token=?', [t]);
  res.setHeader('Set-Cookie', 'vh_token=; Path=/; Max-Age=0');
  return { ok: true };
}));
app.post('/api/auth/register', mut('customers', async (req, res) => {
  const { name, email, password, phone, address } = req.body || {};
  if (!name || !email || !password) throw U.bad('Name, email and password are required');
  if (String(password).length < 6) throw U.bad('Password must be at least 6 characters');
  if (await db.val('SELECT id FROM users WHERE lower(email)=lower(?)', [email])) throw U.bad('An account with that email already exists');
  const c = await S.saveCustomer({ name, email, phone, address, kind: 'Retail' }, { user: { name } });
  const id = await db.insert('users', { email, name, role: 'customer', customer_id: c.id, password_hash: auth.hashPassword(password), created_at: U.nowTs() });
  const token = await auth.createSession(id);
  res.setHeader('Set-Cookie', `vh_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
  return { token, user: { id, name, email, role: 'customer', customer_id: c.id } };
}));
app.get('/api/auth/me', h(async req => ({ user: req.user })));
app.get('/api/auth/demo-accounts', h(async () => ({
  staff: await db.all("SELECT email, name, role FROM users WHERE role<>'customer' ORDER BY role DESC, id"),
  customers: await db.all("SELECT email, name FROM users WHERE role='customer' ORDER BY id LIMIT 4"),
  passwords: { staff: 'vitality', customer: 'welcome' },
})));

// ---------- meta ----------
app.get('/api/meta', h(async req => {
  const isStaff = req.user && STAFF.includes(req.user.role);
  return {
    company: await S.setting('company_name', 'Vitality Home'), tax_rate: await S.settingNum('tax_rate', 7.45), trade_discount_pct: await S.settingNum('trade_discount_pct', 15),
    locations: await db.all('SELECT * FROM locations ORDER BY id'),
    categories: await db.all('SELECT category, COUNT(*) AS n FROM items WHERE active=1 AND sellable=1 GROUP BY category ORDER BY category'),
    reasons: S.REASONS, today: U.today(),
    suppliers: isStaff ? await db.all('SELECT id, name, lead_time_days, payment_terms_days, terms_label FROM suppliers WHERE active=1 ORDER BY name') : [],
    customers: isStaff ? await db.all('SELECT id, name, kind, email FROM customers ORDER BY kind=\'Walk-in\' DESC, name') : [],
    default_markup: await S.settingNum('default_markup', 2.4), online: onlineCount(),
  };
}));

// ---------- storefront (public + customers) ----------
// availability for many items in four queries (on hand, committed, BOMs) instead of hundreds
async function availabilityMap(itemIds) {
  const [locs, inv, comm, boms] = await Promise.all([
    db.all('SELECT * FROM locations WHERE sellable=1 ORDER BY id'),
    db.all('SELECT item_id, location_id, qty FROM inventory'),
    db.all(`SELECT l.item_id, o.location_id, SUM(l.qty) AS q FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.status='Order Placed' GROUP BY l.item_id, o.location_id`),
    db.all('SELECT parent_id, component_id, qty_per FROM boms'),
  ]);
  const oh = {}, cm = {}, bom = {};
  for (const r of inv) oh[r.item_id + ':' + r.location_id] = r.qty;
  for (const r of comm) cm[r.item_id + ':' + r.location_id] = r.q;
  for (const b of boms) (bom[b.parent_id] = bom[b.parent_id] || []).push(b);
  const out = {};
  for (const id of itemIds) {
    out[id] = locs.map(l => {
      const o = oh[id + ':' + l.id] || 0, c = cm[id + ':' + l.id] || 0;
      const build = bom[id] ? Math.min(...bom[id].map(b => Math.floor((oh[b.component_id + ':' + l.id] || 0) / b.qty_per))) : 0;
      return { location_id: l.id, code: l.code, name: l.name, city: l.city, on_hand: o, committed: c, available: Math.max(0, o - c) + build, buildable: build };
    });
  }
  return out;
}
async function availability(itemId) { return (await availabilityMap([itemId]))[itemId]; }
// units sold in the last 90 days (fulfilled + closed orders): drives "Best sellers" sorting and badges
async function soldMap() {
  const rows = await db.all(`SELECT l.item_id AS k, SUM(l.qty - COALESCE(l.returned_qty,0)) AS v FROM so_lines l JOIN sales_orders o ON o.id=l.order_id
    WHERE o.status IN ('Fulfilled','Closed') AND substr(o.order_date,1,10) >= ? GROUP BY l.item_id`, [U.addDays(U.today(), -90)]);
  const m = {}; for (const r of rows) m[r.k] = Number(r.v) || 0; return m;
}
app.get('/api/catalog', h(async () => {
  const items = await db.all(`SELECT id, sku, barcode, name, category, kind, price, description, dimensions, finish, fabric, art, image, lead_time_days, uom FROM items WHERE active=1 AND sellable=1 ORDER BY category, name`);
  const [av, sold] = await Promise.all([availabilityMap(items.map(i => i.id)), soldMap()]);
  const ranked = items.map(i => i.id).sort((a, b) => (sold[b] || 0) - (sold[a] || 0));
  return items.map(i => ({ ...i, availability: av[i.id], available: av[i.id].reduce((s, a) => s + a.available, 0), sold_90d: sold[i.id] || 0, best_rank: (sold[i.id] || 0) > 0 ? ranked.indexOf(i.id) + 1 : null }));
}));
app.get('/api/catalog/:id', h(async req => {
  const i = await db.get(`SELECT id, sku, barcode, name, category, kind, price, description, dimensions, finish, fabric, art, image, lead_time_days, uom FROM items WHERE id=? AND active=1`, [req.params.id]);
  if (!i) throw U.bad('Item not found');
  i.availability = await availability(i.id);
  i.available = i.availability.reduce((s, a) => s + a.available, 0);
  i.eta = i.available > 0 ? null : await S.etaFor(i.id, 1);
  i.components = (await S.bomOf(i.id)).map(c => ({ name: c.name, qty_per: c.qty_per, uom: c.uom }));
  i.related = await db.all('SELECT id, name, price, art, image, category FROM items WHERE category=? AND id<>? AND active=1 AND sellable=1 LIMIT 4', [i.category, i.id]);
  return i;
}));
// Online checkout: pickup at a location, or delivery from the Lindon distribution center. Pay by card now, or at pickup.
const fmtDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
app.post('/api/store/orders', need(['customer', 'manager', 'associate']), mut('orders', async req => {
  const b = req.body || {};
  const customerId = req.user.role === 'customer' ? req.user.customer_id : b.customer_id;
  if (!customerId) throw U.bad('Choose a customer');
  const fulfillment = b.fulfillment === 'delivery' ? 'delivery' : 'pickup';
  let locationId = Number(b.location_id);
  if (fulfillment === 'delivery') locationId = await db.val("SELECT id FROM locations WHERE kind='Warehouse' AND sellable=1 ORDER BY id LIMIT 1") || locationId;
  if (!locationId) throw U.bad('Choose a pickup location');
  const day = String(b.requested_date || '');
  const why = closedReason(day);
  if (why) throw U.bad(`${fulfillment === 'delivery' ? 'Deliveries' : 'Pickups'} can't be scheduled on ${day ? fmtDay(day) : 'that date'}: ${why}. Choose a weekday that isn't a holiday.`);
  if (day <= U.today()) throw U.bad('Choose a date after today');
  const address = String(b.ship_address || '').trim();
  if (fulfillment === 'delivery' && address.length < 8) throw U.bad('Enter the delivery address');
  // payment
  const pay = b.payment || {};
  let card = null;
  if (pay.type === 'card') {
    if (pay.card_id) {
      card = await db.get('SELECT * FROM payment_cards WHERE id=? AND customer_id=?', [pay.card_id, customerId]);
      if (!card) throw U.bad('That saved card was not found');
      S.checkCard(card);
    } else {
      card = S.checkCard(pay.card);
      if (pay.save) card = await S.saveCard(customerId, pay.card);
    }
  } else if (fulfillment === 'delivery') throw U.bad('Delivery orders are paid by card at checkout');
  const o = await S.createSalesOrder({
    customer_id: customerId, location_id: locationId, channel: fulfillment === 'delivery' ? 'Online Delivery' : 'Online Pickup', lines: b.lines,
    requested_date: day, notes: b.notes, fulfillment, ship_address: fulfillment === 'delivery' ? address : null,
    payment_method: card ? `${card.brand} •••• ${card.last4}` : 'Pay at pickup', payment_status: card ? 'Paid' : 'Due at pickup',
    card_brand: card ? card.brand : null, card_last4: card ? card.last4 : null,
  }, ctx(req));
  const how = fulfillment === 'delivery' ? `Delivery ${fmtDay(day)}` : `Pickup at ${o.location_name} ${fmtDay(day)}`;
  await S.notify({ audience: 'staff', kind: 'order', title: `New online order ${o.number}`, body: `${o.customer_name} · $${o.total.toFixed(2)} · ${how}${card ? ' · paid by card' : ''}`, link: `#/staff/orders?open=order:${o.id}` });
  await S.notify({ audience: 'customer', customer_id: customerId, kind: 'order', title: `Order ${o.number} confirmed`, body: `${how}. ${card ? `Charged $${o.total.toFixed(2)} to ${card.brand} •••• ${card.last4}.` : 'Pay when you pick it up.'}`, link: '#/account' });
  return o;
}));
app.get('/api/store/orders', anyUser, h(async req => {
  const cid = req.user.role === 'customer' ? req.user.customer_id : Number(req.query.customer_id || 0);
  const out = [];
  for (const o of await db.all('SELECT id FROM sales_orders WHERE customer_id=? ORDER BY id DESC', [cid])) out.push(await S.getOrder(o.id));
  return out;
}));
app.post('/api/store/orders/:id/cancel', anyUser, mut('orders', async req => {
  const o = await S.getOrder(req.params.id);
  if (req.user.role === 'customer' && o.customer_id !== req.user.customer_id) throw new U.HttpError(403, 'Not your order');
  const r = await S.cancelOrder(o.id, req.body.reason || 'Cancelled by customer online', ctx(req));
  await S.notify({ audience: 'staff', kind: 'cancel', title: `${r.customer_name} cancelled ${r.number}`, body: `Cancelled online · $${r.total.toFixed(2)}${r.payment_status === 'Refunded' ? ' · card refunded' : ''}`, link: `#/staff/orders?open=order:${r.id}` });
  await S.notify({ audience: 'customer', customer_id: r.customer_id, kind: 'cancel', title: `Order ${r.number} cancelled`, body: r.payment_status === 'Refunded' ? `$${r.total.toFixed(2)} refunded to ${r.card_brand} •••• ${r.card_last4}.` : 'Nothing was charged.', link: '#/account' });
  return r;
}));
// customer profile — name, email, phone and default delivery address
const profileOf = async u => {
  const c = await db.get('SELECT name, email, phone, address FROM customers WHERE id=?', [u.customer_id]);
  return { name: (c && c.name) || u.name, email: u.email, phone: (c && c.phone) || '', address: (c && c.address) || '' };
};
app.get('/api/store/profile', need(['customer']), h(async req => await profileOf(req.user)));
app.put('/api/store/profile', need(['customer']), mut('customers', async req => {
  const b = req.body || {};
  const cur = await profileOf(req.user);
  const name = b.name === undefined ? cur.name : String(b.name).trim();
  const email = b.email === undefined ? cur.email : String(b.email).trim().toLowerCase();
  const phone = b.phone === undefined ? cur.phone : String(b.phone).trim();
  const address = b.address === undefined ? cur.address : String(b.address).trim();
  if (name.length < 2) throw U.bad('Enter your name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw U.bad('Enter a valid email address');
  const digits = phone.replace(/\D/g, '');
  if (phone && (digits.length < 7 || digits.length > 15 || /[^\d\s()+.\-]/.test(phone))) throw U.bad('Enter a valid phone number');
  if (email !== String(cur.email).toLowerCase()) {
    if (!b.password) throw U.bad('Enter your current password to change your email');
    const u = await db.get('SELECT password_hash FROM users WHERE id=?', [req.user.id]);
    if (!auth.verifyPassword(String(b.password), u.password_hash)) throw U.bad('Current password is incorrect');
    if (await db.val('SELECT id FROM users WHERE lower(email)=lower(?) AND id<>?', [email, req.user.id])) throw U.bad('An account with that email already exists');
  }
  await db.run('UPDATE users SET name=?, email=? WHERE id=?', [name, email, req.user.id]);
  await db.run('UPDATE customers SET name=?, email=?, phone=?, address=? WHERE id=?', [name, email, phone, address, req.user.customer_id]);
  const changed = [name !== cur.name && 'name', email !== String(cur.email).toLowerCase() && 'email', phone !== cur.phone && 'phone', address !== cur.address && 'address'].filter(Boolean);
  if (changed.length) await S.notify({ audience: 'customer', customer_id: req.user.customer_id, kind: 'account', title: 'Account details updated', body: changed.map(c => ({ name: 'Name', email: 'Email', phone: 'Phone', address: 'Address' })[c]).join(' · '), link: '#/account' }).catch(() => {});
  return { ...(await profileOf({ ...req.user, name, email })), changed, message: 'Profile updated' };
}));
// saved cards
app.get('/api/store/cards', need(['customer']), h(async req => await S.listCards(req.user.customer_id)));
app.post('/api/store/cards', need(['customer']), mut('customers', async req => await S.saveCard(req.user.customer_id, req.body || {})));
app.delete('/api/store/cards/:id', need(['customer']), mut('customers', async req => {
  const n = (await db.run('DELETE FROM payment_cards WHERE id=? AND customer_id=?', [Number(req.params.id), req.user.customer_id])).changes;
  if (!n) throw U.bad('Card not found');
  return { ok: true };
}));
// notifications (side panel): staff see the store-wide feed, customers see their own
app.get('/api/notifications', anyUser, h(async req => await S.listNotifications(req.user)));
app.post('/api/notifications/read', anyUser, h(async req => await S.markNotificationsRead(req.user, (req.body || {}).all ? 'all' : (req.body || {}).ids)));
app.post('/api/inquiries', mut('inquiries', async req => {
  const b = req.body || {};
  if (!b.message || !(b.email || req.user)) throw U.bad('Please include your email and a message');
  const cust = req.user && req.user.customer_id ? await db.get('SELECT * FROM customers WHERE id=?', [req.user.customer_id]) : null;
  const id = await db.insert('inquiries', { date: U.nowTs(), item_id: b.item_id || null, customer_id: cust ? cust.id : null, name: b.name || (cust && cust.name) || 'Guest', email: b.email || (cust && cust.email), message: b.message, status: 'Open' });
  await S.log({ user: req.user || { name: b.name || 'Guest' } }, 'Inquiry received', b.message.slice(0, 80));
  const itemName = b.item_id ? await db.val('SELECT name FROM items WHERE id=?', [b.item_id]) : null;
  await S.notify({ audience: 'staff', kind: 'inquiry', title: `New inquiry from ${b.name || (cust && cust.name) || 'a guest'}`, body: `${itemName ? itemName + ' · ' : ''}${b.message.slice(0, 120)}`, link: '#/staff/inquiries' });
  return { ok: true, id, message: 'Inquiry received' };
}));
app.get('/api/store/inquiries', anyUser, h(async req => await db.all('SELECT q.*, i.name AS item_name FROM inquiries q LEFT JOIN items i ON i.id=q.item_id WHERE q.customer_id=? ORDER BY q.id DESC', [req.user.customer_id || -1])));

// ---------- items ----------
app.get('/api/items', staff, h(async () => await db.all(`SELECT i.*, s.name AS supplier_name,
    (SELECT COALESCE(SUM(qty),0) FROM inventory v JOIN locations l ON l.id=v.location_id WHERE v.item_id=i.id AND l.sellable=1) AS on_hand,
    (SELECT COUNT(*) FROM boms b WHERE b.parent_id=i.id) AS bom_lines
  FROM items i LEFT JOIN suppliers s ON s.id=i.supplier_id ORDER BY i.category, i.sku`)));
app.get('/api/items/lookup', anyUser, h(async req => {
  const code = String(req.query.code || '').trim();
  const it = await db.get('SELECT * FROM items WHERE barcode=? OR upper(sku)=upper(?)', [code, code])
    || (code.length === 13 && code.startsWith('0') ? await db.get('SELECT * FROM items WHERE barcode=?', [code.slice(1)]) : null)
    || (code.length === 11 ? await db.get('SELECT * FROM items WHERE substr(barcode,1,11)=?', [code]) : null);
  if (!it) throw new U.HttpError(404, `No item with barcode or SKU "${code}"`);
  return { ...it, availability: await availability(it.id) };
}));
app.get('/api/items/:id', staff, h(async req => {
  const it = await db.get('SELECT i.*, s.name AS supplier_name FROM items i LEFT JOIN suppliers s ON s.id=i.supplier_id WHERE i.id=?', [req.params.id]);
  if (!it) throw U.bad('Item not found');
  it.inventory = await db.all('SELECT l.id AS location_id, l.code, l.name, l.sellable, COALESCE(v.qty,0) AS qty FROM locations l LEFT JOIN inventory v ON v.location_id=l.id AND v.item_id=? ORDER BY l.id', [it.id]);
  for (const r of it.inventory) r.committed = await S.committed(it.id, r.location_id);
  it.txns = await db.all(`SELECT t.*, l.code AS loc, u.name AS user_name FROM inv_txns t LEFT JOIN locations l ON l.id=t.location_id LEFT JOIN users u ON u.id=t.user_id WHERE t.item_id=? ORDER BY t.id DESC LIMIT 60`, [it.id]);
  it.bom = await S.bomOf(it.id);
  it.where_used = await db.all('SELECT b.qty_per, i.id, i.sku, i.name FROM boms b JOIN items i ON i.id=b.parent_id WHERE b.component_id=?', [it.id]);
  it.policy = (await A.policy({ itemId: it.id }))[0];
  it.open_pos = await db.all(`SELECT p.id, p.number, p.status, p.expected_date, l.qty_ordered, l.qty_received FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id WHERE l.item_id=? AND p.status IN ('Draft','Order Sent','Partially Received')`, [it.id]);
  return it;
}));
app.post('/api/items', staff, mut('items', async req => await S.createItem(req.body || {}, ctx(req))));
app.put('/api/items/:id', staff, mut('items', async req => await S.updateItem(Number(req.params.id), req.body || {}, ctx(req))));
app.get('/api/boms', staff, h(async () => {
  const parents = await db.all(`SELECT DISTINCT i.id, i.sku, i.name, i.price, i.avg_cost, i.lead_time_days, i.art FROM items i JOIN boms b ON b.parent_id=i.id ORDER BY i.sku`);
  for (const p of parents) { p.components = await S.bomOf(p.id); p.rolled_cost = U.r2(p.components.reduce((s, c) => s + c.qty_per * c.avg_cost, 0)); }
  return parents;
}));
app.put('/api/boms/:parentId', manager, mut('items', async req => {
  const pid = Number(req.params.parentId);
  const comps = (req.body.components || []).filter(c => c.component_id && Number(c.qty_per) > 0);
  if (!comps.length) throw U.bad('A bill of materials needs at least one component');
  await db.tx(async () => { await db.run('DELETE FROM boms WHERE parent_id=?', [pid]); for (const c of comps) { if (Number(c.component_id) === pid) throw U.bad('An item cannot contain itself'); await db.insert('boms', { parent_id: pid, component_id: Number(c.component_id), qty_per: Number(c.qty_per) }); } });
  await S.log(ctx(req), 'BOM updated', (await S.getItem(pid)).sku);
  return { ok: true };
}));

// ---------- customers ----------
app.get('/api/customers', staff, h(async () => await db.all(`SELECT c.*, (SELECT COUNT(*) FROM sales_orders o WHERE o.customer_id=c.id AND o.status<>'Cancelled') AS orders,
  (SELECT COALESCE(SUM(total),0) FROM sales_orders o WHERE o.customer_id=c.id AND o.status IN ('Fulfilled','Closed')) AS lifetime FROM customers c ORDER BY c.kind='Walk-in' DESC, c.name`)));
app.post('/api/customers', staff, mut('customers', async req => await S.saveCustomer(req.body || {}, ctx(req))));
app.put('/api/customers/:id', staff, mut('customers', async req => await S.saveCustomer({ ...req.body, id: Number(req.params.id) }, ctx(req))));

// ---------- sales orders & POS ----------
app.get('/api/orders', staff, h(async req => {
  const q = req.query;
  const where = ['1=1']; const p = {};
  if (q.status) { where.push('o.status=@status'); p.status = q.status; }
  if (q.channel) { where.push('o.channel=@channel'); p.channel = q.channel; }
  if (q.q) { where.push('(o.number LIKE @q OR c.name LIKE @q)'); p.q = `%${q.q}%`; }
  if (q.from) { where.push('substr(o.order_date,1,10) >= @from'); p.from = q.from; }
  return await db.all(`SELECT o.*, c.name AS customer_name, l.code AS location_code, (SELECT SUM(backorder_qty) FROM so_lines WHERE order_id=o.id) AS backordered,
    (SELECT COUNT(*) FROM so_lines WHERE order_id=o.id) AS line_count FROM sales_orders o LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN locations l ON l.id=o.location_id
    WHERE ${where.join(' AND ')} ORDER BY o.id DESC LIMIT ${Math.min(500, Number(q.limit || 200))}`, p);
}));
app.get('/api/orders/:id', anyUser, h(async req => {
  const o = await S.getOrder(req.params.id);
  if (req.user.role === 'customer' && o.customer_id !== req.user.customer_id) throw new U.HttpError(403, 'Not your order');
  return o;
}));
// tell the customer (their notification panel) when staff move an online order along
async function tellCustomer(o, title, body) { if (o.customer_id && o.customer_kind !== 'Walk-in' && o.channel !== 'POS') await S.notify({ audience: 'customer', customer_id: o.customer_id, kind: 'order', title, body, link: '#/account' }); }
app.post('/api/orders', staff, mut('orders', async req => {
  const b = req.body || {};
  if (!b.fulfill && b.channel !== 'POS' && b.requested_date) { const why = closedReason(b.requested_date); if (why) throw U.bad(`${b.requested_date} is not a working day (${why}). Pick a weekday that isn't a holiday.`); }
  const o = await S.createSalesOrder(b, ctx(req));
  if (o.status === 'Closed') await S.checkLowStock(o.lines.map(l => l.item_id));
  return o;
}));
app.post('/api/orders/:id/fulfill', staff, mut('orders', async req => {
  const o = await S.fulfillOrder(Number(req.params.id), ctx(req));
  await S.checkLowStock(o.lines.map(l => l.item_id));
  await tellCustomer(o, o.fulfillment === 'delivery' ? `${o.number} is out for delivery` : `${o.number} is ready for pickup`, o.fulfillment === 'delivery' ? `Arriving ${fmtDay(o.requested_date)} at ${o.ship_address}.` : `Waiting for you at ${o.location_name}.${o.payment_status === 'Due at pickup' ? ` Balance due at pickup: $${o.total.toFixed(2)}.` : ''}`);
  return o;
}));
app.post('/api/orders/:id/close', staff, mut('orders', async req => {
  const o = await S.closeOrder(Number(req.params.id), ctx(req));
  await tellCustomer(o, o.fulfillment === 'delivery' ? `${o.number} was delivered` : `${o.number} was picked up`, 'Thank you for shopping with Vitality Home.');
  return o;
}));
app.post('/api/orders/:id/cancel', staff, mut('orders', async req => {
  const o = await S.cancelOrder(Number(req.params.id), (req.body || {}).reason, ctx(req));
  await tellCustomer(o, `Order ${o.number} was cancelled`, `${o.cancel_reason || 'Cancelled by Vitality Home'}.${o.payment_status === 'Refunded' ? ` $${o.total.toFixed(2)} refunded to ${o.card_brand} •••• ${o.card_last4}.` : ''}`);
  return o;
}));

// ---------- returns & exchanges ----------
app.get('/api/returns', staff, h(async () => await db.all(`SELECT r.*, c.name AS customer_name, o.number AS order_number, x.number AS exchange_number,
  (SELECT SUM(qty) FROM return_lines WHERE return_id=r.id) AS units FROM returns r LEFT JOIN customers c ON c.id=r.customer_id
  LEFT JOIN sales_orders o ON o.id=r.order_id LEFT JOIN sales_orders x ON x.id=r.exchange_order_id ORDER BY r.id DESC LIMIT 200`)));
app.get('/api/returns/:id', staff, h(async req => await S.getReturn(Number(req.params.id))));
app.post('/api/returns', staff, mut('returns', async req => await S.processReturn(req.body || {}, ctx(req))));

// ---------- inventory ----------
app.get('/api/inventory', staff, h(async () => await A.inventoryByLocation()));
app.get('/api/inventory/txns', staff, h(async req => {
  const p = {}; const where = ['1=1'];
  if (req.query.item_id) { where.push('t.item_id=@item'); p.item = Number(req.query.item_id); }
  if (req.query.type) { where.push('t.type=@type'); p.type = req.query.type; }
  if (req.query.location_id) { where.push('t.location_id=@loc'); p.loc = Number(req.query.location_id); }
  return await db.all(`SELECT t.*, i.sku, i.name, l.code AS loc, u.name AS user_name FROM inv_txns t JOIN items i ON i.id=t.item_id LEFT JOIN locations l ON l.id=t.location_id
    LEFT JOIN users u ON u.id=t.user_id WHERE ${where.join(' AND ')} ORDER BY t.id DESC LIMIT ${Math.min(1000, Number(req.query.limit || 150))}`, p);
}));
app.post('/api/inventory/transfer', staff, mut('inventory', async req => await S.transfer(req.body || {}, ctx(req))));
app.post('/api/inventory/adjust', staff, mut('inventory', async req => await S.adjust(req.body || {}, ctx(req))));
app.get('/api/backorders', staff, h(async () => await db.all(`SELECT o.id, o.number, o.order_date, o.requested_date, c.name AS customer, l.code AS loc, i.id AS item_id, i.sku, i.name, sl.qty, sl.backorder_qty, sl.eta_date
  FROM so_lines sl JOIN sales_orders o ON o.id=sl.order_id JOIN items i ON i.id=sl.item_id LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN locations l ON l.id=o.location_id
  WHERE o.status='Order Placed' AND sl.backorder_qty>0 ORDER BY sl.eta_date`)));

// ---------- suppliers & purchasing ----------
app.get('/api/suppliers', staff, h(async () => await db.all(`SELECT s.*, (SELECT COUNT(*) FROM items i WHERE i.supplier_id=s.id) AS items,
  (SELECT COUNT(*) FROM purchase_orders p WHERE p.supplier_id=s.id AND p.status IN ('Order Sent','Partially Received')) AS open_pos FROM suppliers s ORDER BY s.name`)));
app.post('/api/suppliers', staff, mut('suppliers', async req => await S.saveSupplier(req.body || {}, ctx(req))));
app.put('/api/suppliers/:id', staff, mut('suppliers', async req => await S.saveSupplier({ ...req.body, id: Number(req.params.id) }, ctx(req))));
app.get('/api/scorecards', staff, h(async () => await A.scorecards()));
app.get('/api/pos', staff, h(async req => {
  const where = req.query.status ? 'WHERE p.status=@s' : '';
  return (await db.all(`SELECT p.*, s.name AS supplier_name, l.code AS location_code, (SELECT SUM(qty_ordered) FROM po_lines WHERE po_id=p.id) AS units,
    (SELECT SUM(qty_received) FROM po_lines WHERE po_id=p.id) AS units_received, (SELECT SUM(qty_received*unit_cost) FROM po_lines WHERE po_id=p.id) AS received_value
    FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id LEFT JOIN locations l ON l.id=p.location_id ${where} ORDER BY p.id DESC LIMIT 300`, req.query.status ? { s: req.query.status } : undefined))
    .map(p => ({ ...p, balance: U.r2((p.received_value || 0) - p.paid_amount), late: ['Order Sent', 'Partially Received'].includes(p.status) && p.expected_date < U.today() }));
}));
app.get('/api/pos/:id', staff, h(async req => await S.getPO(Number(req.params.id))));
app.post('/api/pos', staff, mut('purchasing', async req => await S.createPO(req.body || {}, ctx(req))));
app.post('/api/pos/:id/send', staff, mut('purchasing', async req => await S.sendPO(Number(req.params.id), ctx(req))));
app.post('/api/pos/:id/receive', staff, mut('purchasing', async req => await S.receivePO(Number(req.params.id), req.body || {}, ctx(req))));
app.post('/api/pos/:id/pay', manager, mut('purchasing', async req => await S.payPO(Number(req.params.id), req.body || {}, ctx(req))));
app.post('/api/pos/:id/close', staff, mut('purchasing', async req => await S.closePO(Number(req.params.id), ctx(req))));

// ---------- production ----------
app.get('/api/production', staff, h(async () => await db.all(`SELECT w.*, i.name AS item_name, i.sku, l.code AS location_code FROM production_orders w JOIN items i ON i.id=w.item_id
  LEFT JOIN locations l ON l.id=w.location_id ORDER BY w.id DESC LIMIT 300`)));
app.get('/api/production/report', staff, h(async req => await A.productionReport(req.query.from || U.addDays(U.today(), -90), req.query.to || U.today())));
app.get('/api/production/:id', staff, h(async req => await S.getProductionOrder(Number(req.params.id))));
app.post('/api/production', staff, mut('production', async req => await S.createProductionOrder(req.body || {}, ctx(req))));
app.post('/api/production/:id/start', staff, mut('production', async req => await S.startProductionOrder(Number(req.params.id), req.body || {}, ctx(req))));
app.post('/api/production/:id/complete', staff, mut('production', async req => await S.completeProductionOrder(Number(req.params.id), req.body || {}, ctx(req))));
app.post('/api/production/:id/cancel', staff, mut('production', async req => await S.cancelProductionOrder(Number(req.params.id), ctx(req))));

// ---------- planning ----------
app.get('/api/mrp', staff, h(async req => await A.mrp({ weeks: req.query.weeks, netParent: req.query.net !== '0' })));
app.get('/api/policy', staff, h(async () => await A.policy()));
app.post('/api/policy/apply', manager, mut('policy', async req => {
  const ids = req.body.all ? null : (req.body.item_ids || []).map(Number);
  let n = 0;
  for (const p of await A.policy()) {
    if (ids && !ids.includes(p.id)) continue;
    await db.run('UPDATE items SET reorder_point=?, safety_stock=? WHERE id=?', [p.rop_recommended, p.safety_stock, p.id]); n++;
  }
  await S.log(ctx(req), 'Reorder points updated', `${n} item(s) set to recommended ROP`);
  return { ok: true, updated: n, message: `${n} reorder points updated` };
}));
app.post('/api/policy/review', manager, mut('purchasing', async req => {
  const lines = (req.body.lines || []).filter(l => Number(l.qty) > 0);
  const created = [];
  await db.tx(async () => {
    const bySup = {};
    for (const l of lines) {
      const it = await S.getItem(l.item_id);
      if ((await S.bomOf(it.id)).length) { created.push((await S.createProductionOrder({ item_id: it.id, qty_planned: Number(l.qty), notes: 'From periodic review' }, ctx(req))).number); continue; }
      if (!it.supplier_id) throw U.bad(`${it.name} has no supplier`);
      (bySup[it.supplier_id] = bySup[it.supplier_id] || []).push({ item_id: it.id, qty: Number(l.qty) });
    }
    for (const [sup, ls] of Object.entries(bySup)) created.push((await S.createPO({ supplier_id: Number(sup), lines: ls, source: req.body.source || 'Periodic review' }, ctx(req))).number);
    const reviewed = (req.body.reviewed_ids || lines.map(l => l.item_id)).map(Number);
    for (const id of reviewed) await db.run('UPDATE items SET last_review_date=? WHERE id=?', [U.today(), id]);
    if (req.body.log_review !== false) await db.insert('reviews', { date: U.today(), user_id: req.user.id, notes: req.body.notes || '', items_reviewed: reviewed.length, pos_created: created.length, next_review: U.addDays(U.today(), await S.settingNum('review_period_days', 14)) });
  });
  return { ok: true, created, message: created.length ? `Created ${created.join(', ')}` : 'Review logged — nothing ordered' };
}));
app.get('/api/policy/reviews', staff, h(async () => await db.all('SELECT r.*, u.name AS user_name FROM reviews r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.id DESC LIMIT 20')));

// ---------- finance & reports ----------
const range = q => ({ from: q.from || U.today().slice(0, 8) + '01', to: q.to || U.today() });
app.get('/api/finance/pnl', manager, h(async req => { const r = range(req.query); return await A.pnl(r.from, r.to); }));
app.get('/api/finance/monthly', manager, h(async req => await A.monthlyPnl(Number(req.query.months || 6))));
app.get('/api/finance/valuation', staff, h(async () => await A.valuation()));
app.get('/api/finance/turnover', manager, h(async req => await A.turnover(req.query.from || U.addDays(U.today(), -179), req.query.to || U.today())));
app.get('/api/finance/payables', manager, h(async () => (await db.all(`SELECT p.id, p.number, s.name AS supplier, p.terms_days, p.due_date, p.total, p.paid_amount,
  (SELECT SUM(qty_received*unit_cost) FROM po_lines WHERE po_id=p.id) AS received_value FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id
  WHERE p.status IN ('Received','Partially Received') ORDER BY p.due_date`)).map(p => ({ ...p, balance: U.r2((p.received_value || 0) - p.paid_amount), overdue: p.due_date < U.today() })).filter(p => p.balance > 0.005)));
app.get('/api/expenses', manager, h(async req => { const r = range(req.query); return await db.all('SELECT * FROM expenses WHERE date BETWEEN ? AND ? ORDER BY date DESC', [r.from, r.to]); }));
app.post('/api/expenses', manager, mut('finance', async req => {
  const b = req.body || {};
  if (!b.category || !(Number(b.amount) > 0)) throw U.bad('Category and a positive amount are required');
  const id = await db.insert('expenses', { date: b.date || U.today(), category: b.category, description: b.description || '', amount: Number(b.amount), user_id: req.user.id });
  await S.log(ctx(req), 'Expense recorded', `${b.category} $${Number(b.amount).toFixed(2)}`);
  return { ok: true, id };
}));
app.get('/api/reports/sales', staff, h(async req => { const r = range(req.query); return await A.salesByPeriod(r.from, r.to, req.query.group || 'day'); }));
app.get('/api/reports/top', staff, h(async req => { const r = range(req.query); return await A.topItems(r.from, r.to, req.query.limit || 10); }));
app.get('/api/reports/low-stock', staff, h(async () => await A.lowStock()));
app.get('/api/reports/returns', staff, h(async req => { const r = range(req.query); return await A.returnsAnalysis(r.from, r.to); }));
app.get('/api/dashboard', staff, h(async () => await A.dashboard()));

// ---------- inquiries, activity, settings, users ----------
app.get('/api/inquiries', staff, h(async () => await db.all(`SELECT q.*, i.name AS item_name, i.sku, u.name AS responder FROM inquiries q LEFT JOIN items i ON i.id=q.item_id LEFT JOIN users u ON u.id=q.responded_by ORDER BY q.status='Open' DESC, q.id DESC`)));
app.post('/api/inquiries/:id/respond', staff, mut('inquiries', async req => {
  if (!req.body.response) throw U.bad('Write a response first');
  await db.update('inquiries', Number(req.params.id), { status: 'Answered', response: req.body.response, responded_by: req.user.id, responded_at: U.nowTs() });
  const q = await db.get('SELECT customer_id FROM inquiries WHERE id=?', [Number(req.params.id)]);
  if (q && q.customer_id) await S.notify({ audience: 'customer', customer_id: q.customer_id, kind: 'inquiry', title: 'A designer answered your question', body: String(req.body.response).slice(0, 140), link: '#/account' });
  await S.log(ctx(req), 'Inquiry answered', `#${req.params.id}`);
  return { ok: true };
}));
app.get('/api/activity', staff, h(async () => await db.all('SELECT * FROM activity ORDER BY id DESC LIMIT 60')));
app.get('/api/settings', manager, h(async () => await db.all('SELECT * FROM settings ORDER BY grp, key')));
app.put('/api/settings', manager, mut('settings', async req => {
  for (const [k, v] of Object.entries(req.body || {})) {
    if (!await db.val('SELECT key FROM settings WHERE key=?', [k])) continue;
    if (!['company_name', 'team_members', 'clipper_api_key', 'snapshot_date'].includes(k) && isNaN(Number(v))) throw U.bad(`${k} must be a number`);
    await db.run('UPDATE settings SET value=? WHERE key=?', [String(v), k]);
  }
  await S.log(ctx(req), 'Settings changed', Object.keys(req.body || {}).join(', '));
  return { ok: true, message: 'Settings saved' };
}));
app.get('/api/users', manager, h(async () => await db.all('SELECT u.id, u.email, u.name, u.role, c.name AS customer FROM users u LEFT JOIN customers c ON c.id=u.customer_id ORDER BY u.role, u.name')));
app.post('/api/users', manager, mut('users', async req => {
  const b = req.body || {};
  if (!b.email || !b.name || !b.password || !['manager', 'associate'].includes(b.role)) throw U.bad('Name, email, password and role (manager/associate) are required');
  if (await db.val('SELECT id FROM users WHERE lower(email)=lower(?)', [b.email])) throw U.bad('Email already in use');
  await db.insert('users', { email: b.email, name: b.name, role: b.role, password_hash: auth.hashPassword(b.password), created_at: U.nowTs() });
  await S.log(ctx(req), 'User added', `${b.name} (${b.role})`);
  return { ok: true };
}));
app.post('/api/admin/reset', manager, async (req, res) => {
  try {
    if (!opts.reset) throw U.bad('Reset is not available here');
    const email = req.user.email;
    const summary = await opts.reset();
    const u = await db.get('SELECT * FROM users WHERE email=?', [email]);
    const token = await auth.createSession(u.id);
    db.saveNow();
    res.setHeader('Set-Cookie', `vh_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
    try { await broadcast({ type: 'reset', by: req.user.name }); } catch (_) {}
    res.json({ ok: true, summary, token });
  } catch (e) { console.error(e); res.status(e.status || 500).json({ error: e.message }); }
});

// ---------- web clipper (Chrome extension / bookmarklet / in-app) ----------
app.use('/api/clipper', async (req, res, next) => {
  const key = req.headers['x-clipper-key'] || req.query.key;
  if (req.user && STAFF.includes(req.user.role)) return next();
  if (key && key === await S.setting('clipper_api_key')) { req.user = await db.get("SELECT id, name, email, role FROM users WHERE role='manager' ORDER BY id LIMIT 1"); req.user.name += ' (via Clipper)'; return next(); }
  res.status(401).json({ error: 'Clipper key missing or invalid — copy it from Vitality Home → Clipper' });
});
app.get('/api/clipper/meta', h(async () => ({
  company: await S.setting('company_name'), suppliers: await db.all('SELECT id, name, website, lead_time_days FROM suppliers WHERE active=1 ORDER BY name'),
  categories: Object.keys(S.CAT_PREFIX).filter(c => c !== 'Components'), locations: await db.all('SELECT id, code, name FROM locations WHERE sellable=1'),
  default_markup: await S.settingNum('default_markup', 2.4), site_url: await S.setting('site_url', ''),
})));
// images: data URLs or remote URLs are stored via the host (local disk or Supabase Storage)
async function saveImage(src, base) {
  if (!src) return null;
  if (!opts.storeImage) return src;
  const m = /^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml);base64,(.+)$/i.exec(src);
  if (m) return await opts.storeImage(`${base}.${m[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg')}`, Buffer.from(m[2], 'base64'), `image/${m[1]}`);
  if (/^https?:\/\//i.test(src)) {
    try {
      const r = await fetch(src, { headers: { 'User-Agent': 'Mozilla/5.0 VitalityHomeClipper' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return src;
      const ct = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
      const ext = ct.split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
      return await opts.storeImage(`${base}.${ext}`, Buffer.from(await r.arrayBuffer()), ct);
    } catch (_) { return src; }
  }
  return src;
}
app.post('/api/clipper/items', async (req, res) => {
  try {
    const b = req.body || {};
    const c = { user: req.user };
    let supplierId = b.supplier_id ? Number(b.supplier_id) : null;
    if (!supplierId && b.new_supplier) supplierId = (await S.saveSupplier({ name: b.new_supplier, website: b.source_host || null, lead_time_days: Number(b.lead_time_days || 21), payment_terms_days: 30 }, c)).id;
    const image = await saveImage(b.image, 'clip-' + crypto.randomBytes(5).toString('hex'));
    const cost = Number(b.cost || 0);
    const price = b.price ? Number(b.price) : U.r2(cost * Number(b.markup || await S.settingNum('default_markup', 2.4)));
    const result = await db.tx(async () => {
      const item = await S.createItem({ name: b.name, category: b.category || 'Decor', supplier_id: supplierId, cost, price, dimensions: b.dimensions, finish: b.finish, fabric: b.fabric,
        description: b.description, lead_time_days: b.lead_time_days, image, source_url: b.source_url, created_via: 'clipper', sku: b.sku, reorder_point: b.reorder_point }, c);
      let po = null;
      if (b.add_to_po && Number(b.po_qty) > 0) {
        if (!supplierId) throw U.bad('Choose a vendor to create a purchase order');
        po = await S.createPO({ supplier_id: supplierId, location_id: b.po_location_id, lines: [{ item_id: item.id, qty: Number(b.po_qty), unit_cost: cost }], source: 'Web clipper', send: b.send_po !== false }, c);
      }
      return { item, po };
    });
    db.scheduleSave();
    await broadcast({ type: 'change', topic: 'items', by: req.user.name, summary: result.item.sku });
    res.json({ ok: true, ...result, message: `${result.item.sku} added${result.po ? ` and ${result.po.number} created` : ''}` });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
app.get('/api/clipper/fetch', async (req, res) => {
  try {
    const url = String(req.query.url || '');
    if (!/^https?:\/\//i.test(url)) throw U.bad('Enter a full product URL starting with https://');
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36', Accept: 'text/html' }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw U.bad(`That site returned ${r.status}. Many retailers block automated requests — use the Chrome extension or paste the details instead.`);
    const html = (await r.text()).slice(0, 2_000_000);
    const meta = (p) => { const m = new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']+)["']`, 'i').exec(html) || new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${p}["']`, 'i').exec(html); return m ? m[1] : null; };
    const abs = u => { try { return new URL(u, url).href; } catch (_) { return null; } };
    let product = {};
    for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        let j = JSON.parse(m[1].trim()); const arr = [].concat(j['@graph'] || j);
        const p = arr.find(x => [].concat(x['@type'] || []).includes('Product'));
        if (p) { const off = [].concat(p.offers || [])[0] || {}; product = { name: p.name, price: off.price || (off.priceSpecification || {}).price, image: [].concat(p.image || [])[0], brand: (p.brand && (p.brand.name || p.brand)) || null, description: p.description, sku: p.sku }; break; }
      } catch (_) {}
    }
    const imgs = [...new Set([product.image && (product.image.url || product.image), meta('og:image'), ...[...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map(m => m[1])]
      .filter(Boolean).map(abs).filter(u => u && /^https?:/.test(u) && !/sprite|logo|icon|pixel|\.svg/i.test(u)))].slice(0, 16);
    const text = html.replace(/<[^>]+>/g, ' ');
    const dims = (/(\d{1,3}(?:\.\d)?\s*["”]?\s*[WwHhDdLl]?\s*[x×]\s*\d{1,3}(?:\.\d)?\s*["”]?\s*[WwHhDdLl]?(?:\s*[x×]\s*\d{1,3}(?:\.\d)?\s*["”]?\s*[WwHhDdLl]?)?)/.exec(text) || [])[1] || '';
    res.json({ url, host: new URL(url).hostname.replace(/^www\./, ''), title: product.name || meta('og:title') || ((/<title>([^<]+)/i.exec(html) || [])[1] || '').trim(),
      price: product.price || meta('product:price:amount') || null, brand: product.brand || meta('og:site_name'), description: product.description || meta('og:description'),
      images: imgs, dimensions: dims.trim(), sku: product.sku || null });
  } catch (e) { res.status(e.status || 500).json({ error: e.status ? e.message : `Could not read that page (${e.message}). Use the Chrome extension, or upload a picture and type the details.` }); }
});
app.post('/api/uploads', staff, async (req, res) => {
  try { const url = await saveImage(req.body.image, 'img-' + crypto.randomBytes(5).toString('hex')); res.json({ url }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

return app;
}
