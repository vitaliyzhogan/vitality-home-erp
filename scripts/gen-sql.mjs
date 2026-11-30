// Generates dist/sql/*.sql for a Supabase deployment: fresh simulated history ending today (Utah time).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.VH_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-gen-'));
process.env.VH_TZ = process.env.VH_TZ || 'America/Denver';
const { seed } = await import('../server/seed.js');
const { migrationSQL, storageSQL, dataChunks, SNAPSHOT_SQL } = await import('../server/pg-setup.js');
console.log(await seed());
const initSqlJs = (await import('sql.js')).default; const SQL = await initSqlJs();
const local = new SQL.Database(fs.readFileSync(path.join(process.env.VH_DATA_DIR, 'vitality.db')));
const out = new URL('../dist/sql/', import.meta.url).pathname;
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(out + '00_schema.sql', migrationSQL() + '\n' + storageSQL() + '\n');
const ch = dataChunks(local, 450000);
ch.forEach((c, i) => fs.writeFileSync(out + `data_${String(i).padStart(2, '0')}.sql`, c));
fs.writeFileSync(out + '99_snapshot.sql', SNAPSHOT_SQL + '\n');
console.log('wrote', fs.readdirSync(out));
