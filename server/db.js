// Database facade. Every call is async so the same business logic runs on
// SQLite locally (db-sqlite.js) or on Supabase Postgres in production (db-pg.js).
let backend = null;
export function setBackend(b) { backend = b; }
export const kind = () => (backend ? backend.kind : null);
const NO_ID = new Set(['sessions', 'settings', 'inventory', 'notification_reads']);

function check(params) {
  if (!params) return;
  for (const v of Object.values(params)) if (v && typeof v.then === 'function') throw new Error('Internal error: unawaited value passed to SQL');
}
export function bind(params) {
  if (params === undefined) return undefined;
  const fix = v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  if (Array.isArray(params)) return params.map(fix);
  const o = {};
  for (const [k, v] of Object.entries(params)) o[k] = fix(v);
  return o;
}
export async function all(sql, params) { check(params); return backend.all(sql, bind(params)); }
export async function get(sql, params) { return (await all(sql, params))[0]; }
export async function val(sql, params) { const r = await get(sql, params); return r ? Object.values(r)[0] : undefined; }
export async function run(sql, params) { check(params); return backend.run(sql, bind(params)); }
export async function insert(table, obj) {
  const keys = Object.keys(obj);
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(k => '@' + k).join(',')})${NO_ID.has(table) ? '' : ' RETURNING id'}`;
  const rows = await all(sql, obj);
  return rows[0] ? rows[0].id : undefined;
}
export async function update(table, id, obj) {
  const keys = Object.keys(obj);
  if (!keys.length) return;
  await run(`UPDATE ${table} SET ${keys.map(k => `${k}=@${k}`).join(',')} WHERE id=@__id`, { ...obj, __id: id });
}
// Atomic unit of work; nested calls become savepoints.
export function tx(fn) { return backend.tx(fn); }
export function scheduleSave() { if (backend && backend.scheduleSave) backend.scheduleSave(); }
export function saveNow() { if (backend && backend.saveNow) backend.saveNow(); }
