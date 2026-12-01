// One schema, two dialects: SQLite (local) and Postgres (Supabase).
export const SCHEMA_SQLITE = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT, label TEXT, grp TEXT);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, email TEXT UNIQUE, name TEXT, role TEXT, password_hash TEXT,
  customer_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE, name TEXT, city TEXT, kind TEXT, sellable INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY, name TEXT, contact_name TEXT, email TEXT, phone TEXT, address TEXT, website TEXT,
  lead_time_days INTEGER, payment_terms_days INTEGER, terms_label TEXT, notes TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY, sku TEXT UNIQUE, barcode TEXT UNIQUE, name TEXT, category TEXT,
  kind TEXT,               -- 'merchandise' | 'component' | 'kit' (made in-house)
  sellable INTEGER DEFAULT 1, description TEXT, supplier_id INTEGER,
  avg_cost REAL, price REAL, reorder_point INTEGER, safety_stock INTEGER DEFAULT 0,
  lead_time_days INTEGER, uom TEXT DEFAULT 'ea', dimensions TEXT, finish TEXT, fabric TEXT,
  image TEXT, art TEXT, source_url TEXT, created_via TEXT DEFAULT 'seed', active INTEGER DEFAULT 1,
  last_review_date TEXT, lot_size INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS inventory (
  item_id INTEGER, location_id INTEGER, qty REAL DEFAULT 0, PRIMARY KEY (item_id, location_id));
CREATE TABLE IF NOT EXISTS inv_txns (
  id INTEGER PRIMARY KEY, ts TEXT, item_id INTEGER, location_id INTEGER, qty REAL, unit_cost REAL,
  value REAL, type TEXT, reason_code TEXT, ref_type TEXT, ref_id INTEGER, user_id INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY, name TEXT, email TEXT, phone TEXT, address TEXT, kind TEXT, notes TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS sales_orders (
  id INTEGER PRIMARY KEY, number TEXT UNIQUE, customer_id INTEGER, location_id INTEGER, channel TEXT,
  status TEXT, order_date TEXT, requested_date TEXT, fulfilled_date TEXT, closed_date TEXT, cancelled_date TEXT,
  subtotal REAL, discount REAL, tax REAL, total REAL, cogs REAL DEFAULT 0, tax_rate REAL,
  payment_method TEXT, created_by INTEGER, notes TEXT, cancel_reason TEXT,
  fulfillment TEXT, ship_address TEXT, payment_status TEXT, card_brand TEXT, card_last4 TEXT);
CREATE TABLE IF NOT EXISTS so_lines (
  id INTEGER PRIMARY KEY, order_id INTEGER, item_id INTEGER, qty REAL, unit_price REAL, discount_pct REAL DEFAULT 0,
  unit_cost REAL DEFAULT 0, backorder_qty REAL DEFAULT 0, eta_date TEXT, returned_qty REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS returns (
  id INTEGER PRIMARY KEY, number TEXT UNIQUE, kind TEXT, order_id INTEGER, customer_id INTEGER, location_id INTEGER,
  date TEXT, reason_code TEXT, refund REAL, tax_refund REAL, cogs_reversed REAL, exchange_order_id INTEGER,
  amount_due REAL DEFAULT 0, notes TEXT, user_id INTEGER);
CREATE TABLE IF NOT EXISTS return_lines (
  id INTEGER PRIMARY KEY, return_id INTEGER, so_line_id INTEGER, item_id INTEGER, qty REAL, unit_price REAL,
  unit_cost REAL, disposition TEXT, reason_code TEXT, location_id INTEGER);
CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY, number TEXT UNIQUE, supplier_id INTEGER, location_id INTEGER, status TEXT,
  order_date TEXT, expected_date TEXT, received_date TEXT, closed_date TEXT, quoted_lead_days INTEGER,
  terms_days INTEGER, due_date TEXT, total REAL, paid_amount REAL DEFAULT 0, paid_date TEXT,
  source TEXT, notes TEXT, created_by INTEGER);
CREATE TABLE IF NOT EXISTS po_lines (
  id INTEGER PRIMARY KEY, po_id INTEGER, item_id INTEGER, qty_ordered REAL, qty_received REAL DEFAULT 0, unit_cost REAL);
CREATE TABLE IF NOT EXISTS po_receipts (
  id INTEGER PRIMARY KEY, po_id INTEGER, po_line_id INTEGER, item_id INTEGER, date TEXT, qty REAL,
  location_id INTEGER, unit_cost REAL, user_id INTEGER);
CREATE TABLE IF NOT EXISTS supplier_payments (
  id INTEGER PRIMARY KEY, po_id INTEGER, supplier_id INTEGER, date TEXT, amount REAL, user_id INTEGER);
CREATE TABLE IF NOT EXISTS boms (
  id INTEGER PRIMARY KEY, parent_id INTEGER, component_id INTEGER, qty_per REAL);
CREATE TABLE IF NOT EXISTS production_orders (
  id INTEGER PRIMARY KEY, number TEXT UNIQUE, item_id INTEGER, location_id INTEGER, status TEXT,
  qty_planned REAL, qty_started REAL DEFAULT 0, qty_good REAL DEFAULT 0, qty_scrapped REAL DEFAULT 0,
  qty_reworked REAL DEFAULT 0, scrap_reason TEXT, rework_reason TEXT, created_date TEXT, due_date TEXT,
  start_time TEXT, finish_time TEXT, component_cost REAL DEFAULT 0, unit_cost REAL DEFAULT 0,
  scrap_cost REAL DEFAULT 0, notes TEXT, created_by INTEGER);
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY, date TEXT, category TEXT, description TEXT, amount REAL, user_id INTEGER);
CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY, date TEXT, item_id INTEGER, customer_id INTEGER, name TEXT, email TEXT, message TEXT,
  status TEXT, response TEXT, responded_by INTEGER, responded_at TEXT);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY, date TEXT, user_id INTEGER, notes TEXT, items_reviewed INTEGER, pos_created INTEGER, next_review TEXT);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY, ts TEXT, user_id INTEGER, user_name TEXT, action TEXT, detail TEXT);
CREATE TABLE IF NOT EXISTS payment_cards (
  id INTEGER PRIMARY KEY, customer_id INTEGER, brand TEXT, last4 TEXT, exp_month INTEGER, exp_year INTEGER,
  holder TEXT, token TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY, ts TEXT, audience TEXT, customer_id INTEGER, kind TEXT, title TEXT, body TEXT, link TEXT);
CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id INTEGER, user_id INTEGER, PRIMARY KEY (notification_id, user_id));
CREATE INDEX IF NOT EXISTS ix_txn_item ON inv_txns(item_id, ts);
CREATE INDEX IF NOT EXISTS ix_txn_ts ON inv_txns(ts);
CREATE INDEX IF NOT EXISTS ix_so_date ON sales_orders(order_date);
CREATE INDEX IF NOT EXISTS ix_sol_order ON so_lines(order_id);
CREATE INDEX IF NOT EXISTS ix_pol_po ON po_lines(po_id);
CREATE INDEX IF NOT EXISTS ix_notif_aud ON notifications(audience, customer_id, id);
`;

export function schemaPg() {
  return SCHEMA_SQLITE
    .replace(/id INTEGER PRIMARY KEY/g, 'id SERIAL PRIMARY KEY')
    .replace(/ REAL/g, ' DOUBLE PRECISION');
}
export const TABLES = ['settings', 'users', 'sessions', 'locations', 'suppliers', 'items', 'inventory', 'inv_txns', 'customers', 'sales_orders', 'so_lines', 'returns', 'return_lines', 'purchase_orders', 'po_lines', 'po_receipts', 'supplier_payments', 'boms', 'production_orders', 'expenses', 'inquiries', 'reviews', 'activity', 'payment_cards', 'notifications', 'notification_reads'];
// Columns added after the first release: older databases get them with ALTER TABLE on open.
export const ADDED_COLUMNS = [
  ['sales_orders', 'fulfillment', 'TEXT'], ['sales_orders', 'ship_address', 'TEXT'], ['sales_orders', 'payment_status', 'TEXT'],
  ['sales_orders', 'card_brand', 'TEXT'], ['sales_orders', 'card_last4', 'TEXT'],
];
