// Load Vitality Home into any Postgres (local test DB or Supabase via its connection string):
//   node scripts/load-pg.mjs "postgresql://user:pass@host:5432/postgres"
// Simulates a fresh 6-month history locally, then creates tables, loads the data and takes the demo snapshot.
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

const url = process.argv[2] || process.env.DATABASE_URL;
if (!url) { console.error('Usage: node scripts/load-pg.mjs <postgres connection string>'); process.exit(1); }
process.env.VH_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-seed-'));
const { seed } = await import('../server/seed.js');
const db = await import('../server/db.js');
const { migrationSQL, storageSQL, dataChunks, SNAPSHOT_SQL } = await import('../server/pg-setup.js');
console.log('Simulating 6 months of history…', await seed());
const sqlite = (await import('../server/db-sqlite.js'));
const initSqlJs = (await import('sql.js')).default;
const SQL = await initSqlJs();
const local = new SQL.Database(fs.readFileSync(sqlite.DB_FILE));
const pg = postgres(url, { prepare: false, onnotice: () => {}, max: 1 });
const drop = (await import('../server/schema.js')).TABLES.map(t => `DROP TABLE IF EXISTS public.${t} CASCADE;`).join('\n');
await pg.unsafe(drop);
await pg.unsafe(migrationSQL());
if (process.argv.includes('--storage')) await pg.unsafe(storageSQL());
for (const c of dataChunks(local)) await pg.unsafe(c);
await pg.unsafe(SNAPSHOT_SQL);
const n = await pg`select count(*)::int as n from public.inv_txns`;
console.log(`Loaded. ${n[0].n} inventory transactions.`);
await pg.end();
fs.rmSync(process.env.VH_DATA_DIR, { recursive: true, force: true });
