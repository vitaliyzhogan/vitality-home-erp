
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT, label TEXT, grp TEXT);
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY, email TEXT UNIQUE, name TEXT, role TEXT, password_hash TEXT,
  customer_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS locations (
  id SERIAL PRIMARY KEY, code TEXT UNIQUE, name TEXT, city TEXT, kind TEXT, sellable INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY, name TEXT, contact_name TEXT, email TEXT, phone TEXT, address TEXT, website TEXT,
  lead_time_days INTEGER, payment_terms_days INTEGER, terms_label TEXT, notes TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY, sku TEXT UNIQUE, barcode TEXT UNIQUE, name TEXT, category TEXT,
  kind TEXT,               -- 'merchandise' | 'component' | 'kit' (made in-house)
  sellable INTEGER DEFAULT 1, description TEXT, supplier_id INTEGER,
  avg_cost DOUBLE PRECISION, price DOUBLE PRECISION, reorder_point INTEGER, safety_stock INTEGER DEFAULT 0,
  lead_time_days INTEGER, uom TEXT DEFAULT 'ea', dimensions TEXT, finish TEXT, fabric TEXT,
  image TEXT, art TEXT, source_url TEXT, created_via TEXT DEFAULT 'seed', active INTEGER DEFAULT 1,
  last_review_date TEXT, lot_size INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS inventory (
  item_id INTEGER, location_id INTEGER, qty DOUBLE PRECISION DEFAULT 0, PRIMARY KEY (item_id, location_id));
CREATE TABLE IF NOT EXISTS inv_txns (
  id SERIAL PRIMARY KEY, ts TEXT, item_id INTEGER, location_id INTEGER, qty DOUBLE PRECISION, unit_cost DOUBLE PRECISION,
  value DOUBLE PRECISION, type TEXT, reason_code TEXT, ref_type TEXT, ref_id INTEGER, user_id INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY, name TEXT, email TEXT, phone TEXT, address TEXT, kind TEXT, notes TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS sales_orders (
  id SERIAL PRIMARY KEY, number TEXT UNIQUE, customer_id INTEGER, location_id INTEGER, channel TEXT,
  status TEXT, order_date TEXT, requested_date TEXT, fulfilled_date TEXT, closed_date TEXT, cancelled_date TEXT,
  subtotal DOUBLE PRECISION, discount DOUBLE PRECISION, tax DOUBLE PRECISION, total DOUBLE PRECISION, cogs DOUBLE PRECISION DEFAULT 0, tax_rate DOUBLE PRECISION,
  payment_method TEXT, created_by INTEGER, notes TEXT, cancel_reason TEXT);
CREATE TABLE IF NOT EXISTS so_lines (
  id SERIAL PRIMARY KEY, order_id INTEGER, item_id INTEGER, qty DOUBLE PRECISION, unit_price DOUBLE PRECISION, discount_pct DOUBLE PRECISION DEFAULT 0,
  unit_cost DOUBLE PRECISION DEFAULT 0, backorder_qty DOUBLE PRECISION DEFAULT 0, eta_date TEXT, returned_qty DOUBLE PRECISION DEFAULT 0);
CREATE TABLE IF NOT EXISTS returns (
  id SERIAL PRIMARY KEY, number TEXT UNIQUE, kind TEXT, order_id INTEGER, customer_id INTEGER, location_id INTEGER,
  date TEXT, reason_code TEXT, refund DOUBLE PRECISION, tax_refund DOUBLE PRECISION, cogs_reversed DOUBLE PRECISION, exchange_order_id INTEGER,
  amount_due DOUBLE PRECISION DEFAULT 0, notes TEXT, user_id INTEGER);
CREATE TABLE IF NOT EXISTS return_lines (
  id SERIAL PRIMARY KEY, return_id INTEGER, so_line_id INTEGER, item_id INTEGER, qty DOUBLE PRECISION, unit_price DOUBLE PRECISION,
  unit_cost DOUBLE PRECISION, disposition TEXT, reason_code TEXT, location_id INTEGER);
CREATE TABLE IF NOT EXISTS purchase_orders (
  id SERIAL PRIMARY KEY, number TEXT UNIQUE, supplier_id INTEGER, location_id INTEGER, status TEXT,
  order_date TEXT, expected_date TEXT, received_date TEXT, closed_date TEXT, quoted_lead_days INTEGER,
  terms_days INTEGER, due_date TEXT, total DOUBLE PRECISION, paid_amount DOUBLE PRECISION DEFAULT 0, paid_date TEXT,
  source TEXT, notes TEXT, created_by INTEGER);
CREATE TABLE IF NOT EXISTS po_lines (
  id SERIAL PRIMARY KEY, po_id INTEGER, item_id INTEGER, qty_ordered DOUBLE PRECISION, qty_received DOUBLE PRECISION DEFAULT 0, unit_cost DOUBLE PRECISION);
CREATE TABLE IF NOT EXISTS po_receipts (
  id SERIAL PRIMARY KEY, po_id INTEGER, po_line_id INTEGER, item_id INTEGER, date TEXT, qty DOUBLE PRECISION,
  location_id INTEGER, unit_cost DOUBLE PRECISION, user_id INTEGER);
CREATE TABLE IF NOT EXISTS supplier_payments (
  id SERIAL PRIMARY KEY, po_id INTEGER, supplier_id INTEGER, date TEXT, amount DOUBLE PRECISION, user_id INTEGER);
CREATE TABLE IF NOT EXISTS boms (
  id SERIAL PRIMARY KEY, parent_id INTEGER, component_id INTEGER, qty_per DOUBLE PRECISION);
CREATE TABLE IF NOT EXISTS production_orders (
  id SERIAL PRIMARY KEY, number TEXT UNIQUE, item_id INTEGER, location_id INTEGER, status TEXT,
  qty_planned DOUBLE PRECISION, qty_started DOUBLE PRECISION DEFAULT 0, qty_good DOUBLE PRECISION DEFAULT 0, qty_scrapped DOUBLE PRECISION DEFAULT 0,
  qty_reworked DOUBLE PRECISION DEFAULT 0, scrap_reason TEXT, rework_reason TEXT, created_date TEXT, due_date TEXT,
  start_time TEXT, finish_time TEXT, component_cost DOUBLE PRECISION DEFAULT 0, unit_cost DOUBLE PRECISION DEFAULT 0,
  scrap_cost DOUBLE PRECISION DEFAULT 0, notes TEXT, created_by INTEGER);
CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY, date TEXT, category TEXT, description TEXT, amount DOUBLE PRECISION, user_id INTEGER);
CREATE TABLE IF NOT EXISTS inquiries (
  id SERIAL PRIMARY KEY, date TEXT, item_id INTEGER, customer_id INTEGER, name TEXT, email TEXT, message TEXT,
  status TEXT, response TEXT, responded_by INTEGER, responded_at TEXT);
CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY, date TEXT, user_id INTEGER, notes TEXT, items_reviewed INTEGER, pos_created INTEGER, next_review TEXT);
CREATE TABLE IF NOT EXISTS activity (
  id SERIAL PRIMARY KEY, ts TEXT, user_id INTEGER, user_name TEXT, action TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS ix_txn_item ON inv_txns(item_id, ts);
CREATE INDEX IF NOT EXISTS ix_txn_ts ON inv_txns(ts);
CREATE INDEX IF NOT EXISTS ix_so_date ON sales_orders(order_date);
CREATE INDEX IF NOT EXISTS ix_sol_order ON so_lines(order_id);
CREATE INDEX IF NOT EXISTS ix_pol_po ON po_lines(po_id);

-- No table is reachable through the public Data API: the Edge Function talks to Postgres directly.
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.settings FROM anon, authenticated;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.users FROM anon, authenticated;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sessions FROM anon, authenticated;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.locations FROM anon, authenticated;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.suppliers FROM anon, authenticated;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.items FROM anon, authenticated;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventory FROM anon, authenticated;
ALTER TABLE public.inv_txns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inv_txns FROM anon, authenticated;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customers FROM anon, authenticated;
ALTER TABLE public.sales_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sales_orders FROM anon, authenticated;
ALTER TABLE public.so_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.so_lines FROM anon, authenticated;
ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.returns FROM anon, authenticated;
ALTER TABLE public.return_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.return_lines FROM anon, authenticated;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.purchase_orders FROM anon, authenticated;
ALTER TABLE public.po_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.po_lines FROM anon, authenticated;
ALTER TABLE public.po_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.po_receipts FROM anon, authenticated;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.supplier_payments FROM anon, authenticated;
ALTER TABLE public.boms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boms FROM anon, authenticated;
ALTER TABLE public.production_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.production_orders FROM anon, authenticated;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expenses FROM anon, authenticated;
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inquiries FROM anon, authenticated;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reviews FROM anon, authenticated;
ALTER TABLE public.activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.activity FROM anon, authenticated;

CREATE SCHEMA IF NOT EXISTS vh_private;
REVOKE ALL ON SCHEMA vh_private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION vh_private.shift(t text, n int) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN t IS NULL OR t = '' THEN t
    WHEN length(t) = 10 THEN to_char(t::date + n, 'YYYY-MM-DD')
    ELSE to_char(t::timestamp + make_interval(days => n), 'YYYY-MM-DD HH24:MI:SS') END $$;

-- Restore the demo snapshot and move every date forward so the 6-month history ends today (Utah time).
CREATE OR REPLACE FUNCTION vh_private.reset_demo() RETURNS int LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE n int;
BEGIN
  SELECT ((now() AT TIME ZONE 'America/Denver')::date - value::date) INTO n FROM public.settings WHERE key = 'snapshot_date';
  n := coalesce(n, 0);
  TRUNCATE public.locations, public.suppliers, public.items, public.inventory, public.inv_txns, public.customers, public.sales_orders, public.so_lines, public.returns, public.return_lines, public.purchase_orders, public.po_lines, public.po_receipts, public.supplier_payments, public.boms, public.production_orders, public.expenses, public.inquiries, public.reviews, public.activity;
  INSERT INTO public.locations SELECT * FROM vh_private.snap_locations;
  INSERT INTO public.suppliers SELECT * FROM vh_private.snap_suppliers;
  INSERT INTO public.items SELECT * FROM vh_private.snap_items;
  INSERT INTO public.inventory SELECT * FROM vh_private.snap_inventory;
  INSERT INTO public.inv_txns SELECT * FROM vh_private.snap_inv_txns;
  INSERT INTO public.customers SELECT * FROM vh_private.snap_customers;
  INSERT INTO public.sales_orders SELECT * FROM vh_private.snap_sales_orders;
  INSERT INTO public.so_lines SELECT * FROM vh_private.snap_so_lines;
  INSERT INTO public.returns SELECT * FROM vh_private.snap_returns;
  INSERT INTO public.return_lines SELECT * FROM vh_private.snap_return_lines;
  INSERT INTO public.purchase_orders SELECT * FROM vh_private.snap_purchase_orders;
  INSERT INTO public.po_lines SELECT * FROM vh_private.snap_po_lines;
  INSERT INTO public.po_receipts SELECT * FROM vh_private.snap_po_receipts;
  INSERT INTO public.supplier_payments SELECT * FROM vh_private.snap_supplier_payments;
  INSERT INTO public.boms SELECT * FROM vh_private.snap_boms;
  INSERT INTO public.production_orders SELECT * FROM vh_private.snap_production_orders;
  INSERT INTO public.expenses SELECT * FROM vh_private.snap_expenses;
  INSERT INTO public.inquiries SELECT * FROM vh_private.snap_inquiries;
  INSERT INTO public.reviews SELECT * FROM vh_private.snap_reviews;
  INSERT INTO public.activity SELECT * FROM vh_private.snap_activity;
  UPDATE public.items SET last_review_date = vh_private.shift(last_review_date, n), created_at = vh_private.shift(created_at, n);
  UPDATE public.inv_txns SET ts = vh_private.shift(ts, n);
  UPDATE public.customers SET created_at = vh_private.shift(created_at, n);
  UPDATE public.sales_orders SET order_date = vh_private.shift(order_date, n), requested_date = vh_private.shift(requested_date, n), fulfilled_date = vh_private.shift(fulfilled_date, n), closed_date = vh_private.shift(closed_date, n), cancelled_date = vh_private.shift(cancelled_date, n);
  UPDATE public.so_lines SET eta_date = vh_private.shift(eta_date, n);
  UPDATE public.returns SET date = vh_private.shift(date, n);
  UPDATE public.purchase_orders SET order_date = vh_private.shift(order_date, n), expected_date = vh_private.shift(expected_date, n), received_date = vh_private.shift(received_date, n), closed_date = vh_private.shift(closed_date, n), due_date = vh_private.shift(due_date, n), paid_date = vh_private.shift(paid_date, n);
  UPDATE public.po_receipts SET date = vh_private.shift(date, n);
  UPDATE public.supplier_payments SET date = vh_private.shift(date, n);
  UPDATE public.production_orders SET created_date = vh_private.shift(created_date, n), due_date = vh_private.shift(due_date, n), start_time = vh_private.shift(start_time, n), finish_time = vh_private.shift(finish_time, n);
  UPDATE public.expenses SET date = vh_private.shift(date, n);
  UPDATE public.inquiries SET date = vh_private.shift(date, n), responded_at = vh_private.shift(responded_at, n);
  UPDATE public.reviews SET date = vh_private.shift(date, n), next_review = vh_private.shift(next_review, n);
  UPDATE public.activity SET ts = vh_private.shift(ts, n);
  DELETE FROM public.users WHERE role = 'customer' AND customer_id NOT IN (SELECT id FROM public.customers);
  PERFORM setval(pg_get_serial_sequence('public.locations', 'id'), coalesce((SELECT max(id) FROM public.locations), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.suppliers', 'id'), coalesce((SELECT max(id) FROM public.suppliers), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.items', 'id'), coalesce((SELECT max(id) FROM public.items), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.inv_txns', 'id'), coalesce((SELECT max(id) FROM public.inv_txns), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.customers', 'id'), coalesce((SELECT max(id) FROM public.customers), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.sales_orders', 'id'), coalesce((SELECT max(id) FROM public.sales_orders), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.so_lines', 'id'), coalesce((SELECT max(id) FROM public.so_lines), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.returns', 'id'), coalesce((SELECT max(id) FROM public.returns), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.return_lines', 'id'), coalesce((SELECT max(id) FROM public.return_lines), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.purchase_orders', 'id'), coalesce((SELECT max(id) FROM public.purchase_orders), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.po_lines', 'id'), coalesce((SELECT max(id) FROM public.po_lines), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.po_receipts', 'id'), coalesce((SELECT max(id) FROM public.po_receipts), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.supplier_payments', 'id'), coalesce((SELECT max(id) FROM public.supplier_payments), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.boms', 'id'), coalesce((SELECT max(id) FROM public.boms), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.production_orders', 'id'), coalesce((SELECT max(id) FROM public.production_orders), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.expenses', 'id'), coalesce((SELECT max(id) FROM public.expenses), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.inquiries', 'id'), coalesce((SELECT max(id) FROM public.inquiries), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.reviews', 'id'), coalesce((SELECT max(id) FROM public.reviews), 0) + 1, false);
  PERFORM setval(pg_get_serial_sequence('public.activity', 'id'), coalesce((SELECT max(id) FROM public.activity), 0) + 1, false);
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION vh_private.shift(text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION vh_private.reset_demo() FROM PUBLIC, anon, authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('uploads', 'uploads', true, 10485760, ARRAY['image/png','image/jpeg','image/webp','image/gif','image/avif','image/svg+xml'])
ON CONFLICT (id) DO NOTHING;
