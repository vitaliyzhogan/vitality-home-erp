/* Vitality Home Web Clipper — shared by the Chrome extension, the bookmarklet and the in-app demo.
   Hover any product image → click "Clip" → a panel slides in on the right → Save adds the item
   (SKU + barcode generated) to Vitality Home and can create a purchase order in one step. */
(function () {
  if (window.__VH_CLIPPER__) { window.__VH_CLIPPER__.toggle && window.__VH_CLIPPER__.toggle(true); return; }
  const isExt = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
  const scriptEl = document.currentScript;
  const scriptUrl = scriptEl && scriptEl.src ? new URL(scriptEl.src) : null;
  const inApp = !!window.__VH_INAPP__;
  const ERP = inApp ? ((window.VH_CONFIG && window.VH_CONFIG.apiBase) || location.origin) : scriptUrl ? (scriptUrl.searchParams.get('api') || scriptUrl.origin) : '';
  const appToken = () => { try { return inApp ? localStorage.getItem('vh_token') : null; } catch (_) { return null; } };
  const KEY = scriptUrl ? scriptUrl.searchParams.get('key') : '';
  let meta = null, enabled = true;

  // ---------- transport ----------
  function api(path, opts = {}) {
    if (isExt) return new Promise((res, rej) => chrome.runtime.sendMessage({ type: 'api', path, opts }, r => { if (chrome.runtime.lastError) return rej(new Error(chrome.runtime.lastError.message)); r && r.ok ? res(r.data) : rej(new Error((r && r.error) || 'Could not reach Vitality Home — check the ERP address and key in the extension popup')); }));
    return fetch(ERP + path, { method: opts.method || 'GET', credentials: inApp ? 'same-origin' : 'omit', headers: { 'Content-Type': 'application/json', ...(KEY ? { 'X-Clipper-Key': KEY } : {}), ...(appToken() ? { 'X-Auth-Token': appToken() } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `Error ${r.status}`); return d; });
  }
  function toDataUrl(src) {
    if (!src || src.startsWith('data:')) return Promise.resolve(src);
    if (isExt) return new Promise(res => chrome.runtime.sendMessage({ type: 'image', url: src }, r => res((r && r.data) || src)));
    return Promise.resolve(src); // server downloads it
  }

  // ---------- page reading ----------
  function pageInfo() {
    const q = s => { const el = document.querySelector(s); return el ? (el.getAttribute('content') || el.textContent || '').trim() : ''; };
    let p = {};
    document.querySelectorAll('script[type="application/ld+json"]').forEach(s => {
      try { const j = JSON.parse(s.textContent); const arr = [].concat(j['@graph'] || j); const prod = arr.find(x => [].concat(x['@type'] || []).includes('Product')); if (prod && !p.name) { const off = [].concat(prod.offers || [])[0] || {}; p = { name: prod.name, price: off.price || (off.priceSpecification || {}).price, sku: prod.sku, brand: prod.brand && (prod.brand.name || prod.brand), description: prod.description }; } } catch (_) {}
    });
    const text = (document.body.innerText || '').slice(0, 60000);
    const grab = label => { const m = new RegExp(label + '\\s*[:\\-]\\s*([^\\n·|]{2,80})', 'i').exec(text); return m ? m[1].trim() : ''; };
    const dims = (/(\d{1,3}(?:\.\d+)?\s*(?:"|”|in\.?)?\s*[WwHhDdLl]?\s*[x×]\s*\d{1,3}(?:\.\d+)?\s*(?:"|”|in\.?)?\s*[WwHhDdLl]?(?:\s*[x×]\s*\d{1,3}(?:\.\d+)?\s*(?:"|”|in\.?)?\s*[WwHhDdLl]?)?)/.exec(grab('Dimensions') || text) || [])[1] || '';
    let price = p.price || q('meta[property="product:price:amount"]') || q('[itemprop="price"]');
    if (!price) { const m = /\$\s?([\d,]+(?:\.\d{2})?)/.exec(text); if (m) price = m[1].replace(/,/g, ''); }
    return {
      title: p.name || q('meta[property="og:title"]') || (document.querySelector('h1') || {}).innerText || document.title, price: price ? Number(String(price).replace(/[^0-9.]/g, '')) : '',
      vendor: p.brand || q('meta[property="og:site_name"]') || location.hostname.replace(/^www\./, '').split('.')[0], host: location.hostname.replace(/^www\./, ''),
      description: (p.description || q('meta[name="description"]') || '').slice(0, 400), dimensions: dims.trim(), finish: grab('Finish'), fabric: grab('Fabric') || grab('Material'), url: location.href, sku: p.sku || '',
      image: q('meta[property="og:image"]'),
    };
  }

  // ---------- UI (shadow DOM so the host page can’t restyle it) ----------
  const host = document.createElement('div');
  host.id = 'vh-clipper-root';
  host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483646';
  const root = host.attachShadow({ mode: 'open' });
  document.documentElement.appendChild(host);
  const MARK = '<svg viewBox="0 0 100 100" width="18" height="18"><circle cx="50" cy="50" r="48" fill="#f4eee5"/><g fill="none" stroke="#2c1513" transform="translate(7 6) scale(.86)"><path d="M17.5 21 L41.2 80" stroke-width="8.5"/><path d="M40.2 80.5 L66.4 17.5" stroke-width="2.4"/><path d="M65.4 17.2 L92 43.5" stroke-width="2.4"/><path d="M74 25.6 V80" stroke-width="6"/><path d="M75 56 C77 47.5 88.5 46.5 88.5 56.5 V80" stroke-width="2.6"/></g></svg>';
  root.innerHTML = `<style>
    *{box-sizing:border-box} .btn-clip{position:fixed;display:none;align-items:center;gap:7px;background:#2c1513;color:#f4eee5;border:0;border-radius:22px;padding:7px 14px 7px 8px;font:500 11px/1 'Jost','Avenir Next','Helvetica Neue',Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3);z-index:2147483647;pointer-events:auto}
    .btn-clip:hover{background:#7a2e26}
    .panel{position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);background:#fbf8f3;color:#241714;box-shadow:-18px 0 50px rgba(0,0,0,.25);transform:translateX(105%);visibility:hidden;transition:transform .25s ease,visibility 0s linear .25s;display:flex;flex-direction:column;font:300 14px/1.5 'Jost','Avenir Next','Helvetica Neue',Arial,sans-serif;pointer-events:auto}
    .panel.open{transform:none;visibility:visible;transition:transform .25s ease}
    header{background:#2c1513;color:#f4eee5;padding:15px 18px;display:flex;align-items:center;gap:12px}
    header h3{margin:0;font:400 21px/1.1 'Cormorant',Georgia,serif;letter-spacing:.12em;text-transform:uppercase} header small{display:block;font-size:9px;letter-spacing:.3em;opacity:.7}
    header button{margin-left:auto;background:none;border:1px solid rgba(244,238,229,.4);color:#f4eee5;width:30px;height:30px;cursor:pointer;font-size:16px}
    .body{padding:16px 18px;overflow:auto;flex:1} footer{padding:14px 18px;border-top:1px solid #e2d7c8;background:#fbf8f3}
    label{display:block;margin-bottom:11px} label>span{display:block;font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:#8a7a70;margin-bottom:5px}
    input,select,textarea{width:100%;font:300 14px 'Jost',Arial,sans-serif;color:#241714;background:#fff;border:1px solid #d3c4b0;padding:9px 10px;border-radius:2px;outline:none} input:focus,select:focus,textarea:focus{border-color:#a8834f}
    textarea{min-height:60px;resize:vertical} .row{display:grid;grid-template-columns:1fr 1fr;gap:0 10px} .row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 10px}
    .img{aspect-ratio:4/3;background:#ebe3d7;border:1px dashed #d3c4b0;display:grid;place-items:center;overflow:hidden;margin-bottom:8px;cursor:pointer;position:relative} .img img{width:100%;height:100%;object-fit:contain;background:#fff}
    .img .hint{color:#8a7a70;font-size:12px;text-align:center;padding:10px}
    .imgbar{display:flex;gap:6px;margin-bottom:14px} .chip{border:1px solid #d3c4b0;background:#fff;padding:6px 10px;border-radius:16px;font-size:11px;cursor:pointer;color:#4a3a34}
    .save{width:100%;background:#2c1513;color:#f4eee5;border:0;padding:14px;font:400 12px 'Jost',Arial,sans-serif;letter-spacing:.22em;text-transform:uppercase;cursor:pointer} .save:hover{background:#4d2723} .save[disabled]{opacity:.5}
    .po{background:#e9dcc5;padding:10px 12px;margin:6px 0 4px;border-radius:2px} .po label{margin-bottom:6px} .check{display:flex;align-items:center;gap:8px;font-size:13px} .check input{width:auto}
    .msg{padding:10px 12px;margin-bottom:12px;font-size:13px;border-radius:2px} .err{background:#f4e1da;color:#7a2f20} .ok{background:#e6eadf;color:#3d4b37}
    .ok a{color:#7a2e26;font-weight:500} .calc{font-size:12px;color:#8a7a70;margin:-6px 0 10px}
  </style>
  <button class="btn-clip" data-clip>${MARK}<span>Clip to Vitality</span></button>
  <aside class="panel"><header>${MARK.replace(/18/g, '30')}<div><h3>Vitality Home</h3><small>WEB CLIPPER</small></div><button data-close title="Close">✕</button></header>
    <div class="body"><div data-msg></div>
      <div class="img" data-drop><div class="hint">Drop, paste or click to upload an image</div></div>
      <div class="imgbar"><button class="chip" data-upload>Upload</button><button class="chip" data-pageimg>Use page image</button><input type="file" accept="image/*" data-file hidden></div>
      <label><span>Item title</span><input data-f="name"></label>
      <div class="row"><label><span>Category</span><select data-f="category"></select></label><label><span>Vendor</span><select data-f="supplier_id"></select></label></div>
      <label data-newvendor style="display:none"><span>New vendor name</span><input data-f="new_supplier"></label>
      <div class="row3"><label><span>Cost $</span><input type="number" step="0.01" data-f="cost"></label><label><span>Markup ×</span><input type="number" step="0.05" data-f="markup"></label><label><span>Price $</span><input type="number" step="0.01" data-f="price"></label></div>
      <div class="calc" data-calc></div>
      <label><span>Dimensions</span><input data-f="dimensions" placeholder='e.g. 84"W × 38"D × 32"H'></label>
      <div class="row"><label><span>Finish</span><input data-f="finish"></label><label><span>Fabric / material</span><input data-f="fabric"></label></div>
      <div class="row"><label><span>Vendor SKU / notes</span><input data-f="vendor_sku"></label><label><span>Lead time (days)</span><input type="number" data-f="lead_time_days"></label></div>
      <label><span>Description</span><textarea data-f="description"></textarea></label>
      <div class="po"><label class="check"><input type="checkbox" data-f="add_to_po"> Add to a purchase order now</label><div class="row"><label><span>Qty</span><input type="number" min="1" value="2" data-f="po_qty"></label><label><span>Receive at</span><select data-f="po_location_id"></select></label></div></div>
      <label><span>Source</span><input data-f="source_url" readonly style="color:#8a7a70;font-size:12px"></label>
    </div>
    <footer><button class="save" data-save>Save to inventory</button></footer></aside>`;
  const $ = s => root.querySelector(s);
  const F = k => root.querySelector(`[data-f="${k}"]`);
  const clipBtn = $('[data-clip]'), panel = $('.panel');
  let hoverImg = null, imageValue = null, hideT;

  // hover detection: show the clip button over product-sized images
  function bigEnough(el) { const r = el.getBoundingClientRect(); return r.width >= 110 && r.height >= 90; }
  function imgSrc(el) {
    if (el.tagName === 'IMG') return el.currentSrc || el.src;
    const bg = getComputedStyle(el).backgroundImage; const m = /url\(["']?(.*?)["']?\)/.exec(bg); return m ? m[1] : null;
  }
  document.addEventListener('mouseover', e => {
    if (!enabled || panel.contains(e.target) || e.target === host) return;
    let el = e.target.closest && (e.target.closest('img') || (e.target.querySelector && e.target.tagName !== 'BODY' && e.target.querySelector(':scope > img')) || e.target);
    if (!el || !el.getBoundingClientRect) return;
    if (el.tagName !== 'IMG' && !imgSrc(el)) { const inner = el.querySelector && el.querySelector('img'); if (inner && bigEnough(inner) && el.getBoundingClientRect().width < inner.getBoundingClientRect().width * 1.6) el = inner; else return; }
    if (!bigEnough(el) || !imgSrc(el)) return;
    clearTimeout(hideT);
    hoverImg = el;
    const r = el.getBoundingClientRect();
    clipBtn.style.display = 'inline-flex';
    clipBtn.style.top = Math.max(8, r.top + 10) + 'px';
    clipBtn.style.left = Math.min(window.innerWidth - 190, r.right - 180) + 'px';
  }, true);
  document.addEventListener('mouseout', e => { if (e.target === hoverImg) hideT = setTimeout(() => { clipBtn.style.display = 'none'; }, 700); }, true);
  clipBtn.addEventListener('mouseenter', () => clearTimeout(hideT));
  clipBtn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openPanel({ image: hoverImg ? imgSrc(hoverImg) : null, el: hoverImg }); clipBtn.style.display = 'none'; });
  $('[data-close]').addEventListener('click', () => panel.classList.remove('open'));

  async function loadMeta() {
    if (meta) return meta;
    meta = await api('/api/clipper/meta');
    F('category').innerHTML = meta.categories.map(c => `<option>${c}</option>`).join('');
    F('supplier_id').innerHTML = meta.suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('') + '<option value="__new">+ New vendor…</option>';
    F('po_location_id').innerHTML = meta.locations.map(l => `<option value="${l.id}" ${l.code === 'WHS' ? 'selected' : ''}>${l.name}</option>`).join('');
    return meta;
  }
  function guessCategory(t) {
    t = (t || '').toLowerCase();
    const map = [['lamp', 'Lighting'], ['sconce', 'Lighting'], ['pendant', 'Lighting'], ['chandelier', 'Lighting'], ['light', 'Lighting'], ['mirror', 'Mirrors'], ['sectional', 'Sectionals'], ['sofa', 'Sofas'], ['couch', 'Sofas'], ['nightstand', 'Nightstands'], ['dresser', 'Dressers'], ['bed', 'Beds'], ['bench', 'Benches'], ['side table', 'Side Tables'], ['end table', 'Side Tables'], ['table', 'Tables'], ['chair', 'Chairs'], ['stool', 'Chairs'], ['lamp', 'Lighting'], ['sconce', 'Lighting'], ['pendant', 'Lighting'], ['chandelier', 'Lighting'], ['rug', 'Rugs'], ['mirror', 'Mirrors'], ['print', 'Wall Art'], ['art', 'Wall Art'], ['painting', 'Wall Art'], ['basket', 'Baskets'], ['book', 'Books'], ['shelf', 'Bookshelves'], ['bookcase', 'Bookshelves'], ['cabinet', 'Cabinets'], ['credenza', 'Cabinets'], ['pillow', 'Textiles'], ['throw', 'Textiles'], ['curtain', 'Window'], ['drape', 'Window'], ['vase', 'Decor']];
    const hit = map.find(([k]) => t.includes(k)); return hit ? hit[1] : 'Decor';
  }
  function setImage(src) {
    imageValue = src;
    $('[data-drop]').innerHTML = src ? `<img src="${String(src).replace(/"/g, '&quot;')}">` : '<div class="hint">Drop, paste or click to upload an image</div>';
  }
  function recalc(from) {
    const c = Number(F('cost').value) || 0, mk = Number(F('markup').value) || 0, p = Number(F('price').value) || 0;
    if (from === 'price' && c) F('markup').value = (p / c).toFixed(2);
    else if (c && mk) F('price').value = (c * mk).toFixed(2);
    const pr = Number(F('price').value) || 0;
    $('[data-calc]').textContent = c && pr ? `Gross margin ${(100 * (pr - c) / pr).toFixed(1)}% · $${(pr - c).toFixed(2)} per unit` : '';
  }
  ['cost', 'markup'].forEach(k => F(k).addEventListener('input', () => recalc(k)));
  F('price').addEventListener('input', () => recalc('price'));
  F('supplier_id').addEventListener('change', () => { root.querySelector('[data-newvendor]').style.display = F('supplier_id').value === '__new' ? 'block' : 'none'; const s = meta && meta.suppliers.find(x => String(x.id) === F('supplier_id').value); if (s) F('lead_time_days').value = s.lead_time_days; });

  async function openPanel(pre = {}) {
    panel.classList.add('open');
    $('[data-msg]').innerHTML = '';
    $('[data-save]').disabled = false; $('[data-save]').textContent = 'Save to inventory';
    try { await loadMeta(); } catch (e) { $('[data-msg]').innerHTML = `<div class="msg err">${e.message}</div>`; }
    const info = Object.assign(pageInfo(), pre.info || {});
    let title = info.title;
    if (pre.el) { const card = pre.el.closest('article, li, [class*="product"], [class*="card"], figure'); const t = card && card.querySelector('h1,h2,h3,h4,[class*="title"],[class*="name"]'); if (t && t.innerText.trim().length > 2) title = t.innerText.trim(); const pr = card && /\$\s?([\d,]+(?:\.\d{2})?)/.exec(card.innerText || ''); if (pr) info.price = Number(pr[1].replace(/,/g, '')); const dm = card && card.getAttribute('data-dimensions'); if (dm) info.dimensions = dm; }
    F('name').value = (pre.title || title || '').slice(0, 120);
    F('category').value = guessCategory(F('name').value);
    F('cost').value = pre.cost || info.price || '';
    F('markup').value = (meta && meta.default_markup) || 2.4; F('price').value = '';
    F('dimensions').value = pre.dimensions || info.dimensions || ''; F('finish').value = pre.finish || info.finish || ''; F('fabric').value = pre.fabric || info.fabric || '';
    F('description').value = pre.description || info.description || ''; F('source_url').value = pre.url || info.url; F('vendor_sku').value = info.sku || '';
    const vend = (pre.vendor || info.vendor || '').toLowerCase(), hostName = (pre.host || info.host || '').toLowerCase();
    const s = meta && meta.suppliers.find(x => (x.website && hostName.includes(x.website.replace(/^www\./, ''))) || (vend && x.name.toLowerCase().includes(vend.split(' ')[0])));
    if (s) { F('supplier_id').value = s.id; F('lead_time_days').value = s.lead_time_days; root.querySelector('[data-newvendor]').style.display = 'none'; }
    else if (meta) { F('supplier_id').value = '__new'; F('new_supplier').value = pre.vendor || info.vendor || ''; F('lead_time_days').value = 21; root.querySelector('[data-newvendor]').style.display = 'block'; }
    setImage(pre.image || info.image || null);
    recalc('cost');
    setTimeout(() => F('name').focus(), 200);
  }
  // image input: click / drop / paste / upload
  const fileIn = $('[data-file]');
  const readFile = f => { const r = new FileReader(); r.onload = () => setImage(r.result); r.readAsDataURL(f); };
  $('[data-drop]').addEventListener('click', () => fileIn.click());
  $('[data-upload]').addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', () => fileIn.files[0] && readFile(fileIn.files[0]));
  $('[data-pageimg]').addEventListener('click', () => { const i = pageInfo().image || (document.querySelector('img') || {}).src; if (i) setImage(i); });
  $('[data-drop]').addEventListener('dragover', e => e.preventDefault());
  $('[data-drop]').addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) readFile(f); else { const u = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain'); if (u) setImage(u); } });
  panel.addEventListener('paste', e => { const it = [...(e.clipboardData || {}).items || []].find(x => x.type.startsWith('image/')); if (it) { readFile(it.getAsFile()); e.preventDefault(); } });

  $('[data-save]').addEventListener('click', async () => {
    const btn = $('[data-save]');
    const name = F('name').value.trim();
    if (!name) { $('[data-msg]').innerHTML = '<div class="msg err">Give the item a title</div>'; return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const sup = F('supplier_id').value;
      const desc = [F('description').value.trim(), F('vendor_sku').value.trim() ? `Vendor SKU: ${F('vendor_sku').value.trim()}` : ''].filter(Boolean).join('\n');
      const body = {
        name, category: F('category').value, supplier_id: sup === '__new' ? null : Number(sup), new_supplier: sup === '__new' ? F('new_supplier').value.trim() : null,
        cost: Number(F('cost').value) || 0, markup: Number(F('markup').value) || null, price: Number(F('price').value) || null, dimensions: F('dimensions').value, finish: F('finish').value, fabric: F('fabric').value,
        description: desc, lead_time_days: Number(F('lead_time_days').value) || null, source_url: F('source_url').value, source_host: location.hostname,
        image: await toDataUrl(imageValue), add_to_po: F('add_to_po').checked, po_qty: Number(F('po_qty').value) || 0, po_location_id: Number(F('po_location_id').value),
      };
      if (sup === '__new' && !body.new_supplier) throw new Error('Enter the new vendor’s name');
      const r = await api('/api/clipper/items', { method: 'POST', body });
      const meta0 = meta; meta = null; // refresh vendor list next time (new vendor may exist)
      const erpUrl = inApp ? '' : (isExt ? (await new Promise(res => chrome.runtime.sendMessage({ type: 'erp' }, x => res(x && x.url)))) : ERP);
      $('[data-msg]').innerHTML = `<div class="msg ok"><b>${r.item.sku}</b> added · barcode ${r.item.barcode}${r.po ? ` · <b>${r.po.number}</b> sent to ${r.po.supplier_name}` : ''}<br><a href="${inApp ? location.href.split('#')[0] : ((meta0 && meta0.site_url) || (erpUrl || '') + '/')}#/staff/items?q=${encodeURIComponent(r.item.sku)}" target="_blank">Open in Vitality Home →</a></div>`;
      btn.textContent = 'Saved ✓';
      if (inApp && window.__VH_ONCLIP__) window.__VH_ONCLIP__(r);
    } catch (e) { $('[data-msg]').innerHTML = `<div class="msg err">${e.message}</div>`; btn.disabled = false; btn.textContent = 'Save to inventory'; }
  });

  window.__VH_CLIPPER__ = { open: openPanel, toggle: v => { enabled = v !== undefined ? v : !enabled; if (!enabled) clipBtn.style.display = 'none'; }, close: () => panel.classList.remove('open') };
  if (isExt) {
    chrome.runtime.onMessage.addListener((m, s, reply) => {
      if (m.type === 'open') openPanel({ image: m.image || null });
      if (m.type === 'enabled') { enabled = m.value; if (!enabled) clipBtn.style.display = 'none'; }
      reply && reply({ ok: true });
    });
    chrome.storage && chrome.storage.sync.get({ enabled: true }, v => { enabled = v.enabled; });
  }
})();
