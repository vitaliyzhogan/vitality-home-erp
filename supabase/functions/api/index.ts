// Vitality Home ERP — Supabase Edge Function "api".
// The full API (dist/api-bundle.cjs, built from /server with esbuild) is loaded from a pinned commit of the
// project's GitHub repo, so the code that runs is exactly the code that was tested and committed.
import express from 'express';
import postgres from 'postgres';
import crypto from 'node:crypto';
import * as asyncHooks from 'node:async_hooks';
import * as bufferMod from 'node:buffer';

const REPO = Deno.env.get('VH_REPO') ?? 'vitaliyzhogan/vitality-home-erp';
const REF = Deno.env.get('VH_REF') ?? '__REF__';
const RAW = `https://raw.githubusercontent.com/${REPO}/${REF}`;
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
let SECRET = '';
try { SECRET = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? ''; } catch (_) { /* fall back below */ }
const LEGACY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const keyHeaders = (): Record<string, string> => (SECRET ? { apikey: SECRET } : { apikey: LEGACY, Authorization: `Bearer ${LEGACY}` });

async function load() {
  const res = await fetch(`${RAW}/dist/api-bundle.cjs`);
  if (!res.ok) throw new Error(`Could not load API bundle (${res.status})`);
  const code = await res.text();
  const mods: Record<string, unknown> = { express, postgres, 'node:crypto': crypto, 'node:async_hooks': asyncHooks, 'node:buffer': bufferMod };
  const module = { exports: {} as any };
  new Function('require', 'module', 'exports', code)((n: string) => { if (!(n in mods)) throw new Error('missing module ' + n); return mods[n]; }, module, module.exports);
  return module.exports;
}
const { createApp, db, openPg } = await load();
db.setBackend(openPg(Deno.env.get('SUPABASE_DB_URL')!));

// live updates for every signed-in screen → Supabase Realtime broadcast on channel "vh-live"
async function broadcast(payload: unknown) {
  await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
    method: 'POST', headers: { ...keyHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ topic: 'vh-live', event: 'change', payload }] }),
  });
}
// clipped / uploaded product photos → public Storage bucket "uploads"
async function storeImage(name: string, buf: Uint8Array, type: string) {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/uploads/${name}`, { method: 'POST', headers: { ...keyHeaders(), 'Content-Type': type, 'x-upsert': 'true' }, body: buf });
  if (!r.ok) throw new Error(`Image upload failed (${r.status}): ${await r.text()}`);
  return `${SUPABASE_URL}/storage/v1/object/public/uploads/${name}`;
}
const app = createApp({ broadcast, storeImage, reset: async () => ({ shifted_days: await db.val('SELECT vh_private.reset_demo()') }) });

// one-time data load (guarded by a secret token): runs the generated SQL files from the same commit
const SETUP_TOKEN = Deno.env.get('VH_SETUP_TOKEN');
app.post('/api/setup', async (req: any, res: any) => {
  if (!SETUP_TOKEN || req.headers['x-setup-token'] !== SETUP_TOKEN) return res.status(403).json({ error: 'Forbidden' });
  try {
    const files: string[] = req.body.files ?? [];
    const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1, onnotice: () => {} });
    const done = [];
    for (const f of files) {
      if (!/^[\w.-]+\.sql$/.test(f)) throw new Error('bad file name');
      const r = await fetch(`${RAW}/dist/sql/${f}`);
      if (!r.ok) throw new Error(`fetch ${f}: ${r.status}`);
      await sql.unsafe(await r.text());
      done.push(f);
    }
    await sql.end();
    res.json({ ok: true, done });
  } catch (e) { res.status(500).json({ error: String((e as Error).message) }); }
});
app.listen(8000);
