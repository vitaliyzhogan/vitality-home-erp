import { state, GET, POST, api, html, raw, money, money0, date, badge, toast, errToast, go, route, saveCart, $, $$, on, formData, isStaff, icon, render, today, addDays, modal, setScanHandler, storeLookup, openScanner } from './core.js';
import { art, itemImage, heroScene, loginArt } from './art.js';
import { dayPicker } from './datepick.js';
import { nextBusinessDay, closedReason } from './calendar.js';
import { cardFormHTML, wireCardForm, cardLabel } from './payment.js';
import { plannerHTML, wirePlanner, plannable } from './planner.js';
import { t } from './i18n.js';
import { printReceipt } from './receipt.js';

let catalog = null;
async function loadCatalog(force) { if (!catalog || force) catalog = await GET('/api/catalog'); return catalog; }
const availBadge = (i, locId) => {
  const n = locId ? ((i.availability || []).find(a => a.location_id === locId) || {}).available || 0 : i.available;
  return n > 0 ? html`<span class="badge b-green">In stock · ${n}</span>` : html`<span class="badge b-amber">${locId ? 'Transfer in' : 'Made to order'}</span>`;
};
const pcard = (i, locId) => html`<a class="pcard" href="#/product/${i.id}"><div class="img">${raw(itemImage(i))}<span class="avail">${availBadge(i, locId)}</span>${i.best_rank && i.best_rank <= 6 ? html`<span class="best">Best seller</span>` : ''}</div>
  <div class="meta"><div class="cat">${i.category}</div><div class="name">${i.name}</div><div class="price">${money0(i.price)}</div></div></a>`;

// ---------- home ----------
const Home = {
  title: 'Home',
  async render() {
    const items = await loadCatalog(true);
    const feat = ['VH-CAB-501', 'VH-SOF-101', 'VH-BEN-1001', 'VH-LGT-601', 'VH-ART-801', 'VH-KIT-1005', 'VH-RUG-701', 'VH-CHR-201'].map(s => items.find(i => i.sku === s)).filter(Boolean);
    const cats = [...new Set(items.map(i => i.category))];
    return html`<section class="hero"><div class="scene">${raw(heroScene())}</div><div class="inner">
        <h1>Vitality Home</h1><div class="tag">The furnishings studio of a full-service interior design firm</div>
        <div class="cta"><a class="btn brass lg" href="#/shop">Shop the collection</a><a class="btn ghost lg" href="#/showrooms">Visit a showroom</a></div></div></section>
      <section class="section"><div class="caps" style="color:var(--brass);margin-bottom:18px">Our philosophy</div>
        <p class="statement">Rooms should feel <em>collected, not decorated</em>. Every piece here is chosen by our designers, finished in our Lindon workroom, and held in stock across three Utah locations — so what you fall in love with can come home this week.</p></section>
      <section class="section alt"><div class="section-head"><div><div class="caps">Curated</div><h2>Featured pieces</h2></div><a class="btn ghost more" href="#/shop">View all ${items.length}</a></div>
        <div class="products">${feat.map(i => pcard(i))}</div></section>
      <section class="section"><div class="section-head"><div><div class="caps">Browse</div><h2>By room & category</h2></div></div>
        <div class="cats">${cats.map(c => { const it = items.find(i => i.category === c); return html`<a class="cat-tile" href="#/shop?cat=${encodeURIComponent(c)}"><div class="art">${raw(art(it.art))}</div><span>${c}</span></a>`; })}</div></section>
      <section class="section alt"><div class="section-head"><div><div class="caps">Pickup & design consultations</div><h2>Three locations</h2></div></div>${showrooms()}</section>`;
  },
};
function showrooms() {
  const hrs = { SHW: 'Mon–Fri · 10am–7pm', WHS: 'Mon–Fri · 9am–6pm · Pickup dock & delivery', STU: 'Mon–Fri · 10am–6pm · By appointment' };
  return html`<div class="showrooms">${(state.meta.locations || []).filter(l => l.sellable).map(l => html`<div><div class="caps muted">${l.kind}</div><h3>${l.name}</h3><div>${l.city}</div><div class="muted small">${hrs[l.code] || ''}</div></div>`)}</div>`;
}
const Showrooms = { title: 'Showrooms', render: () => html`<section class="section"><div class="section-head"><div><div class="caps">Visit us</div><h2>Showrooms & pickup</h2></div></div>${showrooms()}
  <p class="muted" style="margin-top:24px;max-width:640px">Every product page shows live availability at each location. Order online for pickup at the location you choose, or free delivery along the Wasatch Front from our Lindon distribution center. Check your order status any time under <a href="#/account" style="color:var(--wine)">My Account</a>.</p>
  <p class="note" style="max-width:640px">We're closed on Saturdays, Sundays and holidays, so pickups and deliveries are scheduled Monday–Friday.</p></section>` };

// ---------- shop ----------
const SORTS = [['featured', 'Featured'], ['best', 'Best sellers'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['name_asc', 'Name: A to Z'], ['name_desc', 'Name: Z to A']];
const Shop = {
  title: 'Shop',
  async render(view, params) {
    const items = await loadCatalog(true);
    const cats = [...new Set(items.map(i => i.category))];
    const cat = params.cat || '', q = (params.q || '').toLowerCase(), stock = params.stock === '1';
    const sort = SORTS.some(x => x[0] === params.sort) ? params.sort : 'featured';
    const locs = (state.meta.locations || []).filter(l => l.sellable);
    const locId = Number(params.loc) || 0;
    const availAt = i => locId ? ((i.availability.find(a => a.location_id === locId) || {}).available || 0) : i.available;
    const list = items.filter(i => (!cat || i.category === cat) && (!q || (i.name + i.sku + i.category).toLowerCase().includes(q)) && ((!stock && !locId) || availAt(i) > 0));
    const by = { best: (a, b) => (a.best_rank || 9999) - (b.best_rank || 9999) || b.sold_90d - a.sold_90d, price_asc: (a, b) => a.price - b.price, price_desc: (a, b) => b.price - a.price,
      name_asc: (a, b) => a.name.localeCompare(b.name), name_desc: (a, b) => b.name.localeCompare(a.name) }[sort];
    if (by) list.sort(by);
    const locName = locId ? (locs.find(l => l.id === locId) || {}).name : '';
    return html`<section class="section"><div class="section-head"><div><div class="caps">The collection</div><h2>${cat || 'Shop all'}</h2></div>
      <form class="inline more" data-search style="min-width:min(420px,100%)"><input name="q" placeholder="Search pieces…" value="${params.q || ''}"><button class="btn ghost" type="button" data-scan title="Scan a tag in the showroom">${icon('scan')}</button></form></div>
      <div class="chips cat-chips" style="margin-bottom:16px"><a class="chip ${!cat ? 'active' : ''}" href="#/shop${locId || sort !== 'featured' ? '?' + new URLSearchParams({ ...(locId ? { loc: locId } : {}), ...(sort !== 'featured' ? { sort } : {}) }) : ''}">All</a>${cats.map(c => html`<a class="chip ${cat === c ? 'active' : ''}" href="#/shop?${new URLSearchParams({ ...params, cat: c })}">${c}</a>`)}</div>
      <div class="shop-bar"><label class="sb"><span>Sort by</span><select data-sort>${SORTS.map(([k, l]) => html`<option value="${k}" ${k === sort ? 'selected' : ''}>${l}</option>`)}</select></label>
        <label class="sb"><span>Location</span><select data-loc><option value="">All locations</option>${locs.map(l => html`<option value="${l.id}" ${l.id === locId ? 'selected' : ''}>${l.name}</option>`)}</select></label>
        <label class="chip sb-stock"><input type="checkbox" data-stock ${stock || locId ? 'checked' : ''} ${locId ? 'disabled' : ''}> In stock only</label>
        <span class="muted small sb-n">${list.length} ${list.length === 1 ? 'piece' : 'pieces'}${locName ? html` · <span>in stock at</span> ${locName}` : ''}</span></div>
      ${list.length ? html`<div class="products">${list.map(i => pcard(i, locId))}</div>` : html`<div class="empty"><div class="serif">Nothing matches</div></div>`}</section>`;
  },
  after(view, params) {
    const f = $('[data-search]', view);
    const set = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); go(`#/shop?${p}`); };
    f.addEventListener('submit', e => { e.preventDefault(); set('q', f.q.value); });
    $('[data-stock]', view).addEventListener('change', e => set('stock', e.target.checked ? '1' : ''));
    $('[data-sort]', view).addEventListener('change', e => set('sort', e.target.value === 'featured' ? '' : e.target.value));
    $('[data-loc]', view).addEventListener('change', e => set('loc', e.target.value));
    $('[data-scan]', view).addEventListener('click', () => openScanner({ title: 'Scan a showroom tag', onCode: storeLookup }));
  },
};

// ---------- product ----------
let pdpLoc = null, pdpQty = 1;
const Product = {
  title: 'Product',
  async render(view, id) {
    const i = await GET(`/api/catalog/${id}`);
    if (!pdpLoc || !i.availability.find(a => a.location_id === pdpLoc)) pdpLoc = (i.availability.find(a => a.available > 0) || i.availability[0]).location_id;
    const sel = i.availability.find(a => a.location_id === pdpLoc);
    return html`<section class="section"><div class="caps muted" style="margin-bottom:18px"><a href="#/shop">Shop</a> / <a href="#/shop?cat=${encodeURIComponent(i.category)}">${i.category}</a></div>
      <div class="pdp"><div><div class="gallery">${raw(itemImage(i))}</div></div>
      <div><div class="caps" style="color:var(--brass)">${i.category}${i.kind === 'kit' ? ' · Made in our workroom' : ''}</div><h1>${i.name}</h1><div class="price">${money(i.price)}${i.uom !== 'ea' ? html` <span class="small muted">/ ${i.uom}</span>` : ''}</div>
        <p>${i.description}</p>
        <dl class="spec"><dt>SKU</dt><dd class="mono">${i.sku}</dd>${i.dimensions ? html`<dt>Dimensions</dt><dd>${i.dimensions}</dd>` : ''}${i.finish ? html`<dt>Finish</dt><dd>${i.finish}</dd>` : ''}${i.fabric ? html`<dt>Fabric</dt><dd>${i.fabric}</dd>` : ''}
          ${i.components.length ? html`<dt>Includes</dt><dd>${i.components.map(c => html`<div>${c.qty_per} ${c.uom} · ${c.name}</div>`)}</dd>` : ''}</dl>
        <div class="caps muted">Availability · choose pickup location</div>
        <div class="locs">${i.availability.map(a => html`<div class="loc-opt ${a.location_id === pdpLoc ? 'sel' : ''}" data-loc="${a.location_id}"><input type="radio" name="loc" ${a.location_id === pdpLoc ? 'checked' : ''}>
          <div><div class="n">${a.name}</div><div class="muted small">${a.city}</div></div><div class="r">${a.available > 0 ? html`<span class="badge b-green">${a.available} available</span>${a.buildable ? html`<div class="tiny muted" style="margin-top:4px">incl. ${a.buildable} we can build</div>` : ''}` : html`<span class="badge b-amber">Transfer in · ~2 days</span>`}</div></div>`)}</div>
        ${i.available === 0 && i.eta ? html`<p class="note">Currently on order. Estimated available <b>${date(i.eta.date)}</b> (${i.eta.source}).</p>` : sel && sel.available === 0 ? html`<p class="note">Not stocked at ${sel.name} right now — you can still order for pickup there; we’ll transfer it in (about 2 days).</p>` : ''}
        <div class="inline" style="margin:18px 0"><div class="qty"><button data-q="-1">−</button><input value="${pdpQty}" data-qty><button data-q="1">+</button></div>
          <button class="btn lg" data-add>Add to cart</button><button class="btn ghost lg" data-inquire>Inquire</button></div>
        <p class="muted small">Pick up at any location or get free delivery along the Wasatch Front. Questions about fabric, finish or sizing? Send an inquiry and a designer will reply.</p>
        ${plannable(i) ? plannerHTML(i) : ''}</div></div></section>
      ${i.related.length ? html`<section class="section alt"><div class="section-head"><div><div class="caps">You may also like</div><h2>More ${i.category.toLowerCase()}</h2></div></div><div class="products">${i.related.map(r => pcard({ ...r, available: 1 }))}</div></section>` : ''}`;
  },
  after(view, id) {
    on(view, '[data-loc]', 'click', (e, t) => { pdpLoc = Number(t.dataset.loc); render(); });
    const q = $('[data-qty]', view);
    on(view, '[data-q]', 'click', (e, t) => { pdpQty = Math.max(1, (Number(q.value) || 1) + Number(t.dataset.q)); q.value = pdpQty; });
    q.addEventListener('change', () => { pdpQty = Math.max(1, Number(q.value) || 1); });
    $('[data-add]', view).addEventListener('click', async () => {
      const i = await GET(`/api/catalog/${id}`);
      const ex = state.cart.find(l => l.item_id === i.id);
      if (ex) ex.qty += pdpQty; else state.cart.push({ item_id: i.id, qty: pdpQty, name: i.name, price: i.price, art: i.art, image: i.image, sku: i.sku });
      state.cart.location_id = pdpLoc;
      try { localStorage.setItem('vh_cart_loc', pdpLoc); } catch (_) {}
      saveCart(); pdpQty = 1;
      toast(html`Added to cart · <a href="#/cart" style="text-decoration:underline">View cart</a>`, 'ok');
    });
    $('[data-inquire]', view).addEventListener('click', () => inquire(id));
    wirePlanner(view);
  },
};
function inquire(itemId) {
  const u = state.user;
  const m = modal({
    title: 'Ask a designer', eyebrow: 'Product inquiry',
    body: html`<form data-f>${u ? '' : html`<div class="form-grid"><label class="field"><span>Name</span><input name="name" required></label><label class="field"><span>Email</span><input name="email" type="email" required></label></div>`}
      <label class="field"><span>Your question</span><textarea name="message" required placeholder="Fabric options, dimensions, availability, delivery…"></textarea></label></form>`,
    foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-send>Send inquiry</button>`,
  });
  m.el.querySelector('[data-send]').addEventListener('click', async () => {
    const f = m.el.querySelector('[data-f]'); if (!f.reportValidity()) return;
    try { await POST('/api/inquiries', { ...formData(f), item_id: itemId }); m.close(); toast('Thank you — a designer will reply within one business day.', 'ok'); } catch (e) { errToast(e); }
  });
}

// ---------- cart & checkout ----------
// checkout choices survive re-renders (live updates, quantity changes)
const ck = { mode: 'pickup', date: null, pay: null, address: (() => { try { return localStorage.getItem('vh_ship_addr') || ''; } catch (_) { return ''; } })(), notes: '' };
const earliest = mode => nextBusinessDay(today(), mode === 'delivery' ? 2 : 1);
const fmtDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString(document.documentElement.lang || 'en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
let cartCards = [];
const Cart = {
  title: 'Cart',
  async render() {
    const items = await loadCatalog(true);
    // pre-fill the delivery address from the customer's saved contact details (once)
    if (!ck.address && !ck.addrTried && state.user && state.user.role === 'customer') { ck.addrTried = true; try { const pr = await GET('/api/store/profile'); if (pr && pr.address) ck.address = pr.address; } catch (_) {} }
    const sellable = state.meta.locations.filter(l => l.sellable);
    const whs = (sellable.find(l => l.kind === 'Warehouse') || sellable[0]).id;
    let loc = Number(localStorage.getItem('vh_cart_loc')) || sellable[0].id;
    const shipFrom = ck.mode === 'delivery' ? whs : loc;
    const lines = state.cart.map(l => ({ ...l, live: items.find(i => i.id === l.item_id) })).filter(l => l.live);
    const sub = lines.reduce((s, l) => s + l.qty * l.live.price, 0);
    const tax = sub * state.meta.tax_rate / 100;
    if (!lines.length) return html`<section class="section"><div class="empty"><div class="serif">Your cart is empty</div><p><a class="btn" href="#/shop">Browse the collection</a></p></div></section>`;
    const isCustomer = state.user && state.user.role === 'customer';
    cartCards = isCustomer ? await GET('/api/store/cards').catch(() => []) : [];
    const min = earliest(ck.mode);
    if (!ck.date || ck.date < min || closedReason(ck.date)) ck.date = min;
    if (!ck.pay || (ck.pay === 'later' && ck.mode === 'delivery') || (ck.pay.startsWith('saved:') && !cartCards.some(c => `saved:${c.id}` === ck.pay))) ck.pay = cartCards.length ? `saved:${cartCards[0].id}` : 'new';
    const total = sub + tax;
    const short = lines.some(l => ((l.live.availability.find(x => x.location_id === shipFrom) || {}).available || 0) < l.qty);
    return html`<section class="section"><div class="section-head"><div><div class="caps">Checkout</div><h2>Your cart</h2></div></div>
      <div class="grid g-2-1 checkout"><div class="card flat"><div class="table-wrap"><table class="t cart-t"><thead><tr><th>Piece</th><th>${ck.mode === 'delivery' ? 'Availability for delivery' : 'Availability at pickup'}</th><th class="num">Qty</th><th class="num">Total</th><th></th></tr></thead><tbody>
        ${lines.map((l, idx) => { const a = l.live.availability.find(x => x.location_id === shipFrom) || { available: 0 }; return html`<tr><td><div class="cell-item"><span class="thumb">${raw(itemImage(l.live))}</span><div><b>${l.live.name}</b><small>${money(l.live.price)}</small></div></div></td>
          <td>${a.available >= l.qty ? html`<span class="badge b-green">Ready · ${a.available} here</span>` : html`<span class="badge b-amber">Backorder ${l.qty - Math.max(0, a.available)}</span>`}</td>
          <td class="num"><input type="number" min="0" value="${l.qty}" data-qty="${idx}" style="width:70px" class="input-sm"></td><td class="num">${money(l.qty * l.live.price)}</td><td><button class="icon-btn" data-rm="${idx}" aria-label="Remove">${icon('x')}</button></td></tr>`; })}
        </tbody></table></div>
        <div class="totals"><div><span>Subtotal</span><span>${money(sub)}</span></div><div><span>${ck.mode === 'delivery' ? 'Delivery (Wasatch Front)' : 'Pickup'}</span><span>${t('Free')}</span></div><div><span>Est. tax (${state.meta.tax_rate}%)</span><span>${money(tax)}</span></div><div class="grand"><span>Total</span><span>${money(total)}</span></div></div></div>
      <div class="card co">
        <div class="co-step"><div class="co-n">1</div><div class="co-b"><h4>How would you like to receive it?</h4>
          <div class="seg" role="radiogroup"><button type="button" class="${ck.mode === 'pickup' ? 'on' : ''}" data-mode="pickup">${icon('store')}<span><b>Pick up in store</b><small>Ready at the location you choose</small></span></button>
            <button type="button" class="${ck.mode === 'delivery' ? 'on' : ''}" data-mode="delivery">${icon('truck')}<span><b>Deliver to me</b><small>Free along the Wasatch Front</small></span></button></div>
          ${ck.mode === 'pickup' ? html`<label class="field"><span>Pickup location</span><select data-loc>${sellable.map(l => html`<option value="${l.id}" ${l.id === loc ? 'selected' : ''}>${l.name}</option>`)}</select></label>`
            : html`<label class="field"><span>Delivery address</span><textarea data-addr placeholder="Street, city, ZIP" style="min-height:64px">${ck.address}</textarea></label><p class="tiny muted">Ships from our Lindon distribution center; a two-person crew places and assembles furniture.</p>`}</div></div>
        <div class="co-step"><div class="co-n">2</div><div class="co-b"><h4>${ck.mode === 'delivery' ? 'Choose a delivery date' : 'Choose a pickup date'}</h4>
          <div data-dp></div><p class="co-sel" data-dsel>${ck.mode === 'delivery' ? 'Delivery' : 'Pickup'}: <b>${fmtDay(ck.date)}</b></p>
          ${short ? html`<p class="note small">Some pieces are backordered at this location — we'll contact you if they won't arrive by your date.</p>` : ''}</div></div>
        <div class="co-step"><div class="co-n">3</div><div class="co-b"><h4>Payment</h4>
          ${!state.user ? html`<p class="muted small">Sign in to pay by card or save a card for next time.</p>` : html`<div class="pay-opts">
            ${cartCards.map(c => html`<label class="pay-opt ${ck.pay === `saved:${c.id}` ? 'on' : ''}"><input type="radio" name="pay" value="saved:${c.id}" ${ck.pay === `saved:${c.id}` ? 'checked' : ''}>${cardLabel(c)}</label>`)}
            <label class="pay-opt ${ck.pay === 'new' ? 'on' : ''}"><input type="radio" name="pay" value="new" ${ck.pay === 'new' ? 'checked' : ''}>${icon('plus')} <span>${cartCards.length ? 'Use a new card' : 'Credit or debit card'}</span></label>
            ${ck.pay === 'new' ? cardFormHTML({ holder: state.user.name, saveOption: isCustomer }) : ''}
            ${ck.mode === 'pickup' ? html`<label class="pay-opt ${ck.pay === 'later' ? 'on' : ''}"><input type="radio" name="pay" value="later" ${ck.pay === 'later' ? 'checked' : ''}>${icon('store')} <span>Pay at pickup</span></label>` : ''}</div>`}
          <label class="field" style="margin-top:12px"><span>Notes</span><textarea data-notes placeholder="${ck.mode === 'delivery' ? 'Gate code, stairs, best time to call…' : 'Anything we should know?'}" style="min-height:56px">${ck.notes}</textarea></label></div></div>
        ${isCustomer ? html`<button class="btn lg block" data-place>${ck.pay === 'later' ? html`Place pickup order · ${money(total)}` : html`Pay ${money(total)} &amp; place order`}</button>`
          : state.user ? html`<p class="note small">You're signed in as staff. Online checkout is for customer accounts — use Sales Orders in the staff portal to order for a client.</p>`
          : html`<a class="btn lg block" href="#/login" data-login>Sign in to check out</a>`}</div></div></section>`;
  },
  after(view) {
    on(view, '[data-qty]', 'change', (e, t2) => { const i = Number(t2.dataset.qty); state.cart[i].qty = Math.max(0, Number(t2.value) || 0); state.cart = state.cart.filter(l => l.qty > 0); saveCart(); render(); });
    on(view, '[data-rm]', 'click', (e, t2) => { state.cart.splice(Number(t2.dataset.rm), 1); saveCart(); render(); });
    on(view, '[data-mode]', 'click', (e, b) => { keepTyping(view); ck.mode = b.dataset.mode; ck.date = null; render(); });
    on(view, 'input[name=pay]', 'change', (e, r) => { keepTyping(view); ck.pay = r.value; render(); });
    const l = $('[data-loc]', view); if (l) l.addEventListener('change', () => { try { localStorage.setItem('vh_cart_loc', l.value); } catch (_) {} keepTyping(view); render(); });
    const dp = $('[data-dp]', view);
    if (dp) dayPicker(dp, { value: ck.date, min: earliest(ck.mode), max: nextBusinessDay(today(), 60), onChange: d => { ck.date = d; $('[data-dsel] b', view).textContent = fmtDay(d); } });
    const lg = $('[data-login]', view); if (lg) lg.addEventListener('click', () => sessionStorage.setItem('vh_after_login', '#/cart'));
    const cf = wireCardForm(view);
    const p = $('[data-place]', view);
    if (p) p.addEventListener('click', async () => {
      keepTyping(view);
      if (ck.mode === 'delivery' && ck.address.trim().length < 8) { toast(t('Enter the delivery address'), 'error'); $('[data-addr]', view).focus(); return; }
      let payment = { type: 'later' };
      try {
        if (ck.pay === 'new') { const r = cf.read(); payment = { type: 'card', card: r.card, save: r.save }; }
        else if (ck.pay.startsWith('saved:')) payment = { type: 'card', card_id: Number(ck.pay.slice(6)) };
      } catch (err) { toast(err.message, 'error'); return; }
      p.disabled = true;
      try {
        if (ck.mode === 'delivery') try { localStorage.setItem('vh_ship_addr', ck.address); } catch (_) {}
        const o = await POST('/api/store/orders', { fulfillment: ck.mode, location_id: Number(l ? l.value : 0) || undefined, ship_address: ck.address, requested_date: ck.date, notes: ck.notes, payment, lines: state.cart.map(c => ({ item_id: c.item_id, qty: c.qty })) });
        state.cart = []; saveCart(); ck.notes = ''; ck.pay = null;
        toast(o.fulfillment === 'delivery' ? `${o.number}: ${t('delivery booked for')} ${fmtDay(o.requested_date)}` : `${o.number}: ${t('ready for pickup at')} ${o.location_name} · ${fmtDay(o.requested_date)}`, 'ok');
        go('#/account');
      } catch (err) { errToast(err); p.disabled = false; }
    });
  },
};
// remember what was typed before a re-render
function keepTyping(view) { const a = $('[data-addr]', view); if (a) ck.address = a.value; const n = $('[data-notes]', view); if (n) ck.notes = n.value; }

// ---------- account ----------
async function editProfile() {
  let p;
  try { p = await GET('/api/store/profile'); } catch (err) { errToast(err); return; }
  const m = modal({ title: 'Contact details', eyebrow: 'My account', body: html`<form class="form-grid one" data-pf autocomplete="on">
      <label class="field"><span>Full name</span><input name="name" value="${p.name}" autocomplete="name" required></label>
      <label class="field"><span>Email</span><input name="email" type="email" value="${p.email}" autocomplete="email" inputmode="email" required></label>
      <label class="field hidden" data-pwrow><span>Current password</span><input name="password" type="password" autocomplete="current-password" placeholder="Required to change your email"></label>
      <label class="field"><span>Phone</span><input name="phone" type="tel" value="${p.phone}" autocomplete="tel" inputmode="tel" placeholder="(801) 555-0123"></label>
      <label class="field"><span>Delivery address</span><textarea name="address" autocomplete="street-address" placeholder="Street, city, ZIP" style="min-height:64px">${p.address}</textarea></label>
      <p class="note red hidden" data-pferr style="margin:0"></p><button hidden></button></form>`,
    foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-savepf>Save changes</button>` });
  const f = m.el.querySelector('[data-pf]'), err = m.el.querySelector('[data-pferr]'), pw = m.el.querySelector('[data-pwrow]');
  const syncPw = () => pw.classList.toggle('hidden', f.email.value.trim().toLowerCase() === String(p.email).toLowerCase());
  f.email.addEventListener('input', syncPw);
  let busy = false;
  const save = async e => {
    if (e) e.preventDefault();
    if (busy) return; busy = true;
    const btn = m.el.querySelector('[data-savepf]'); btn.disabled = true; err.classList.add('hidden');
    try {
      const r = await api('/api/store/profile', { method: 'PUT', body: { name: f.name.value, email: f.email.value, phone: f.phone.value, address: f.address.value, password: f.password.value || undefined } });
      state.user.name = r.name; state.user.email = r.email;
      if (r.address && !ck.address) { ck.address = r.address; try { localStorage.setItem('vh_ship_addr', r.address); } catch (_) {} }
      m.close(); toast(r.changed.length ? t('Contact details saved') : t('No changes'), 'ok'); render();
    } catch (x) { err.textContent = t(x.message); err.classList.remove('hidden'); }
    finally { busy = false; btn.disabled = false; }
  };
  f.addEventListener('submit', save);
  m.el.querySelector('[data-savepf]').addEventListener('click', save);
  setTimeout(() => f.name.focus(), 30);
}
const Account = {
  title: 'My account',
  async render() {
    if (isStaff()) return html`<section class="section"><div class="empty"><div class="serif">You’re signed in as staff</div><p><a class="btn" href="#/staff">Open the staff portal</a></p></div></section>`;
    const soft = (p, d) => GET(p).catch(e => { console.warn(p, e); return d; });
    const [orders, inq, cards, me] = await Promise.all([GET('/api/store/orders'), soft('/api/store/inquiries', []), soft('/api/store/cards', []), soft('/api/store/profile', null)]);
    Account._orders = orders;
    const prof = me || { name: state.user.name, email: state.user.email, phone: '', address: '' };
    const steps = o => {
      if (o.status === 'Cancelled') return html`<div class="timeline"><div class="step done">Placed<small>${date(o.order_date)}</small></div><div class="step cancel done">Cancelled<small>${date(o.cancelled_date)}</small></div></div>`;
      const st = ['Order Placed', 'Fulfilled', 'Closed'], idx = st.indexOf(o.status);
      const lab = o.fulfillment === 'delivery' ? ['Order placed', 'Out for delivery', 'Delivered'] : ['Order placed', 'Ready for pickup', 'Picked up'];
      const dts = [o.order_date, o.fulfilled_date, o.closed_date];
      return html`<div class="timeline">${st.map((x, i) => html`<div class="step ${i <= idx ? 'done' : ''}">${lab[i]}<small>${i <= idx ? date(dts[i]) : ''}</small></div>`)}</div>`;
    };
    const payBadge = o => o.payment_status ? html`<span class="badge ${o.payment_status === 'Paid' ? 'b-green' : o.payment_status === 'Refunded' ? 'b-wine' : 'b-amber'}">${o.payment_status}</span>` : '';
    return html`<section class="section"><div class="section-head"><div><div class="caps">Welcome back, ${state.user.name.split(' ')[0]}</div><h2>My account</h2></div><button class="btn ghost more" data-logout>${icon('logout')} Sign out</button></div>
      <div class="acct"><div>
      <h3 class="acct-h">My orders</h3>
      ${orders.length ? orders.map(o => html`<div class="card" style="margin-bottom:18px"><div class="card-head"><h3>${o.number}</h3>${badge(o.status)}${payBadge(o)}<span class="muted small">${o.fulfillment === 'delivery' ? html`${icon('truck')} <span>Delivery</span>` : html`<span>${o.channel === 'Online Pickup' ? 'Pickup' : o.channel}</span> · ${o.location_name}`}</span>
        <div class="actions"><button class="btn ghost sm" data-receipt="${o.id}">${icon('print')} Receipt</button>${o.status === 'Order Placed' ? html`<button class="btn danger sm" data-cancel="${o.id}" data-paid="${o.payment_status === 'Paid' ? 1 : ''}">Cancel order</button>` : ''}</div></div>${steps(o)}
        <div class="table-wrap"><table class="t compact"><tbody>${o.lines.map(l => html`<tr><td><div class="cell-item"><span class="thumb">${raw(itemImage(l))}</span><div><b>${l.name}</b><small>${l.qty} × ${money(l.unit_price * (1 - l.discount_pct / 100))}</small></div></div></td>
          <td>${l.backorder_qty > 0 && o.status === 'Order Placed' ? html`<span class="badge b-amber">Backordered ${l.backorder_qty} · est. ${date(l.eta_date)}</span>` : o.status === 'Order Placed' ? html`<span class="badge b-green">Reserved</span>` : ''}${l.returned_qty ? html` <span class="badge b-wine">Returned ${l.returned_qty}</span>` : ''}</td><td class="num">${money(l.qty * l.unit_price * (1 - l.discount_pct / 100))}</td></tr>`)}</tbody>
          <tfoot><tr><td colspan="2"><span>Total incl. tax</span> · ${o.fulfillment === 'delivery' ? html`<span>delivery</span> ${date(o.requested_date)}` : html`<span>pickup</span> ${date(o.requested_date)}`}${o.payment_method ? html` · ${o.payment_method}` : ''}</td><td class="num">${money(o.total)}</td></tr></tfoot></table></div>
          ${o.ship_address ? html`<p class="small muted" style="margin:10px 0 0">${icon('truck')} ${o.ship_address}</p>` : ''}</div>`) : html`<div class="empty"><div class="serif">No orders yet</div><p><a class="btn" href="#/shop">Start shopping</a></p></div>`}
      ${inq.length ? html`<h3 class="acct-h" style="margin-top:40px">My inquiries</h3>${inq.map(q => html`<div class="card flat" style="margin-bottom:10px"><div class="inline">${badge(q.status)}<b class="serif" style="font-size:18px">${q.item_name || 'General question'}</b><span class="muted small">${date(q.date)}</span></div><p style="margin:8px 0">${q.message}</p>${q.response ? html`<p class="note green" style="margin:0">${q.response}</p>` : ''}</div>`)}` : ''}
      </div><aside><div class="card" style="margin-bottom:18px" data-profile><div class="card-head"><h3>Contact details</h3><div class="actions"><button class="btn ghost sm" data-editprof>${icon('edit')} Edit</button></div></div>
        <dl class="spec prof"><dt>Name</dt><dd>${prof.name}</dd><dt>Email</dt><dd>${prof.email}</dd><dt>Phone</dt><dd>${prof.phone || html`<span class="muted">Not added</span>`}</dd><dt>Address</dt><dd>${prof.address || html`<span class="muted">Not added</span>`}</dd></dl>
        <p class="tiny muted" style="margin-top:10px">We use these for order updates and delivery. Your email is also your sign-in.</p></div>
        <div class="card"><div class="card-head"><h3>Payment methods</h3><div class="actions"><button class="btn ghost sm" data-addcard>${icon('plus')} Add card</button></div></div>
        ${cards.length ? html`<div class="saved-cards">${cards.map(c => html`<div class="saved-card">${cardLabel(c)}<button class="icon-btn" data-rmcard="${c.id}" title="Remove card" aria-label="Remove card">${icon('x')}</button></div>`)}</div>` : html`<p class="muted small">No saved cards yet. Add one for faster checkout.</p>`}
        <p class="tiny muted" style="margin-top:12px">Only the card type, last 4 digits and expiry are stored.</p></div></aside></div></section>`;
  },
  after(view) {
    on(view, '[data-cancel]', 'click', async (e, b) => {
      if (!confirm(t(b.dataset.paid ? 'Cancel this order? Your card will be refunded.' : 'Cancel this order?'))) return;
      try { const r = await POST(`/api/store/orders/${b.dataset.cancel}/cancel`, { reason: 'Cancelled by customer online' }); toast(r.payment_status === 'Refunded' ? `${t('Order cancelled')} · ${t('refunded to')} ${r.card_brand} •••• ${r.card_last4}` : t('Order cancelled'), 'ok'); render(); } catch (err) { errToast(err); }
    });
    on(view, '[data-receipt]', 'click', (e, t) => { const o = (Account._orders || []).find(x => x.id === Number(t.dataset.receipt)); if (o) printReceipt(o); });
    on(view, '[data-rmcard]', 'click', async (e, b) => {
      if (!confirm(t('Remove this card from your account?'))) return;
      try { await api(`/api/store/cards/${b.dataset.rmcard}`, { method: 'DELETE' }); toast(t('Card removed'), 'ok'); render(); } catch (err) { errToast(err); }
    });
    const ep = $('[data-editprof]', view);
    if (ep) ep.addEventListener('click', () => editProfile());
    const ac = $('[data-addcard]', view);
    if (ac) ac.addEventListener('click', () => {
      const m = modal({ title: 'Add a card', eyebrow: 'Payment methods', body: cardFormHTML({ holder: state.user.name }), foot: html`<button class="btn ghost" data-close>Cancel</button><button class="btn" data-save>Save card</button>` });
      const cf = wireCardForm(m.el);
      m.el.querySelector('[data-save]').addEventListener('click', async () => {
        try { const { card } = cf.read(); await POST('/api/store/cards', card); m.close(); toast(`${card.brand} •••• ${card.last4} ${t('saved')}`, 'ok'); render(); } catch (err) { toast(err.message, 'error'); }
      });
    });
    const lo = $('[data-logout]', view); if (lo) lo.addEventListener('click', async () => { const { logout } = await import('./core.js'); logout(); });
  },
};

// ---------- login / register ----------
let regMode = false, setupMode = false;
const Login = {
  title: 'Sign in',
  async render() {
    const d = await GET('/api/auth/demo-accounts');
    if (!d.needs_manager) setupMode = false;
    if (setupMode) return html`<div class="login-wrap"><div class="login-art">${raw(loginArt())}</div><div class="login-form"><div class="box">
      <div class="caps" style="color:var(--brass)">First-time setup</div><h1 style="font-size:42px">Create the manager account</h1>
      <p class="small muted">This system has no manager yet. The first account created here becomes the manager; after that, managers add other staff under <b>Settings → Users</b>.</p>
      <form data-setup><label class="field"><span>Full name</span><input name="name" required autocomplete="name"></label>
        <label class="field"><span>Email</span><input name="email" type="email" required autocomplete="username"></label>
        <label class="field"><span>Password (8+ characters)</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label>
        <button class="btn lg block">Create manager account</button></form>
      <p style="margin-top:14px" class="small"><a href="#" data-unsetup style="color:var(--wine)">Back to sign in</a></p></div></div></div>`;
    return html`<div class="login-wrap"><div class="login-art">${raw(loginArt())}</div><div class="login-form"><div class="box">
      <div class="caps" style="color:var(--brass)">${regMode ? 'New client' : 'Welcome'}</div><h1 style="font-size:46px">${regMode ? 'Create an account' : 'Sign in'}</h1>
      <form data-f>${regMode ? html`<label class="field"><span>Full name</span><input name="name" required></label><label class="field"><span>Phone</span><input name="phone"></label>` : ''}
        <label class="field"><span>Email</span><input name="email" type="email" required autocomplete="username"></label><label class="field"><span>Password</span><input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn lg block">${regMode ? 'Create account' : 'Sign in'}</button></form>
      <p style="margin-top:14px" class="small"><a href="#" data-mode style="color:var(--wine)">${regMode ? 'Have an account? Sign in' : 'New here? Create a customer account'}</a></p>
      ${regMode ? '' : html`${d.needs_manager ? html`<div class="note" style="margin-top:16px">No manager account exists yet. <a href="#" data-setupmode style="color:var(--wine)"><b>Create the manager account →</b></a></div>` : ''}
        ${d.staff.length || d.customers.length ? html`<hr><div class="caps muted">One-click demo accounts</div><div class="demo-accts">${d.staff.map(s => html`<button data-demo="${s.email}" data-pw="${d.passwords.staff}"><b>${s.name}</b><span>${s.role}</span></button>`)}
        ${d.customers.slice(0, 2).map(s => html`<button data-demo="${s.email}" data-pw="${d.passwords.customer}"><b>${s.name}</b><span>customer</span></button>`)}</div>
        <p class="tiny muted" style="margin-top:10px">${d.staff.length ? html`Associate password <span class="mono">${d.passwords.staff}</span> · ` : ''}customer password <span class="mono">${d.passwords.customer}</span> · managers sign in with their own account</p>` : ''}`}</div></div></div>`;
  },
  after(view) {
    const f = $('[data-f]', view);
    const sm = $('[data-setupmode]', view); if (sm) sm.addEventListener('click', e => { e.preventDefault(); setupMode = true; render(); });
    const us = $('[data-unsetup]', view); if (us) us.addEventListener('click', e => { e.preventDefault(); setupMode = false; render(); });
    const done = async res => {
      state.user = res.user;
      const { reloadMeta, connectLive } = await import('./core.js');
      await reloadMeta(); connectLive();
      toast(`Welcome, ${res.user.name.split(' ')[0]}`, 'ok');
      const after = sessionStorage.getItem('vh_after_login'); sessionStorage.removeItem('vh_after_login');
      go(after && !after.includes('login') ? after : res.user.role === 'manager' ? '#/staff' : res.user.role === 'associate' ? '#/staff/pos' : '#/account');
    };
    const sf = $('[data-setup]', view);
    if (sf) { sf.addEventListener('submit', async e => { e.preventDefault(); try { const r = await POST('/api/auth/setup', formData(sf)); setupMode = false; done(r); } catch (err) { errToast(err); } }); return; }
    f.addEventListener('submit', async e => { e.preventDefault(); try { done(await POST(regMode ? '/api/auth/register' : '/api/auth/login', formData(f))); } catch (err) { errToast(err); } });
    on(view, '[data-demo]', 'click', async (e, t) => { try { done(await POST('/api/auth/login', { email: t.dataset.demo, password: t.dataset.pw })); } catch (err) { errToast(err); } });
    $('[data-mode]', view).addEventListener('click', e => { e.preventDefault(); regMode = !regMode; render(); });
  },
};

export function registerStore() {
  route(/^#\/?$/, Home, { layout: 'store', nav: '#/' });
  route(/^#\/shop$/, Shop, { layout: 'store', nav: '#/shop' });
  route(/^#\/showrooms$/, Showrooms, { layout: 'store', nav: '#/showrooms' });
  route(/^#\/product\/(\d+)$/, Product, { layout: 'store', nav: '#/shop' });
  route(/^#\/cart$/, Cart, { layout: 'store', nav: '#/cart' });
  route(/^#\/account$/, Account, { layout: 'store', nav: '#/account', roles: ['customer', 'manager', 'associate'] });
  route(/^#\/login$/, Login, { layout: 'store', nav: '#/login' });
}
