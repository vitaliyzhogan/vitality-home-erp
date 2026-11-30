// Test harness: serves dist/api-bundle.cjs exactly the way the Supabase Edge Function loads it (eval with a require shim).
import fs from 'node:fs';
import express from 'express';
import postgres from 'postgres';
import crypto from 'node:crypto';
import * as asyncHooks from 'node:async_hooks';
import * as bufferMod from 'node:buffer';
const code = fs.readFileSync(new URL('../dist/api-bundle.cjs', import.meta.url), 'utf8');
const mods = { express, postgres, 'node:crypto': crypto, 'node:async_hooks': asyncHooks, 'node:buffer': bufferMod };
const module = { exports: {} };
new Function('require', 'module', 'exports', code)(n => { if (!(n in mods)) throw new Error('missing module ' + n); return mods[n]; }, module, module.exports);
const { createApp, db, openPg } = module.exports;
db.setBackend(openPg(process.env.DATABASE_URL));
const events = [];
const app = createApp({ broadcast: async e => events.push(e), reset: async () => ({ shifted_days: await db.val('SELECT vh_private.reset_demo()') }) });
app.listen(Number(process.env.PORT || 3999), () => console.log('Vitality Home ERP running (bundle)'));
