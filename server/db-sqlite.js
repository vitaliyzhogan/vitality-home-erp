// Local backend: SQLite via sql.js (WebAssembly — no native install). File: data/vitality.db
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';
import { SCHEMA_SQLITE, ADDED_COLUMNS } from './schema.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.VH_DATA_DIR || path.join(here, '..', 'data');
export const DB_FILE = path.join(DATA_DIR, 'vitality.db');
let SQL = null;
export const exists = () => fs.existsSync(DB_FILE);

export async function openSqlite({ fresh = false } = {}) {
  if (!SQL) SQL = await initSqlJs();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = (!fresh && fs.existsSync(DB_FILE)) ? new SQL.Database(fs.readFileSync(DB_FILE)) : new SQL.Database();
  for (const [t, c, type] of ADDED_COLUMNS) {
    const has = db.exec(`PRAGMA table_info(${t})`);
    if (has.length && !has[0].values.some(r => r[1] === c)) db.run(`ALTER TABLE ${t} ADD COLUMN ${c} ${type}`);
  }
  db.run(SCHEMA_SQLITE);
  const als = new AsyncLocalStorage();
  let chain = Promise.resolve(), saveTimer = null;
  const prep = p => {
    if (p === undefined) return undefined;
    if (Array.isArray(p)) return p;
    const o = {}; for (const [k, v] of Object.entries(p)) o['@' + k] = v; return o;
  };
  function allSync(sql, params) {
    const stmt = db.prepare(sql);
    try { if (params !== undefined) stmt.bind(prep(params)); const rows = []; while (stmt.step()) rows.push(stmt.getAsObject()); return rows; }
    finally { stmt.free(); }
  }
  const saveNow = () => { const tmp = DB_FILE + '.tmp'; fs.writeFileSync(tmp, Buffer.from(db.export())); fs.renameSync(tmp, DB_FILE); };
  const backend = {
    kind: 'sqlite',
    all: async (sql, p) => allSync(sql, p),
    run: async (sql, p) => { allSync(sql, p); return { changes: db.getRowsModified() }; },
    async tx(fn) {
      const st = als.getStore();
      if (st) {
        const sp = 'sp' + (++st.depth);
        db.run(`SAVEPOINT ${sp}`);
        try { const r = await fn(); db.run(`RELEASE ${sp}`); return r; }
        catch (e) { db.run(`ROLLBACK TO ${sp}`); db.run(`RELEASE ${sp}`); throw e; }
        finally { st.depth--; }
      }
      const exec = () => als.run({ depth: 0 }, async () => {
        db.run('BEGIN');
        try { const r = await fn(); db.run('COMMIT'); return r; }
        catch (e) { try { db.run('ROLLBACK'); } catch (_) {} throw e; }
      });
      const p = chain.then(exec, exec);
      chain = p.catch(() => {});
      return p;
    },
    scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); },
    saveNow,
    raw: db,
  };
  return backend;
}
