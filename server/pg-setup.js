// Builds the SQL to deploy Vitality Home onto Supabase Postgres:
//  1) migrationSQL(): tables, indexes, Row Level Security, private helper schema, reset function, storage bucket
//  2) dataChunks(): the simulated 6-month history (generated locally) as INSERT statements
//  3) SNAPSHOT_SQL: copies the loaded data into vh_private so "Regenerate demo data" can restore it, date-shifted to today
import { schemaPg, TABLES } from './schema.js';

export const BUSINESS_TABLES = ['locations', 'suppliers', 'items', 'inventory', 'inv_txns', 'customers', 'sales_orders', 'so_lines', 'returns', 'return_lines',
  'purchase_orders', 'po_lines', 'po_receipts', 'supplier_payments', 'boms', 'production_orders', 'expenses', 'inquiries', 'reviews', 'activity', 'payment_cards', 'notifications', 'notification_reads'];
const DATE_COLS = {
  items: ['last_review_date', 'created_at'], inv_txns: ['ts'], customers: ['created_at'],
  sales_orders: ['order_date', 'requested_date', 'fulfilled_date', 'closed_date', 'cancelled_date'], so_lines: ['eta_date'], returns: ['date'],
  purchase_orders: ['order_date', 'expected_date', 'received_date', 'closed_date', 'due_date', 'paid_date'], po_receipts: ['date'], supplier_payments: ['date'],
  production_orders: ['created_date', 'due_date', 'start_time', 'finish_time'], expenses: ['date'], inquiries: ['date', 'responded_at'], reviews: ['date', 'next_review'], activity: ['ts'], payment_cards: ['created_at'], notifications: ['ts'],
};
const ID_TABLES = TABLES.filter(t => !['settings', 'sessions', 'inventory', 'notification_reads'].includes(t));

export function migrationSQL() {
  return `${schemaPg()}
-- No table is reachable through the public Data API: the Edge Function talks to Postgres directly.
${TABLES.map(t => `ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;\nREVOKE ALL ON public.${t} FROM anon, authenticated;`).join('\n')}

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
  TRUNCATE ${BUSINESS_TABLES.map(t => `public.${t}`).join(', ')};
${BUSINESS_TABLES.map(t => `  INSERT INTO public.${t} SELECT * FROM vh_private.snap_${t};`).join('\n')}
${Object.entries(DATE_COLS).map(([t, cols]) => `  UPDATE public.${t} SET ${cols.map(c => `${c} = vh_private.shift(${c}, n)`).join(', ')};`).join('\n')}
  DELETE FROM public.users WHERE role = 'customer' AND customer_id NOT IN (SELECT id FROM public.customers);
${BUSINESS_TABLES.filter(t => ID_TABLES.includes(t)).map(t => `  PERFORM setval(pg_get_serial_sequence('public.${t}', 'id'), coalesce((SELECT max(id) FROM public.${t}), 0) + 1, false);`).join('\n')}
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION vh_private.shift(text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION vh_private.reset_demo() FROM PUBLIC, anon, authenticated;
`;
}

export function storageSQL() {
  return `INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('uploads', 'uploads', true, 10485760, ARRAY['image/png','image/jpeg','image/webp','image/gif','image/avif','image/svg+xml'])
ON CONFLICT (id) DO NOTHING;`;
}

export const SNAPSHOT_SQL = BUSINESS_TABLES.map(t => `DROP TABLE IF EXISTS vh_private.snap_${t}; CREATE TABLE vh_private.snap_${t} AS SELECT * FROM public.${t};`).join('\n');

const lit = v => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? (Number.isFinite(v) ? String(v) : 'NULL') : `'${String(v).replace(/'/g, "''")}'`);

// sqliteDb: a sql.js Database. Returns SQL strings of roughly maxBytes each.
export function dataChunks(sqliteDb, maxBytes = 900000) {
  const chunks = []; let cur = '';
  const push = s => { if (cur.length + s.length > maxBytes && cur) { chunks.push(cur); cur = ''; } cur += s + '\n'; };
  for (const t of TABLES) {
    if (t === 'sessions') continue;
    const res = sqliteDb.exec(`SELECT * FROM ${t}`);
    if (!res.length) continue;
    const { columns, values } = res[0];
    for (let i = 0; i < values.length; i += 300) {
      const rows = values.slice(i, i + 300).map(r => `(${r.map(lit).join(',')})`).join(',\n');
      push(`INSERT INTO public.${t} (${columns.join(',')}) VALUES\n${rows};`);
    }
  }
  push(ID_TABLES.map(t => `SELECT setval(pg_get_serial_sequence('public.${t}', 'id'), coalesce((SELECT max(id) FROM public.${t}), 0) + 1, false);`).join('\n'));
  if (cur) chunks.push(cur);
  return chunks;
}
