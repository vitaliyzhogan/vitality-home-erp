import { state, GET, POST, PUT, html, raw, money, money0, qty, pct, date, dt, badge, toast, errToast, modal, open, link, icon, $, $$, on, formData, itemCell, route, go, render, setScanHandler, isManager, isStaff, confirmBox, reloadMeta } from '../core.js';
import { pageHead, allItems } from './common.js';

// =============== SETTINGS ===============
const Settings = {
  title: 'Settings',
  async render() {
    setScanHandler(null);
    const [s, users] = await Promise.all([GET('/api/settings'), GET('/api/users')]);
    const groups = [...new Set(s.map(x => x.grp))];
    return html`${pageHead('Administration', 'Settings', 'Every calculation in the system reads these values. Change one, then re-open any report — the numbers update.')}
      <div class="grid g-2-1"><div><form data-f>${groups.map(g => html`<div class="card" style="margin-bottom:18px"><h3>${g}</h3><div class="form-grid">${s.filter(x => x.grp === g).map(x => html`<label class="field"><span>${x.label}</span><input name="${x.key}" value="${x.value}"></label>`)}</div></div>`)}
        <button class="btn lg">Save settings</button></form></div>
      <div><div class="card" style="margin-bottom:18px"><h3>Users & roles</h3><table class="t compact"><tbody>${users.map(u => html`<tr><td>${u.name}<div class="tiny muted">${u.email}</div></td><td>${badge(u.role, u.role === 'manager' ? 'b-wine' : u.role === 'associate' ? 'b-blue' : '')}</td></tr>`)}</tbody></table><button class="btn ghost sm" style="margin-top:12px" data-adduser>${icon('plus')} Add staff user</button>
        <p class="tiny muted" style="margin-top:10px">Managers: everything incl. dashboard, finance, payments, settings. Associates: selling, inventory, purchasing, production, planning. Customers: storefront, own orders.</p></div>
        <div class="card"><h3>Demo data</h3><p class="small">Regenerate the database with a fresh, realistic 6-month history ending today (all users are signed out and back in).</p><button class="btn danger" data-reset>Regenerate demo data</button></div></div></div>`;
  },
  after(view) {
    $('[data-f]', view).addEventListener('submit', async e => { e.preventDefault(); try { await PUT('/api/settings', formData(e.target)); await reloadMeta(); toast('Settings saved', 'ok'); render(); } catch (err) { errToast(err); } });
    $('[data-adduser]', view).addEventListener('click', () => {
      const m = modal({ title: 'Add staff user', body: html`<form data-u><label class="field"><span>Name</span><input name="name" required></label><label class="field"><span>Email</span><input name="email" type="email" required></label><div class="form-grid"><label class="field"><span>Role</span><select name="role"><option value="associate">Associate</option><option value="manager">Manager</option></select></label><label class="field"><span>Password (8+ characters)</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label></div></form>`, foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Add</button>` });
      m.el.querySelector('[data-go]').addEventListener('click', async () => { const f = m.el.querySelector('[data-u]'); if (!f.reportValidity()) return; try { await POST('/api/users', formData(f)); m.close(); toast('User added', 'ok'); render(); } catch (err) { errToast(err); } });
    });
    $('[data-reset]', view).addEventListener('click', async () => {
      if (!(await confirmBox('Regenerate all data?', 'This replaces every order, PO, work order and transaction with a fresh simulated 6-month history ending today.', 'Regenerate', true))) return;
      toast('Regenerating — about 5 seconds…');
      try { await POST('/api/admin/reset'); location.reload(); } catch (err) { errToast(err); }
    });
  },
};

// =============== SYSTEM GUIDE ===============
const CAPS = [
  ['Point of Sale', '#/staff/pos', 'Scan or tap items, apply discounts/trade pricing, tax, receipt. Completing a sale posts a "sale" ledger entry (−qty at WAC) and records revenue + COGS.', 'Revenue recognition, COGS, perpetual inventory'],
  ['Inventory Management', '#/staff/inventory', '4 locations (3 sellable + Quality Hold). Transfers, cycle counts and adjustments require reason codes. Backorders show an ETA from open POs / lead time.', 'Perpetual inventory, cycle counting, inventory position'],
  ['Barcode Support', '#/staff/items', 'UPC-A barcode on every item; print labels. Scan anywhere with a USB scanner, phone/webcam camera, or image upload. POS = scan to add; Inventory → Scan station = scan to receive/count/adjust.', 'Data accuracy at the source'],
  ['Sales Orders', '#/staff/orders', 'Customer, location, items, qty → Order Placed → Fulfilled → Closed / Cancelled. Shortfalls become backorders with an ETA.', 'Order-to-cash, available-to-promise'],
  ['Returns & Exchanges', '#/staff/returns', 'Return or exchange from the original order. Reason codes; QF- codes route units to Quality Hold. Revenue, tax and COGS are reversed.', 'Reverse logistics, contra-revenue'],
  ['Production Orders', '#/staff/production', 'Work orders for workroom builds and kits: start issues BOM components; complete records good / scrap / rework with reason codes and start/finish times; finished goods received at rolled-up cost. Report shows FPY, scrap rate, rework rate, cycle time, on-time %, throughput.', 'BOM consumption, cost roll-up, quality metrics'],
  ['Purchase Orders & Suppliers', '#/staff/purchasing', 'POs with expected date = order date + quoted lead time; receive (scan) into a location; Order Sent → Received → Closed; payables by terms. ROP with lead-time demand, periodic review, EOQ with editable costs. Scorecards from PO history.', 'Procure-to-pay, (s,Q) & (R,S) policies, supplier management'],
  ['MRP', '#/staff/mrp', '6 parents with BOMs. Gross requirements from confirmed sales orders → net vs on hand & open POs → lot sizing → offset by lead time. Weekly grid + action messages with order-by dates.', 'Dependent demand, BOM explosion, lead-time offsetting'],
  ['Financial Reporting', '#/staff/finance', 'P&L, inventory valuation (weighted average), turnover / days on hand / GMROI — all live.', 'Accrual P&L, WAC, turnover'],
  ['Reporting', '#/staff/reports', 'Sales by day/week/month, top sellers, low stock with suggested quantities and order-by dates, inventory by location, supplier performance, returns by reason.', 'Management decision support'],
  ['Customer-Facing ERP', '#/', 'Customers sign in, see availability by location, order for pickup or delivery on working days, pay by card or save cards, cancel, check status, plan pieces in their room, get notifications, and send inquiries — in seven languages.', 'Customer self-service on the same data'],
  ['Multi-user logins', '#/login', 'Manager, associate and customer roles. Every change is pushed live to every signed-in screen.', 'Single source of truth'],
];
const LIVE = !!(window.VH_CONFIG && window.VH_CONFIG.mode === 'cloud');
const Guide = {
  title: 'System Guide',
  render() {
    return html`<div class="${isStaff() ? '' : 'section'}">${pageHead('Documentation', 'System Guide', 'How Vitality Home’s ERP is built, how the modules connect, and where each required capability lives.')}
      <div class="grid g2" style="margin-bottom:22px"><div class="card"><div class="caps">Built with</div><h3>AI tools, database & libraries</h3><table class="t compact"><tbody>
        <tr><td><b>AI coding tool</b></td><td>Claude Code (Anthropic, Claude Opus) — generated the application code and data simulation; the team reviewed and tested every module against the rubric.</td></tr>
        ${LIVE ? html`<tr><td><b>Database</b></td><td>Supabase Postgres (cloud, project <span class="mono">teopubaiprjikbwqpyus</span>, us-west-1) — 20+ relational tables (items, BOMs, inventory by location, an append-only inventory ledger, POs, sales orders, production orders, returns…). Row-level security is on and the public Data API is locked out; every read and write goes through the ERP API. Every number on screen is computed from stored rows.</td></tr>
        <tr><td><b>Server / hosting</b></td><td>Supabase Edge Function (Deno) running the same Express REST API as the local build; the front end is hosted on GitHub Pages. Photo uploads go to Supabase Storage.</td></tr>
        <tr><td><b>Live multi-user</b></td><td>Supabase Realtime broadcasts each change to every signed-in screen instantly.</td></tr>` : html`<tr><td><b>Database</b></td><td>SQLite stored locally in <span class="mono">data/vitality.db</span> (via sql.js / WebAssembly — no install needed). The same schema also runs on Supabase Postgres for the live site. Every number is computed from stored rows.</td></tr>
        <tr><td><b>Server</b></td><td>Node.js + Express REST API; HTTPS on :3443 so phone cameras can scan.</td></tr>
        <tr><td><b>Live multi-user</b></td><td>Server-Sent Events push each change to all signed-in users instantly.</td></tr>`}
        <tr><td><b>Barcodes</b></td><td>html5-qrcode / ZXing + the browser BarcodeDetector for camera & image scans; keyboard-wedge capture for USB/Bluetooth scanners; JsBarcode renders UPC-A labels.</td></tr>
        <tr><td><b>Charts & type</b></td><td>Chart.js · Cormorant Garamond & Jost fonts (bundled for offline use).</td></tr>
        <tr><td><b>Starting data</b></td><td>Generated by simulating ~6 months of operations day by day through the same business logic (seasonality, Sunday closures, supplier reliability, scrap, returns, cycle counts).</td></tr></tbody></table></div>
        <div class="card"><div class="caps">One ledger, many views</div><h3>How the modules connect</h3>
          <div class="formula" style="line-height:2.1"><div><b>Sales / POS</b> → inventory ledger (sale, −qty @ WAC) → <b>P&L</b> revenue & COGS → <b>turnover</b></div><div><b>Returns</b> → ledger (+qty @ original cost) → sales returns & COGS reversal</div><div><b>Purchasing</b> receipt → ledger (+qty @ PO cost, re-averages WAC) → <b>valuation</b>, <b>payables</b>, <b>supplier scorecard</b></div>
          <div><b>Production</b> start → components issued; complete → finished goods @ rolled-up cost; scrap → expense</div><div><b>Sales history</b> → demand d, σ → <b>ROP, EOQ, periodic review</b></div><div><b>Open sales orders</b> × <b>BOM</b> − on hand − open POs → <b>MRP</b> planned orders → POs / work orders</div></div></div></div>
      <div class="card"><div class="caps">Required capabilities</div><h3>Where each one lives</h3><div class="table-wrap"><table class="t"><thead><tr><th>Capability</th><th>What to show</th><th>ERP concept</th></tr></thead><tbody>
        ${CAPS.map(([n, h, w, c]) => html`<tr><td class="strong"><a href="${h}" style="color:var(--wine)">${n}</a></td><td class="small">${w}</td><td class="small muted">${c}</td></tr>`)}
        <tr><td class="strong"><a href="#/shop" style="color:var(--wine)">Wow · Customer experience</a></td><td class="small">Room floor-plan planner on every product, checkout with pickup or delivery on open business days, saved cards, live notifications, seven languages and an installable phone app. Also the manager dashboard’s live recommendations.</td><td class="small muted">Omnichannel order-to-cash; customer self-service</td></tr></tbody></table></div></div>
      <div class="card" style="margin-top:22px"><div class="caps">Accounts</div><h3>Sign-in</h3><p class="small">Managers sign in with their own accounts. There is no shared demo manager login.</p><p class="small">Managers add staff under: <b>Settings → Users</b></p>
        <table class="t compact"><thead><tr><th>Demo login</th><th>Email</th><th>Password</th></tr></thead><tbody><tr><td>Associate</td><td class="mono">associate@vitalityhome.com</td><td class="mono">vitality</td></tr><tr><td>Associate (warehouse)</td><td class="mono">warehouse@vitalityhome.com</td><td class="mono">vitality</td></tr><tr><td>Customer</td><td class="mono">emma.whitaker@example.com</td><td class="mono">welcome</td></tr></tbody></table></div></div>`;
  },
};

export function registerWorkspace() {
  route(/^#\/staff\/settings$/, Settings, { layout: 'staff', nav: '#/staff/settings', roles: ['manager'] });
  route(/^#\/guide$/, Guide, { layout: () => (isStaff() ? 'staff' : 'store'), nav: '#/guide' });
}
