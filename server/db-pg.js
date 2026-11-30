// Production backend: Supabase Postgres via postgres.js. Transactions are tracked per request
// with AsyncLocalStorage, so concurrent requests never share a transaction.
import postgres from 'postgres';
import { AsyncLocalStorage } from 'node:async_hooks';

// translate @name / ? placeholders into $1..$n
export function compile(sql, params) {
  if (params === undefined) return { text: sql, values: [] };
  if (Array.isArray(params)) { let i = 0; return { text: sql.replace(/\?/g, () => '$' + (++i)), values: params }; }
  const names = [], values = [];
  const text = sql.replace(/@([A-Za-z_]\w*)/g, (m, n) => {
    let idx = names.indexOf(n);
    if (idx < 0) { names.push(n); values.push(params[n] === undefined ? null : params[n]); idx = names.length - 1; }
    return '$' + (idx + 1);
  });
  return { text, values };
}

export function openPg(url) {
  const pool = postgres(url, {
    prepare: false, max: 5, idle_timeout: 20, connect_timeout: 15, onnotice: () => {},
    types: { num: { to: 1700, from: [20, 1700], serialize: x => String(x), parse: x => Number(x) } },
  });
  const als = new AsyncLocalStorage();
  const conn = () => { const s = als.getStore(); return s ? s.sql : pool; };
  return {
    kind: 'pg',
    async all(sql, p) { const { text, values } = compile(sql, p); const r = await conn().unsafe(text, values); return Array.from(r); },
    async run(sql, p) { const { text, values } = compile(sql, p); const r = await conn().unsafe(text, values); return { changes: r.count }; },
    tx(fn) {
      const s = als.getStore();
      if (s) return s.sql.savepoint(sp => als.run({ sql: sp }, fn));
      return pool.begin(t => als.run({ sql: t }, fn));
    },
    pool,
  };
}
