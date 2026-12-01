import { brandHTML, itemImage } from './art.js';
import { bellHTML, openNotifications, refreshNotifications, scheduleNotifications } from './notify.js';
import { langPickerHTML, wireLangPicker, localeTag, translateNow, t } from './i18n.js';

// ---------- state ----------
export const state = { user: null, meta: null, online: 0, cart: loadCart() };
function loadCart() { try { return JSON.parse(localStorage.getItem('vh_cart') || '[]'); } catch (_) { return []; } }
export function saveCart() { try { localStorage.setItem('vh_cart', JSON.stringify(state.cart)); } catch (_) {} updateCartCount(); }
function updateCartCount() { const n = state.cart.reduce((s, l) => s + l.qty, 0); document.querySelectorAll('[data-cart-count]').forEach(el => { el.textContent = n; el.classList.toggle('hidden', !n); }); }

// ---------- API ----------
export const CONFIG = window.VH_CONFIG || { apiBase: '', mode: 'local' };
const TOKEN_KEY = 'vh_token';
export function getToken() { try { return localStorage.getItem(TOKEN_KEY); } catch (_) { return null; } }
export function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch (_) {} }
export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const tok = getToken(); if (tok) headers['X-Auth-Token'] = tok;
  const res = await fetch((CONFIG.apiBase || '') + path, { method, credentials: CONFIG.apiBase ? 'omit' : 'same-origin', headers, body: body ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch (_) {}
  if (!res.ok) { const e = new Error((data && data.error) || `Request failed (${res.status})`); e.status = res.status; throw e; }
  if (data && data.token && /\/api\/(auth\/(login|register)|admin\/reset)/.test(path)) setToken(data.token);
  return data;
}
export const GET = p => api(p);
export const POST = (p, b) => api(p, { method: 'POST', body: b || {} });
export const PUT = (p, b) => api(p, { method: 'PUT', body: b || {} });

// ---------- safe templating ----------
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s == null ? '' : String(s));
export function esc(v) { return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function val(v) { if (v === null || v === undefined || v === false) return ''; if (v instanceof Raw) return v.s; if (Array.isArray(v)) return v.map(val).join(''); return esc(v); }
export function html(strings, ...vals) { let out = ''; strings.forEach((s, i) => { out += s; if (i < vals.length) out += val(vals[i]); }); return new Raw(out); }

// ---------- formatting ----------
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = n => (n === null || n === undefined || isNaN(n) ? '—' : usd.format(n));
export const money0 = n => (n === null || n === undefined || isNaN(n) ? '—' : usd0.format(n));
export const num = (n, d = 0) => (n === null || n === undefined || isNaN(n) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const qty = n => (n === null || n === undefined ? '—' : Number.isInteger(Number(n)) ? Number(n).toLocaleString('en-US') : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
export const pct = (x, d = 1) => (x === null || x === undefined || isNaN(x) ? '—' : `${(x * 100).toFixed(d)}%`);
function pd(s) { if (!s) return null; const [a, b] = String(s).replace('T', ' ').split(' '); const [y, m, d] = a.split('-').map(Number); const [hh = 0, mm = 0] = (b || '').split(':').map(Number); return new Date(y, m - 1, d, hh, mm); }
export const date = s => { const d = pd(s); return d ? d.toLocaleDateString(localeTag(), { month: 'short', day: 'numeric', year: 'numeric' }) : '—'; };
export const dateShort = s => { const d = pd(s); return d ? d.toLocaleDateString(localeTag(), { month: 'short', day: 'numeric' }) : '—'; };
export const dt = s => { const d = pd(s); return d ? d.toLocaleString(localeTag(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'; };
export const time = s => { const d = pd(s); return d ? d.toLocaleTimeString(localeTag(), { hour: 'numeric', minute: '2-digit' }) : ''; };
export function ago(s) {
  const d = pd(s); if (!d) return ''; const m = Math.round((Date.now() - d) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`; const h = Math.round(m / 60); if (h < 24) return `${h}h ago`; return dateShort(s);
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const STATUS = {
  'Order Placed': 'b-blue', Fulfilled: 'b-amber', Closed: 'b-green', Cancelled: 'b-red', Draft: '', 'Order Sent': 'b-blue', 'Partially Received': 'b-amber', Received: 'b-brass',
  Planned: 'b-blue', 'In Progress': 'b-amber', Completed: 'b-green', Open: 'b-wine', Answered: 'b-green', Keep: 'b-green', Watch: 'b-amber', Replace: 'b-red',
  Return: 'b-wine', Exchange: 'b-brass', Restock: 'b-green', 'Quality Hold': 'b-red', POS: 'b-brass', 'Sales Order': 'b-blue', 'Online Pickup': 'b-wine', 'Online Delivery': 'b-green',
};
export const badge = (s, cls) => html`<span class="badge ${cls || STATUS[s] || ''}">${s}</span>`;
export const thumb = it => html`<span class="thumb">${raw(itemImage(it))}</span>`;
export const itemCell = (it, sub) => html`<div class="cell-item">${thumb(it)}<div><b>${it.name}</b><small>${sub !== undefined ? sub : it.sku}</small></div></div>`;

// ---------- DOM helpers ----------
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Delegated listeners are remembered per element so that re-wiring the same element (a page re-render,
// a live refresh, a drawer reload) replaces the old handler instead of stacking another copy of it.
const delegated = new WeakMap();
export function on(root, sel, ev, fn) {
  let reg = delegated.get(root);
  if (!reg) delegated.set(root, reg = new Map());
  const key = ev + '\u0000' + sel;
  if (reg.has(key)) root.removeEventListener(ev, reg.get(key));
  const h = e => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(e, t); };
  reg.set(key, h); root.addEventListener(ev, h);
}
export function offAll(root) {
  const reg = delegated.get(root); if (!reg) return;
  for (const [key, h] of reg) root.removeEventListener(key.split('\u0000')[0], h);
  delegated.delete(root);
}
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}
export const icon = name => raw(ICONS[name] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>` : '');
const ICONS = {
  dash: '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',
  pos: '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 20h8M12 16v4"/>',
  orders: '<path d="M6 2h12l2 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z"/><path d="M4 6h16M9 11h6M9 15h6"/>',
  returns: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-4-5.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 7 9 6 9-6"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  tag: '<path d="M20 12 12 20 3 11V3h8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  truck: '<rect x="1" y="6" width="14" height="11"/><path d="M15 9h4l3 4v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  star: '<path d="m12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.2L12 17l-5.5 3 1-6.2L3 9.5l6.3-.9z"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0 5 5L22 14l-8 8-2.3-2.3a4 4 0 0 0-5-5L2 10l8-8z"/>',
  grid: '<rect x="3" y="3" width="18" height="18"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  dollar: '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  clip: '<path d="M6 3v12a4 4 0 0 0 8 0V6a2.5 2.5 0 0 0-5 0v9"/><path d="M18 8v7"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  store: '<path d="M3 9 5 3h14l2 6M3 9v12h18V9M3 9h18M9 21v-6h6v6"/>',
  scan: '<path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M17 8v8"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>', menu: '<path d="M3 6h18M3 12h18M3 18h18"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  arrow: '<path d="M5 12h14M13 5l7 7-7 7"/>', check: '<path d="M20 6 9 17l-5-5"/>', layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>', upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="1"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>', image: '<rect x="3" y="3" width="18" height="18" rx="1"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
};

// ---------- toasts, modals, drawers ----------
let toastBox;
export function toast(msg, type = '') {
  if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toasts'; document.body.appendChild(toastBox); }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = String(msg instanceof Raw ? msg.s : esc(msg));
  toastBox.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; setTimeout(() => t.remove(), 400); }, type === 'error' ? 6500 : 4200);
}
export const errToast = e => toast(e.message || String(e), 'error');
let openLayers = 0;
export function modal({ title, body, foot, size = '', onClose, eyebrow } = {}) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal ${size}" role="dialog"><div class="modal-head"><div>${eyebrow ? `<div class="caps" style="color:var(--brass);margin-bottom:4px">${esc(eyebrow)}</div>` : ''}<h3>${esc(title || '')}</h3></div><button class="icon-btn x" data-close>${ICON_X}</button></div>
    <div class="modal-body">${val(body)}</div>${foot ? `<div class="modal-foot">${val(foot)}</div>` : ''}</div>`;
  document.body.appendChild(ov); openLayers++;
  const esck = e => { if (e.key === 'Escape' && ov === [...document.querySelectorAll('.overlay')].pop()) close(); };
  const close = () => { if (!ov.isConnected) return; ov.remove(); document.removeEventListener('keydown', esck); openLayers--; onClose && onClose(); flushRefresh(); };
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  ov.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
  document.addEventListener('keydown', esck);
  return { el: ov.querySelector('.modal'), body: ov.querySelector('.modal-body'), close, set(h) { ov.querySelector('.modal-body').innerHTML = val(h); } };
}
const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M18 6 6 18M6 6l12 12"/></svg>';
export function drawer({ title, eyebrow, body, foot, wide, onClose } = {}) {
  const ov = document.createElement('div'); ov.className = 'drawer-overlay';
  const d = document.createElement('aside'); d.className = `drawer ${wide ? 'wide' : ''}`;
  d.innerHTML = `<div class="modal-head"><div>${eyebrow ? `<div class="caps" style="color:var(--brass);margin-bottom:4px">${val(eyebrow)}</div>` : ''}<h3>${val(title || '')}</h3></div><button class="icon-btn x" data-close>${ICON_X}</button></div>
    <div class="drawer-body">${val(body || '<div class="empty">Loading…</div>')}</div>${foot ? `<div class="modal-foot">${val(foot)}</div>` : '<div class="modal-foot hidden"></div>'}`;
  document.body.append(ov, d); openLayers++;
  const close = () => { if (!d.isConnected) return; d.remove(); ov.remove(); openLayers--; onClose && onClose(); flushRefresh(); };
  ov.addEventListener('click', close);
  d.querySelector('[data-close]').addEventListener('click', close);
  const esck = e => { if (e.key === 'Escape' && !document.querySelector('.overlay')) { close(); document.removeEventListener('keydown', esck); } };
  document.addEventListener('keydown', esck);
  return {
    el: d, close,
    set({ title: t, body: b, foot: f, eyebrow: e } = {}) {
      if (t !== undefined) d.querySelector('.modal-head h3').innerHTML = val(t);
      if (e !== undefined) { const c = d.querySelector('.modal-head .caps'); if (c) c.innerHTML = val(e); }
      if (b !== undefined) d.querySelector('.drawer-body').innerHTML = val(b);
      if (f !== undefined) { const ft = d.querySelector('.modal-foot'); ft.innerHTML = val(f); ft.classList.toggle('hidden', !f); }
    },
  };
}
export function confirmBox(title, message, okLabel = 'Confirm', danger) {
  return new Promise(res => {
    const m = modal({ title, body: html`<p>${message}</p>`, foot: html`<button class="btn ghost" data-close>Back</button><button class="btn ${danger ? 'danger' : ''}" data-ok>${okLabel}</button>`, onClose: () => res(false) });
    m.el.querySelector('[data-ok]').addEventListener('click', () => { res(true); m.close(); });
  });
}
export function printModal(title, content) {
  const m = modal({ title, body: content, size: 'wide', foot: html`<button class="btn ghost" data-close>Close</button><button class="btn" data-print>${icon('print')} Print</button>` });
  m.el.querySelector('[data-print]').addEventListener('click', () => { document.body.classList.add('printing-modal'); window.print(); setTimeout(() => document.body.classList.remove('printing-modal'), 500); });
  return m;
}

// cross-module "open" registry: modules register drawers (item, order, po, wo, return, supplier)
export const open = {};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-open]');
  if (!t) return;
  const [kind, id] = t.dataset.open.split(':');
  if (open[kind]) { e.preventDefault(); e.stopPropagation(); open[kind](Number(id) || id); }
});
export const link = (kind, id, text) => html`<a href="#" data-open="${kind}:${id}" class="strong" style="color:var(--wine)">${text}</a>`;

// ---------- charts ----------
const charts = new Set();
export function chart(canvas, cfg) {
  if (!window.Chart || !canvas) return null;
  Chart.defaults.font.family = "'Jost', sans-serif"; Chart.defaults.color = '#8a7a70'; Chart.defaults.font.size = 11.5;
  // chart text is drawn on a canvas, so translate dataset names and category labels here
  if (cfg.data) {
    (cfg.data.datasets || []).forEach(d => { if (typeof d.label === 'string') d.label = t(d.label); });
    if (Array.isArray(cfg.data.labels)) cfg.data.labels = cfg.data.labels.map(l => (typeof l === 'string' ? t(l) : l));
  }
  const c = new Chart(canvas, { ...cfg, options: { responsive: true, maintainAspectRatio: false, animation: { duration: 500 }, plugins: { legend: { labels: { boxWidth: 12, usePointStyle: true } }, tooltip: { backgroundColor: '#2c1513', titleFont: { family: 'Jost' }, padding: 10 } }, scales: cfg.type === 'doughnut' ? undefined : { x: { grid: { display: false } }, y: { grid: { color: '#ece3d6' }, border: { display: false } } }, ...(cfg.options || {}) } });
  charts.add(c); return c;
}
function destroyCharts() { for (const c of charts) c.destroy(); charts.clear(); }
export const PALETTE = ['#7a2e26', '#a8834f', '#5f7356', '#4f5d6b', '#c4a272', '#b8694c', '#8e9878', '#3b1d1a'];

// ---------- CSV ----------
export function csv(filename, rows, cols) {
  const q = v => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = [cols.map(c => q(c.label)).join(','), ...rows.map(r => cols.map(c => q(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','))].join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = filename; a.click();
}

// ---------- router & layouts ----------
const routes = [];
let current = null;
export function route(pattern, view, opts = {}) { routes.push({ pattern, view, ...opts }); }
export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
export const isStaff = () => state.user && ['manager', 'associate'].includes(state.user.role);
export const isManager = () => state.user && state.user.role === 'manager';

const NAV = [
  ['Selling', [['dash', 'Dashboard', '#/staff', 'manager'], ['pos', 'Point of Sale', '#/staff/pos'], ['orders', 'Sales Orders', '#/staff/orders'], ['returns', 'Returns & Exchanges', '#/staff/returns'], ['users', 'Customers', '#/staff/customers'], ['mail', 'Inquiries', '#/staff/inquiries']]],
  ['Operations', [['box', 'Inventory', '#/staff/inventory'], ['tag', 'Items & Barcodes', '#/staff/items'], ['truck', 'Purchasing', '#/staff/purchasing'], ['star', 'Suppliers & Scorecards', '#/staff/suppliers'], ['tool', 'Production', '#/staff/production']]],
  ['Planning', [['grid', 'MRP', '#/staff/mrp'], ['sliders', 'Inventory Policy', '#/staff/policy']]],
  ['Insight', [['dollar', 'Finance', '#/staff/finance', 'manager'], ['chart', 'Reports', '#/staff/reports']]],
  ['Workspace', [['clip', 'Web Clipper', '#/staff/clipper'], ['cog', 'Settings', '#/staff/settings', 'manager'], ['book', 'System Guide', '#/guide'], ['store', 'View Storefront', '#/']]],
];
function staffLayout(active) {
  const u = state.user;
  return html`<header class="topbar"><button class="hamburger" data-nav>${icon('menu')}</button>
    <a class="brand" href="#/staff/${isManager() ? '' : 'pos'}">${raw(brandHTML('Enterprise Suite'))}</a>
    <form class="top-search" data-topsearch><input name="q" placeholder="Search or scan SKU / barcode…" autocomplete="off" data-scan-target><button type="button" class="scan-btn" title="Scan with camera, webcam or image" data-scan>${icon('scan')}</button></form>
    <div class="topnav"><span class="live-pill" title="Live: changes from any user appear instantly"><span class="live-dot" data-live></span><span class="txt"><span data-online>${state.online || 1}</span> online</span></span>
      ${langPickerHTML()}${bellHTML()}
      <button class="user-chip" data-usermenu><span class="avatar">${(u.name || '?')[0]}</span><span class="who"><b>${u.name}</b><span>${u.role}</span></span></button></div></header>
  <div class="shell"><nav class="sidebar">${NAV.map(([g, items]) => html`<div class="grp">${g}</div>${items.filter(i => !i[3] || state.user.role === i[3]).map(([ic, label, href]) => html`<a href="${href}" class="${active === href ? 'active' : ''}">${icon(ic)}${label}</a>`)}`)}
    <div class="grp" style="margin-top:20px">Signed in</div><a href="#" data-logout>${icon('arrow')}Sign out</a></nav><div class="scrim" data-nav></div>
  <main class="main" id="view"></main></div>`;
}
function storeLayout(active) {
  const u = state.user; const n = state.cart.reduce((s, l) => s + l.qty, 0);
  const a = h => (active === h ? 'active' : '');
  return html`<div class="store"><header class="topbar"><a class="brand" href="#/">${raw(brandHTML())}</a>
    <nav class="topnav"><a href="#/" class="${a('#/')}">Home</a><a href="#/shop" class="${a('#/shop')}">Shop</a><a href="#/showrooms" class="${a('#/showrooms')}">Showrooms</a>
      ${u ? html`<a href="#/account" class="${a('#/account')}">${u.role === 'customer' ? 'My Account' : 'Account'}</a>` : html`<a href="#/login" class="${a('#/login')}">Sign In</a>`}
      ${isStaff() ? html`<a href="#/staff${isManager() ? '' : '/pos'}">Staff Portal</a>` : ''}
      <a href="#/cart" class="${a('#/cart')} nav-cart">Cart<span class="cart-count ${n ? '' : 'hidden'}" data-cart-count>${n}</span></a>
      ${u ? html`<button class="linkish signout" data-logout title="Signed in as ${u.name}">${icon('logout')}<span>Sign out</span></button>` : ''}</nav>
    <div class="top-tools">${langPickerHTML()}${u ? bellHTML() : ''}<a href="#/cart" class="tool-cart" aria-label="Cart">${icon('store')}<span class="cart-count ${n ? '' : 'hidden'}" data-cart-count>${n}</span></a><button class="hamburger" data-nav aria-label="Menu">${icon('menu')}</button></div></header>
    <main id="view"></main>
    <footer class="footer"><span class="fword">Vitality Home</span><nav><a href="#/">Home</a><a href="#/shop">Shop</a><a href="#/showrooms">Showrooms</a><a href="#/guide">System Guide</a>${isStaff() ? '' : html`<a href="#/login">Staff</a>`}</nav>
      <span class="copy">© ${new Date().getFullYear()} Vitality Home</span></footer></div>`;
}
export async function render() {
  const hash = location.hash || '#/';
  const [path, qs] = hash.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  let match = null, args = [];
  for (const r of routes) { const m = r.pattern.exec(path); if (m) { match = r; args = m.slice(1); break; } }
  if (!match) { go('#/'); return; }
  if (match.roles && (!state.user || !match.roles.includes(state.user.role))) {
    if (!state.user) { sessionStorage.setItem('vh_after_login', hash); go('#/login'); return; }
    if (isStaff()) { go('#/staff/pos'); return; }
    go('#/'); return;
  }
  destroyCharts();
  document.body.classList.remove('nav-open');
  document.querySelectorAll('.drawer, .drawer-overlay, .overlay').forEach(e => e.remove());
  openLayers = 0; activeScanCb = null;
  const app = document.getElementById('app');
  const layout = typeof match.layout === 'function' ? match.layout() : match.layout;
  const layoutKey = `${layout}|${match.nav || path}|${state.user ? state.user.id : ''}`;
  if (app.dataset.layout !== layoutKey) {
    app.innerHTML = String(layout === 'staff' ? staffLayout(match.nav || path) : layout === 'bare' ? html`<main id="view"></main>` : storeLayout(match.nav || path));
    app.dataset.layout = layoutKey;
    wireLayout(app);
  }
  const view = document.getElementById('view');
  offAll(view);
  current = { r: match, args, params, path };
  const title = match.view.title;
  document.title = `${typeof title === 'function' ? title(...args) : title || 'Vitality Home'} · Vitality Home`;
  try {
    const out = await match.view.render(view, ...args, params);
    if (current.path !== path) return;
    if (out !== undefined) view.innerHTML = String(out);
    match.view.after && match.view.after(view, ...args, params);
    translateNow();
    const dl = /^(\w+):(\d+)$/.exec(params.open || '');
    if (dl && open[dl[1]]) setTimeout(() => open[dl[1]](Number(dl[2])), 30);
  } catch (e) {
    console.error(e);
    view.innerHTML = String(html`<div class="empty"><div class="serif">Something went wrong</div><p>${e.message}</p></div>`);
  }
  if (!match.keepScroll) window.scrollTo(0, 0);
}
export async function refresh() {
  if (!current || !current.r.view.render) return;
  const y = window.scrollY;
  const view = document.getElementById('view');
  try {
    if (current.r.view.refresh) { await current.r.view.refresh(view, ...current.args, current.params); return; }
    destroyCharts();
    const out = await current.r.view.render(view, ...current.args, current.params);
    if (out !== undefined) view.innerHTML = String(out);
    offAll(view);
    current.r.view.after && current.r.view.after(view, ...current.args, current.params);
    window.scrollTo(0, y);
  } catch (e) { console.warn('refresh failed', e); }
}
function wireLayout(app) {
  $$('[data-nav]', app).forEach(b => b.addEventListener('click', () => document.body.classList.toggle('nav-open')));
  $$('.topnav a', app).forEach(a => a.addEventListener('click', () => document.body.classList.remove('nav-open')));
  $$('[data-logout]', app).forEach(lo => lo.addEventListener('click', async e => { e.preventDefault(); document.body.classList.remove('nav-open'); await logout(); }));
  $$('[data-bell]', app).forEach(b => b.addEventListener('click', () => openNotifications()));
  wireLangPicker(app);
  refreshNotifications();
  const um = $('[data-usermenu]', app);
  if (um) um.addEventListener('click', () => {
    const m = modal({ title: state.user.name, eyebrow: state.user.role, body: html`<p class="muted">${state.user.email}</p><div class="inline"><a class="btn ghost" href="#/" data-close>View storefront</a><a class="btn ghost" href="#/guide" data-close>System guide</a><button class="btn" data-lo>Sign out</button></div>` });
    m.el.querySelector('[data-lo]').addEventListener('click', async () => { m.close(); await logout(); });
  });
  const ts = $('[data-topsearch]', app);
  if (ts) {
    ts.addEventListener('submit', async e => { e.preventDefault(); const q = ts.q.value.trim(); if (!q) return; ts.q.value = ''; await globalLookup(q, true); });
    $('[data-scan]', app).addEventListener('click', () => openScanner({ title: 'Scan any item', onCode: c => globalLookup(c, true) }));
  }
  setLive(liveOk);
}
async function globalLookup(code, fallbackSearch) {
  try { const it = await GET(`/api/items/lookup?code=${encodeURIComponent(code)}`); if (open.item) open.item(it.id); }
  catch (e) { if (fallbackSearch) go(`#/staff/items?q=${encodeURIComponent(code)}`); else errToast(e); }
}
export async function logout() { await POST('/api/auth/logout').catch(() => {}); setToken(null); state.user = null; go('#/'); render(); connectLive(); }

// ---------- live updates (Server-Sent Events) ----------
let es, liveOk = false, pendingRefresh = false, refreshTimer;
function setLive(ok) { liveOk = ok; const d = $('[data-live]'); if (d) d.classList.toggle('off', !ok); const o = $('[data-online]'); if (o) o.textContent = state.online || 1; }
function handleLive(m) {
  if (m.type === 'hello' || m.type === 'presence') { state.online = m.online; setLive(true); return; }
  if (m.type === 'reset') { toast(`Demo data was regenerated by ${m.by}. Reloading…`); setTimeout(() => location.reload(), 1600); return; }
  if (m.type === 'change') {
    const mine = state.user && m.by && m.by.startsWith(state.user.name);
    if (!mine && isStaff()) toast(html`<span><b>${m.by}</b> updated ${m.topic}${m.summary ? html` · ${m.summary}` : ''}</span>`, 'live');
    scheduleRefresh();
    scheduleNotifications();
  }
}
let rtChannel = null;
export function connectLive() {
  if (CONFIG.supabaseUrl && window.supabase) {
    // Cloud: Supabase Realtime — broadcast for changes, presence for "who's online"
    try {
      if (!connectLive.client) connectLive.client = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.publishableKey, { auth: { persistSession: false } });
      if (rtChannel) connectLive.client.removeChannel(rtChannel);
      const key = (state.user && state.user.email) || 'guest-' + Math.random().toString(36).slice(2);
      rtChannel = connectLive.client.channel('vh-live', { config: { presence: { key } } });
      rtChannel.on('broadcast', { event: 'change' }, ({ payload }) => handleLive(payload))
        .on('presence', { event: 'sync' }, () => { const st = rtChannel.presenceState(); state.online = Object.keys(st).filter(k => !k.startsWith('guest-')).length || 1; setLive(true); })
        .subscribe(status => { setLive(status === 'SUBSCRIBED'); if (status === 'SUBSCRIBED' && state.user) rtChannel.track({ name: state.user.name, role: state.user.role }); });
    } catch (e) { console.warn('Realtime unavailable', e); setLive(false); }
    return;
  }
  if (es) es.close();
  es = new EventSource('/api/events');
  es.onopen = () => setLive(true);
  es.onerror = () => setLive(false);
  es.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (_) { return; } handleLive(m); };
}
export function scheduleRefresh() { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => { pendingRefresh = true; flushRefresh(); }, 350); }
function flushRefresh() {
  if (!pendingRefresh) return;
  const a = document.activeElement;
  const typing = a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && a.closest('#view') && !a.hasAttribute('data-scan-target');
  if (openLayers > 0 || typing) { if (typing) a.addEventListener('blur', () => setTimeout(flushRefresh, 50), { once: true }); return; }
  pendingRefresh = false;
  refresh();
}

// ---------- barcode scanning ----------
// 1) USB / Bluetooth scanners act as keyboards: fast keystrokes ending in Enter are captured anywhere.
let buf = '', lastKey = 0, gaps = [];
document.addEventListener('keydown', e => {
  const t = e.target;
  const inField = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') && !t.hasAttribute('data-scan-target');
  if (inField || e.ctrlKey || e.metaKey || e.altKey) return;
  const now = performance.now();
  if (now - lastKey > 120) { buf = ''; gaps = []; }
  if (e.key === 'Enter') {
    const fast = gaps.length >= 5 && gaps.reduce((s, g) => s + g, 0) / gaps.length < 45;
    if (buf.length >= 6 && fast) { e.preventDefault(); const code = buf; buf = ''; if (t && t.hasAttribute && t.hasAttribute('data-scan-target')) t.value = ''; dispatchScan(code); }
    buf = ''; gaps = []; return;
  }
  if (e.key.length === 1) { if (buf) gaps.push(now - lastKey); buf += e.key; lastKey = now; }
}, true);
let scanHandler = null;
export function setScanHandler(fn) { scanHandler = fn; }
export function dispatchScan(code) {
  code = String(code).trim();
  if (!code) return;
  beep();
  if (activeScanCb) { activeScanCb(code); return; }
  if (scanHandler) scanHandler(code);
  else if (isStaff()) globalLookup(code, false);
  else GET(`/api/items/lookup?code=${encodeURIComponent(code)}`).then(it => go(`#/product/${it.id}`)).catch(errToast);
}
let audio;
function beep() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 1320; g.gain.value = .05; o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + .08); } catch (_) {} }

// 2) Camera (phone / webcam), 3) image upload, 4) typed — in one modal
let activeScanCb = null;
export function openScanner({ title = 'Scan barcode', onCode, continuous = false } = {}) {
  let qr = null, last = '', lastAt = 0;
  const secure = window.isSecureContext;
  const m = modal({
    title, eyebrow: 'Barcode scanner', size: 'wide',
    body: html`<div class="tabs" style="margin-bottom:16px"><button class="active" data-tab="cam">${icon('camera')} Camera</button><button data-tab="file">Image upload</button><button data-tab="usb">USB scanner / type</button></div>
      <div data-pane="cam"><div id="reader"></div><div class="inline" style="margin-top:12px"><select data-cams style="max-width:340px"></select><button class="btn ghost sm" data-stopcam>Stop camera</button></div>
        ${secure ? '' : html`<p class="note" style="margin-top:12px">Browsers only allow the camera on secure pages. On a phone, open the <b>https://…:3443</b> address shown when the server starts (accept the certificate warning once), or use <b>Image upload</b> below — it works everywhere.</p>`}</div>
      <div data-pane="file" class="hidden"><p class="muted">Take a photo of a barcode label (or choose an image) and it will be decoded in the browser.</p>
        <label class="btn brass" style="cursor:pointer">${icon('image')} Choose or take photo<input type="file" accept="image/*" capture="environment" data-file hidden></label><div id="reader-file" class="hidden"></div></div>
      <div data-pane="usb" class="hidden"><p class="muted">Plug in any USB or Bluetooth barcode scanner — scans are captured automatically anywhere in the app. You can also type a barcode or SKU here.</p>
        <form class="scan-box" data-typed><input name="code" placeholder="Scan or type barcode / SKU" autofocus data-scan-target><button class="btn">Enter</button></form></div>
      <div class="scan-log" data-log>${continuous ? 'Continuous mode — keep scanning; each code is added.' : 'Waiting for a barcode…'}</div>`,
    foot: html`<button class="btn ghost" data-close>Done</button>`,
    onClose: () => { activeScanCb = null; stopCam(); },
  });
  const log = m.el.querySelector('[data-log]');
  const handle = code => {
    const now = Date.now();
    if (code === last && now - lastAt < 1800) return;
    last = code; lastAt = now;
    log.innerHTML = `<div class="scan-flash">✓ ${esc(code)}</div>` + (continuous ? log.innerHTML : '');
    beep();
    try { onCode && onCode(code); } catch (e) { errToast(e); }
    if (!continuous) setTimeout(() => m.close(), 250);
  };
  activeScanCb = handle;
  async function stopCam() { if (qr) { try { await qr.stop(); } catch (_) {} try { qr.clear(); } catch (_) {} qr = null; } }
  const formats = () => window.Html5QrcodeSupportedFormats ? [Html5QrcodeSupportedFormats.UPC_A, Html5QrcodeSupportedFormats.EAN_13, Html5QrcodeSupportedFormats.CODE_128, Html5QrcodeSupportedFormats.CODE_39, Html5QrcodeSupportedFormats.EAN_8, Html5QrcodeSupportedFormats.UPC_E, Html5QrcodeSupportedFormats.QR_CODE] : undefined;
  async function startCam(deviceId) {
    await stopCam();
    if (!window.Html5Qrcode) { log.textContent = 'Scanner library failed to load.'; return; }
    qr = new Html5Qrcode('reader', { formatsToSupport: formats(), verbose: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
    try {
      await qr.start(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' }, { fps: 12, qrbox: (w, h) => ({ width: Math.min(w * 0.85, 420), height: Math.min(h * 0.45, 180) }) }, txt => handle(txt), () => {});
    } catch (e) { log.innerHTML = `Camera unavailable: ${esc(e.message || e)}. Try <b>Image upload</b> or a USB scanner.`; }
  }
  if (window.Html5Qrcode && secure) {
    Html5Qrcode.getCameras().then(cams => {
      const sel = m.el.querySelector('[data-cams]');
      sel.innerHTML = cams.map(c => `<option value="${esc(c.id)}">${esc(c.label || 'Camera')}</option>`).join('');
      const back = cams.find(c => /back|rear|environment/i.test(c.label));
      if (back) sel.value = back.id;
      sel.addEventListener('change', () => startCam(sel.value));
      startCam(back ? back.id : undefined);
    }).catch(e => { log.innerHTML = `Camera permission needed (${esc(e.message || e)}). You can also use Image upload or a USB scanner.`; });
  } else if (!secure) { showTab('file'); }
  m.el.querySelector('[data-stopcam]').addEventListener('click', stopCam);
  function showTab(t) {
    m.el.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    m.el.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== t));
    if (t !== 'cam') stopCam(); else if (!qr && secure) startCam(m.el.querySelector('[data-cams]').value || undefined);
    if (t === 'usb') setTimeout(() => m.el.querySelector('[data-typed] input').focus(), 50);
  }
  m.el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  m.el.querySelector('[data-typed]').addEventListener('submit', e => { e.preventDefault(); const v = e.target.code.value.trim(); e.target.code.value = ''; if (v) handle(v); });
  m.el.querySelector('[data-file]').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    log.textContent = 'Decoding image…';
    try {
      const fq = new Html5Qrcode('reader-file', { formatsToSupport: formats(), verbose: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
      const r = await fq.scanFileV2(f, false);
      try { fq.clear(); } catch (_) {}
      handle(r.decodedText);
    } catch (err) { log.textContent = 'No barcode found in that image — try a sharper, closer photo with the barcode horizontal.'; }
    e.target.value = '';
  });
  return m;
}

// ---------- bootstrap ----------
export async function boot() {
  try { state.user = (await GET('/api/auth/me')).user; } catch (_) { state.user = null; }
  try { state.meta = await GET('/api/meta'); } catch (_) {}
  connectLive();
  window.addEventListener('hashchange', render);
  await render();
}
export async function reloadMeta() { state.meta = await GET('/api/meta'); }
