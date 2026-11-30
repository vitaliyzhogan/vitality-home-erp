// Vitality Home Clipper — background service worker. All calls to the ERP go through here,
// so vendor-site security policies (CSP / mixed content) cannot block them.
const DEFAULTS = { erp: 'http://localhost:3000', key: '', enabled: true };
const settings = () => new Promise(res => chrome.storage.sync.get(DEFAULTS, res));

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'vh-clip', title: 'Clip image to Vitality Home', contexts: ['image'] });
  chrome.contextMenus.create({ id: 'vh-page', title: 'Clip this page to Vitality Home', contexts: ['page'] });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  chrome.tabs.sendMessage(tab.id, { type: 'open', image: info.menuItemId === 'vh-clip' ? info.srcUrl : null });
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    const s = await settings();
    const base = s.erp.replace(/\/+$/, '');
    if (msg.type === 'erp') return reply({ url: base });
    if (msg.type === 'api') {
      try {
        const r = await fetch(base + msg.path, { method: (msg.opts && msg.opts.method) || 'GET', headers: { 'Content-Type': 'application/json', 'X-Clipper-Key': s.key }, body: msg.opts && msg.opts.body ? JSON.stringify(msg.opts.body) : undefined });
        const data = await r.json().catch(() => ({}));
        reply(r.ok ? { ok: true, data } : { ok: false, error: data.error || `Vitality Home returned ${r.status}` });
      } catch (e) { reply({ ok: false, error: `Cannot reach Vitality Home at ${base}. Is the server running? (${e.message})` }); }
      return;
    }
    if (msg.type === 'image') {
      try {
        const r = await fetch(msg.url);
        const blob = await r.blob();
        if (blob.size > 8 * 1024 * 1024) return reply({ data: msg.url });
        const buf = await blob.arrayBuffer();
        let bin = ''; const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        reply({ data: `data:${blob.type || 'image/jpeg'};base64,${btoa(bin)}` });
      } catch (e) { reply({ data: msg.url }); }
    }
  })();
  return true; // async reply
});
