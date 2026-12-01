// Notifications: a bell with an unread badge in the top bar, and a side panel listing what's new.
// Staff see the store-wide feed (online orders, cancellations, inquiries, low stock); customers see their own orders and answers.
import { state, GET, POST, html, raw, esc, icon, ago, go } from './core.js';

let data = { items: [], unread: 0 }, timer = null, panel = null;
const KIND_ICON = { order: 'orders', cancel: 'x', inquiry: 'mail', low_stock: 'box', info: 'bell' };

export const bellHTML = () => html`<button class="bell" data-bell title="Notifications" aria-label="Notifications">${icon('bell')}<span class="bell-count hidden" data-bell-count>0</span></button>`;

function paintBadge() {
  document.querySelectorAll('[data-bell-count]').forEach(b => { b.textContent = data.unread > 99 ? '99+' : data.unread; b.classList.toggle('hidden', !data.unread); });
  document.querySelectorAll('[data-bell]').forEach(b => b.classList.toggle('has', !!data.unread));
}
export async function refreshNotifications() {
  if (!state.user) { data = { items: [], unread: 0 }; paintBadge(); return; }
  try { data = await GET('/api/notifications'); } catch (_) { return; }
  paintBadge();
  if (panel && panel.isConnected) paintPanel();
}
// called on every live change broadcast (debounced so a burst of changes = one request)
export function scheduleNotifications() { clearTimeout(timer); timer = setTimeout(refreshNotifications, 600); }

function itemHTML(n) {
  return html`<button class="nt ${n.read ? '' : 'unread'}" data-nid="${n.id}" data-link="${n.link || ''}">
    <span class="nt-ic k-${n.kind}">${icon(KIND_ICON[n.kind] || 'bell')}</span>
    <span class="nt-tx"><b>${n.title}</b>${n.body ? html`<span>${n.body}</span>` : ''}<small>${ago(n.ts)}</small></span>${n.read ? '' : html`<i class="nt-dot" title="Unread"></i>`}</button>`;
}
function paintPanel() {
  const unread = data.items.filter(n => !n.read), seen = data.items.filter(n => n.read);
  panel.querySelector('[data-np-body]').innerHTML = String(data.items.length ? html`
    ${unread.length ? html`<div class="np-grp">Unread · ${unread.length}</div>${unread.map(itemHTML)}` : html`<div class="np-empty">${icon('check')} You're all caught up</div>`}
    ${seen.length ? html`<div class="np-grp">Earlier</div>${seen.map(itemHTML)}` : ''}` : html`<div class="np-empty">No notifications yet</div>`);
  panel.querySelector('[data-np-all]').disabled = !unread.length;
  panel.querySelector('[data-np-n]').textContent = data.unread ? `${data.unread} unread` : '';
}
export function openNotifications() {
  if (panel && panel.isConnected) { closePanel(); return; }
  const ov = document.createElement('div'); ov.className = 'np-overlay';
  panel = document.createElement('aside'); panel.className = 'np'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Notifications');
  panel.innerHTML = `<div class="np-head"><div><div class="caps">${esc(state.user && ['manager', 'associate'].includes(state.user.role) ? 'Store activity' : 'Your account')}</div><h3>Notifications</h3><span class="muted small" data-np-n></span></div>
    <button class="btn ghost sm" data-np-all>Mark all read</button><button class="icon-btn" data-np-x aria-label="Close">${String(icon('x'))}</button></div><div class="np-body" data-np-body><div class="np-empty">Loading…</div></div>`;
  document.body.append(ov, panel);
  requestAnimationFrame(() => { ov.classList.add('on'); panel.classList.add('on'); });
  ov.addEventListener('click', closePanel);
  panel.querySelector('[data-np-x]').addEventListener('click', closePanel);
  panel.querySelector('[data-np-all]').addEventListener('click', async () => { await POST('/api/notifications/read', { all: true }).catch(() => {}); await refreshNotifications(); });
  panel.addEventListener('click', async e => {
    const b = e.target.closest('[data-nid]'); if (!b) return;
    const n = data.items.find(x => x.id === Number(b.dataset.nid));
    if (n && !n.read) { n.read = true; data.unread = Math.max(0, data.unread - 1); paintBadge(); POST('/api/notifications/read', { ids: [n.id] }).catch(() => {}); }
    if (b.dataset.link) { closePanel(); go(b.dataset.link); } else paintPanel();
  });
  document.addEventListener('keydown', escClose);
  if (data.items.length) paintPanel();
  refreshNotifications();
}
function escClose(e) { if (e.key === 'Escape') closePanel(); }
function closePanel() {
  document.removeEventListener('keydown', escClose);
  const ov = document.querySelector('.np-overlay');
  if (panel) panel.classList.remove('on'); if (ov) ov.classList.remove('on');
  const p = panel; setTimeout(() => { p && p.remove(); ov && ov.remove(); }, 220);
  panel = null;
}
export { raw };
