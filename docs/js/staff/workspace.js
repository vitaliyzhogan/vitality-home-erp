import { state, GET, POST, PUT, html, raw, money, money0, qty, pct, date, dt, badge, toast, errToast, modal, open, link, icon, $, $$, on, formData, itemCell, route, go, render, setScanHandler, isManager, isStaff, confirmBox, reloadMeta } from '../core.js';
import { art } from '../art.js';
import { pageHead, allItems } from './common.js';

const STAFF = ['manager', 'associate'];
function loadClipper() {
  window.__VH_INAPP__ = true;
  window.__VH_ONCLIP__ = () => setTimeout(() => render(), 400);
  if (window.__VH_CLIPPER__) { window.__VH_CLIPPER__.toggle(true); return Promise.resolve(); }
  return new Promise(res => { const s = document.createElement('script'); s.src = 'clipper/clipper.js'; s.onload = res; document.body.appendChild(s); });
}
const svgData = key => 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(art(key))));
const DEMO = [
  ['Orla Fluted Ceramic Table Lamp', 'table-lamp', 168, '14"W × 14"D × 27"H', 'Matte ivory glaze', 'Linen shade'],
  ['Cascade Brass Six-Arm Sconce Pair', 'sconce', 212, '8"W × 10"D × 16"H', 'Aged brass', 'Frosted glass'],
  ['Harbor Woven Pendant Basket Light', 'basket', 140, '18" dia × 14"H', 'Natural seagrass', ''],
  ['Ludlow Oak Gallery Mirror', 'mirror', 265, '32"W × 70"H', 'Brushed brass', ''],
  ['Marin Linen Lounge Chair', 'chair', 690, '31"W × 34"D × 30"H', 'White oak legs', 'Belgian linen'],
  ['Tessa Travertine Side Table', 'side-table', 310, '18" dia × 22"H', 'Honed travertine', ''],
];

// =============== WEB CLIPPER ===============
const Clipper = {
  title: 'Web Clipper',
  async render() {
    setScanHandler(null);
    await loadClipper();
    const [items, settings] = await Promise.all([allItems(true), isManager() ? GET('/api/settings') : Promise.resolve([])]);
    const key = (settings.find(s => s.key === 'clipper_api_key') || {}).value || '(ask a manager)';
    const clipped = items.filter(i => i.created_via === 'clipper').reverse();
    const apiBase = (window.VH_CONFIG && window.VH_CONFIG.apiBase) || location.origin;
    const scriptUrl = new URL('clipper/clipper.js', location.href).href;
    const bm = `javascript:(function(){var s=document.createElement('script');s.src='${scriptUrl}?key=${key}&api=${encodeURIComponent(apiBase)}&t='+Date.now();document.body.appendChild(s);})();`;
    return html`${pageHead('Wow feature', 'Web Clipper', 'Adding a product used to mean copying the SKU, dimensions, vendor, cost and markup from a vendor page or invoice by hand. Now: hover the product image on any vendor website, click Clip, check the details, and Save — the item gets a Vitality SKU and printable barcode, and can go straight onto a purchase order.')}
      <div class="grid g3" style="margin-bottom:26px">
        <div class="card"><div class="caps">Recommended · works on any site</div><h3>1 · Chrome extension</h3><ol class="steps small" style="margin-top:14px">
          <li><a class="btn ghost sm" href="clipper-extension.zip" download>${icon('download')} Download extension</a> and unzip it.</li>
          <li>Open <span class="kbd">chrome://extensions</span>, switch on <b>Developer mode</b>, click <b>Load unpacked</b> and choose the <span class="mono">clipper-extension</span> folder.</li>
          <li>Click the Vitality icon in the toolbar → address <span class="mono">${(window.VH_CONFIG && window.VH_CONFIG.apiBase) || location.origin}</span> → paste the key below → <b>Save & test</b>.</li>
          <li>Hover any product image on a vendor site → <b>Clip to Vitality</b>. Or right-click an image → <i>Clip image to Vitality Home</i>.</li></ol></div>
        <div class="card"><div class="caps">No install</div><h3>2 · Bookmarklet</h3><p class="small">Drag this button to your bookmarks bar, open a vendor’s product page, then click the bookmark to turn on hover-clipping.</p>
          <p><a class="btn brass" href="${bm}" onclick="event.preventDefault();alert('Drag this button to your bookmarks bar.')">${icon('clip')} Clip to Vitality</a></p>
          <p class="tiny muted">Some retailers block injected scripts with a Content-Security-Policy — the extension avoids that. Use from the same computer the server runs on (localhost).</p></div>
        <div class="card"><div class="caps">Inside the ERP</div><h3>3 · Clip from a link</h3><p class="small">Paste a product URL — the server reads its title, images, price and dimensions — or upload a photo from an invoice.</p>
          <form data-url class="inline"><input name="url" placeholder="https://vendor.com/products/…" required style="flex:1;min-width:180px"><button class="btn sm">Read page</button></form>
          <button class="btn ghost sm" style="margin-top:10px" data-blank>${icon('upload')} Blank clip (upload image)</button><div data-found style="margin-top:12px"></div></div></div>
      ${isManager() ? html`<div class="note" style="margin-bottom:26px">Clipper key for the extension / bookmarklet: <span class="mono" style="user-select:all">${key}</span> <button class="btn ghost sm" data-copy="${key}">Copy</button> &nbsp;·&nbsp; Change it in Settings if it is ever shared.</div>` : ''}
      <div class="card" style="margin-bottom:26px"><div class="card-head"><div><div class="caps">Practice here — hover an image</div><h3>Atelier Lumière · Fall Trade Catalog</h3></div><span class="muted small">A sample vendor page (one of our suppliers) so the clipper can be demonstrated without internet access.</span></div>
        <div class="vendor-demo">${DEMO.map(([n, a, p, d, f, fab]) => html`<article class="vp" data-dimensions="${d}"><div class="ph"><img src="${svgData(a)}" alt="${n}"></div><div style="padding:12px 14px"><h4 style="font-family:Arial,sans-serif;font-size:14px;font-weight:600;margin:0 0 4px">${n}</h4><div style="font-family:Arial,sans-serif;font-size:13px;color:#555">Trade price $${p}.00 · ${d}</div><div style="font-family:Arial,sans-serif;font-size:12px;color:#888">Finish: ${f}${fab ? ` · Fabric: ${fab}` : ''}</div></div></article>`)}</div></div>
      <div class="card flat"><div class="card-head"><h3>Recently clipped</h3><span class="muted small">${clipped.length} items</span></div>${clipped.length ? html`<table class="t"><thead><tr><th>Item</th><th>Vendor</th><th>Barcode</th><th class="num">Cost</th><th class="num">Price</th><th class="num">On hand</th><th>Source</th></tr></thead><tbody>
        ${clipped.map(i => html`<tr class="click" data-open="item:${i.id}"><td>${itemCell(i)}</td><td>${i.supplier_name || '—'}</td><td class="mono small">${i.barcode}</td><td class="num">${money(i.avg_cost)}</td><td class="num">${money(i.price)}</td><td class="num">${qty(i.on_hand)}</td><td class="small">${i.source_url ? html`<a href="${i.source_url}" target="_blank" style="color:var(--wine)">${new URL(i.source_url, location.href).hostname}</a>` : ''}</td></tr>`)}</tbody></table>` : html`<p class="muted">Nothing clipped yet — hover an image above and click <b>Clip to Vitality</b>.</p>`}</div>`;
  },
  after(view) {
    const f = $('[data-url]', view);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const box = $('[data-found]', view); box.innerHTML = '<span class="muted small">Reading page…</span>';
      try {
        const r = await GET(`/api/clipper/fetch?url=${encodeURIComponent(f.url.value.trim())}`);
        box.innerHTML = String(html`<div class="small"><b>${r.title}</b>${r.price ? html` · $${r.price}` : ''}</div><div class="img-pick">${r.images.map((u, i) => html`<img src="${u}" data-pick="${i}" class="${i === 0 ? 'sel' : ''}" referrerpolicy="no-referrer">`)}</div><button class="btn sm" data-openclip>Open clipper with this item</button>`);
        let chosen = r.images[0];
        on(box, '[data-pick]', 'click', (ev, t) => { chosen = r.images[Number(t.dataset.pick)]; $$('[data-pick]', box).forEach(x => x.classList.toggle('sel', x === t)); });
        $('[data-openclip]', box).addEventListener('click', () => window.__VH_CLIPPER__.open({ image: chosen, title: r.title, cost: r.price, vendor: r.brand, host: r.host, url: r.url, description: r.description, dimensions: r.dimensions }));
      } catch (err) { box.innerHTML = String(html`<p class="note red small">${err.message}</p>`); }
    });
    $('[data-blank]', view).addEventListener('click', () => window.__VH_CLIPPER__.open({ title: '', url: '', vendor: '', description: '' }));
    on(view, '[data-copy]', 'click', (e, t) => { navigator.clipboard && navigator.clipboard.writeText(t.dataset.copy); toast('Key copied', 'ok'); });
  },
};
// make the clipper's "vendor" for the demo catalog Atelier Lumière
document.addEventListener('click', e => {
  const btn = e.composedPath && e.composedPath().find(n => n && n.dataset && n.dataset.clip !== undefined);
  if (btn && location.hash.startsWith('#/staff/clipper')) setTimeout(() => {
    const root = document.getElementById('vh-clipper-root'); if (!root) return;
    const sel = root.shadowRoot.querySelector('[data-f="supplier_id"]'); const opt = [...sel.options].find(o => /Lumi/.test(o.text));
    if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change')); }
    const src = root.shadowRoot.querySelector('[data-f="source_url"]'); if (src) src.value = 'https://atelierlumiere.com/trade/fall-catalog';
  }, 400);
}, true);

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
      const m = modal({ title: 'Add staff user', body: html`<form data-u><label class="field"><span>Name</span><input name="name" required></label><label class="field"><span>Email</span><input name="email" type="email" required></label><div class="form-grid"><label class="field"><span>Role</span><select name="role"><option value="associate">Associate</option><option value="manager">Manager</option></select></label><label class="field"><span>Password</span><input name="password" required value="vitality"></label></div></form>`, foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-go>Add</button>` });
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
        <tr><td><b>Web Clipper</b></td><td>Chrome extension (Manifest V3) + bookmarklet + in-app reader sharing one clipper script.</td></tr>
        <tr><td><b>Starting data</b></td><td>Generated by simulating ~6 months of operations day by day through the same business logic (seasonality, Sunday closures, supplier reliability, scrap, returns, cycle counts).</td></tr></tbody></table></div>
        <div class="card"><div class="caps">One ledger, many views</div><h3>How the modules connect</h3>
          <div class="formula" style="line-height:2.1"><div><b>Sales / POS</b> → inventory ledger (sale, −qty @ WAC) → <b>P&L</b> revenue & COGS → <b>turnover</b></div><div><b>Returns</b> → ledger (+qty @ original cost) → sales returns & COGS reversal</div><div><b>Purchasing</b> receipt → ledger (+qty @ PO cost, re-averages WAC) → <b>valuation</b>, <b>payables</b>, <b>supplier scorecard</b></div>
          <div><b>Production</b> start → components issued; complete → finished goods @ rolled-up cost; scrap → expense</div><div><b>Sales history</b> → demand d, σ → <b>ROP, EOQ, periodic review</b></div><div><b>Open sales orders</b> × <b>BOM</b> − on hand − open POs → <b>MRP</b> planned orders → POs / work orders</div></div></div></div>
      <div class="card"><div class="caps">Required capabilities</div><h3>Where each one lives</h3><div class="table-wrap"><table class="t"><thead><tr><th>Capability</th><th>What to show</th><th>ERP concept</th></tr></thead><tbody>
        ${CAPS.map(([n, h, w, c]) => html`<tr><td class="strong"><a href="${h}" style="color:var(--wine)">${n}</a></td><td class="small">${w}</td><td class="small muted">${c}</td></tr>`)}
        <tr><td class="strong"><a href="#/staff/clipper" style="color:var(--wine)">Wow · Web Clipper</a></td><td class="small">Hover an image on any vendor site → Clip → item created with SKU + barcode + optional PO. Also the manager dashboard’s live recommendations.</td><td class="small muted">Data capture at the source; procure-to-pay acceleration</td></tr></tbody></table></div></div>
      <div class="card" style="margin-top:22px"><div class="caps">Demo accounts</div><h3>Sign-in</h3><p class="small">Manager <span class="mono">manager@vitalityhome.com</span> · Associate <span class="mono">associate@vitalityhome.com</span> · Warehouse <span class="mono">warehouse@vitalityhome.com</span> — password <span class="mono">vitality</span>. Customer <span class="mono">emma.whitaker@example.com</span> — password <span class="mono">welcome</span>.</p></div></div>`;
  },
};

export function registerWorkspace() {
  route(/^#\/staff\/clipper$/, Clipper, { layout: 'staff', nav: '#/staff/clipper', roles: STAFF });
  route(/^#\/staff\/settings$/, Settings, { layout: 'staff', nav: '#/staff/settings', roles: ['manager'] });
  route(/^#\/guide$/, Guide, { layout: () => (isStaff() ? 'staff' : 'store'), nav: '#/guide' });
}
