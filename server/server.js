// Local launcher: SQLite database + the same API the cloud uses + static front end + live updates (SSE).
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as db from './db.js';
import * as U from './util.js';
import { openSqlite, exists, DATA_DIR } from './db-sqlite.js';
import { createApp } from './app.js';
import { seed } from './seed.js';
import { openPg } from './db-pg.js';
const PG_URL = process.env.DATABASE_URL;

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 3000);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
const UPLOADS = path.join(DATA_DIR, 'uploads');

const clients = new Set();
function broadcast(evt) {
  const data = `data: ${JSON.stringify({ ...evt, at: U.nowTs() })}\n\n`;
  for (const c of clients) { try { c.write(data); } catch (_) {} }
}
setInterval(() => { for (const c of clients) { try { c.write(': ping\n\n'); } catch (_) {} } }, 25000);

const api = createApp({
  broadcast: async e => broadcast(e),
  onlineCount: () => clients.size,
  storeImage: async (name, buf) => { fs.mkdirSync(UPLOADS, { recursive: true }); fs.writeFileSync(path.join(UPLOADS, name), buf); return `/uploads/${name}`; },
  reset: async () => (PG_URL ? { shifted_days: await db.val('SELECT vh_private.reset_demo()') } : seed()),
});

const app = express();
app.get('/api/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  clients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'hello', online: clients.size })}\n\n`);
  broadcast({ type: 'presence', online: clients.size });
  req.on('close', () => { clients.delete(res); broadcast({ type: 'presence', online: clients.size }); });
});
app.get('/config.js', (req, res) => res.type('application/javascript').send('window.VH_CONFIG = { apiBase: "", mode: "local" };'));
app.use(api);
app.use('/uploads', express.static(UPLOADS));
app.use('/clipper-extension', express.static(path.join(ROOT, 'clipper-extension')));
app.get('/clipper-extension.zip', (req, res) => res.download(path.join(ROOT, 'clipper-extension.zip')));
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));

const lan = () => Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
async function start() {
  if (PG_URL) { db.setBackend(openPg(PG_URL)); console.log('Using Postgres at', PG_URL.replace(/:[^:@/]+@/, ':****@')); }
  else if (!exists() || process.argv.includes('--reset')) {
    console.log('Creating database with 6 months of simulated history…');
    console.log('  ', await seed());
  } else db.setBackend(await openSqlite());
  http.createServer(app).listen(PORT, '0.0.0.0', () => {
    console.log('\n  Vitality Home ERP running');
    console.log(`  → This computer:   http://localhost:${PORT}`);
    for (const ip of lan()) console.log(`  → Same Wi-Fi:      http://${ip}:${PORT}`);
  });
  if (!process.env.VH_NO_HTTPS) try {
    const certFile = path.join(DATA_DIR, 'cert.json');
    let pems;
    if (fs.existsSync(certFile)) pems = JSON.parse(fs.readFileSync(certFile, 'utf8'));
    else {
      const selfsigned = (await import('selfsigned')).default;
      pems = await selfsigned.generate([{ name: 'commonName', value: 'vitality-home.local' }], { days: 825, keySize: 2048 });
      fs.writeFileSync(certFile, JSON.stringify({ private: pems.private, cert: pems.cert }));
    }
    https.createServer({ key: pems.private, cert: pems.cert }, app).listen(HTTPS_PORT, '0.0.0.0', () => {
      for (const ip of lan()) console.log(`  → Phone camera:    https://${ip}:${HTTPS_PORT}  (accept the certificate warning once)`);
      console.log('\n  Staff login: manager@vitalityhome.com / vitality   ·   Customer: emma.whitaker@example.com / welcome\n');
    });
  } catch (e) { console.log('  (HTTPS unavailable:', e.message, ')'); }
  const shutdown = () => { try { db.saveNow(); } catch (_) {} process.exit(0); };
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
}
start();
