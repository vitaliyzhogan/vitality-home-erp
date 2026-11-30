import { state, GET, POST, html, raw, money, money0, date, badge, toast, errToast, go, route, saveCart, $, $$, on, formData, isStaff, icon, render, today, addDays, modal, setScanHandler, openScanner } from './core.js';
import { art, itemImage, heroScene, loginArt } from './art.js';

let catalog = null;
async function loadCatalog(force) { if (!catalog || force) catalog = await GET('/api/catalog'); return catalog; }
const availBadge = i => i.available > 0 ? html`<span class="badge b-green">In stock · ${i.available}</span>` : html`<span class="badge b-amber">Made to order</span>`;
const pcard = i => html`<a class="pcard" href="#/product/${i.id}"><div class="img">${raw(itemImage(i))}<span class="avail">${availBadge(i)}</span></div>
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
        <div class="products">${feat.map(pcard)}</div></section>
      <section class="section"><div class="section-head"><div><div class="caps">Browse</div><h2>By room & category</h2></div></div>
        <div class="cats">${cats.map(c => { const it = items.find(i => i.category === c); return html`<a class="cat-tile" href="#/shop?cat=${encodeURIComponent(c)}"><div class="art">${raw(art(it.art))}</div><span>${c}</span></a>`; })}</div></section>
      <section class="section alt"><div class="section-head"><div><div class="caps">Pickup & design consultations</div><h2>Three locations</h2></div></div>${showrooms()}</section>`;
  },
};
function showrooms() {
  const hrs = { SHW: 'Mon–Sat · 10am–7pm', WHS: 'Mon–Sat · 9am–6pm · Pickup dock', STU: 'Tue–Sat · 10am–6pm · By appointment' };
  return html`<div class="showrooms">${(state.meta.locations || []).filter(l => l.sellable).map(l => html`<div><div class="caps muted">${l.kind}</div><h3>${l.name}</h3><div>${l.city}</div><div class="muted small">${hrs[l.code] || ''}</div></div>`)}</div>`;
}
const Showrooms = { title: 'Showrooms', render: () => html`<section class="section"><div class="section-head"><div><div class="caps">Visit us</div><h2>Showrooms & pickup</h2></div></div>${showrooms()}
  <p class="muted" style="margin-top:24px;max-width:640px">Every product page shows live availability at each location. Order online for pickup — we’ll hold your pieces at the location you choose and you can check your order status any time under <a href="#/account" style="color:var(--wine)">My Orders</a>.</p></section>` };

// ---------- shop ----------
const Shop = {
  title: 'Shop',
  async render(view, params) {
    const items = await loadCatalog(true);
    const cats = [...new Set(items.map(i => i.category))];
    const cat = params.cat || '', q = (params.q || '').toLowerCase(), stock = params.stock === '1';
    const list = items.filter(i => (!cat || i.category === cat) && (!q || (i.name + i.sku + i.category).toLowerCase().includes(q)) && (!stock || i.available > 0));
    return html`<section class="section"><div class="section-head"><div><div class="caps">The collection</div><h2>${cat || 'Shop all'}</h2></div>
      <form class="inline more" data-search style="min-width:min(420px,100%)"><input name="q" placeholder="Search pieces…" value="${params.q || ''}"><button class="btn ghost" type="button" data-scan title="Scan a tag in the showroom">${icon('scan')}</button></form></div>
      <div class="chips" style="margin-bottom:30px"><a class="chip ${!cat ? 'active' : ''}" href="#/shop">All</a>${cats.map(c => html`<a class="chip ${cat === c ? 'active' : ''}" href="#/shop?cat=${encodeURIComponent(c)}">${c}</a>`)}
        <label class="chip" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-stock ${stock ? 'checked' : ''}> In stock only</label></div>
      ${list.length ? html`<div class="products">${list.map(pcard)}</div>` : html`<div class="empty"><div class="serif">Nothing matches</div></div>`}</section>`;
  },
  after(view, params) {
    const f = $('[data-search]', view);
    f.addEventListener('submit', e => { e.preventDefault(); const p = new URLSearchParams(params); p.set('q', f.q.value); go(`#/shop?${p}`); });
    $('[data-stock]', view).addEventListener('change', e => { const p = new URLSearchParams(params); e.target.checked ? p.set('stock', '1') : p.delete('stock'); go(`#/shop?${p}`); });
    $('[data-scan]', view).addEventListener('click', () => openScanner({ title: 'Scan a showroom tag' }));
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
          <button class="btn lg" data-add>Add to cart · pickup</button><button class="btn ghost lg" data-inquire>Inquire</button></div>
        <p class="muted small">Questions about fabric, finish or sizing? Send an inquiry and a designer will reply.</p></div></div></section>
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

// ---------- cart ----------
const Cart = {
  title: 'Cart',
  async render() {
    const items = await loadCatalog(true);
    let loc = Number(localStorage.getItem('vh_cart_loc')) || (state.meta.locations.find(l => l.sellable) || {}).id;
    const lines = state.cart.map(l => ({ ...l, live: items.find(i => i.id === l.item_id) })).filter(l => l.live);
    const sub = lines.reduce((s, l) => s + l.qty * l.live.price, 0);
    const tax = sub * state.meta.tax_rate / 100;
    if (!lines.length) return html`<section class="section"><div class="empty"><div class="serif">Your cart is empty</div><p><a class="btn" href="#/shop">Browse the collection</a></p></div></section>`;
    return html`<section class="section"><div class="section-head"><div><div class="caps">Order for pickup</div><h2>Your cart</h2></div></div>
      <div class="grid g-2-1"><div class="card flat"><div class="table-wrap"><table class="t"><thead><tr><th>Piece</th><th>Availability at pickup</th><th class="num">Qty</th><th class="num">Total</th><th></th></tr></thead><tbody>
        ${lines.map((l, idx) => { const a = l.live.availability.find(x => x.location_id === loc) || { available: 0 }; return html`<tr><td><div class="cell-item"><span class="thumb">${raw(itemImage(l.live))}</span><div><b>${l.live.name}</b><small>${money(l.live.price)}</small></div></div></td>
          <td>${a.available >= l.qty ? html`<span class="badge b-green">Ready · ${a.available} here</span>` : html`<span class="badge b-amber">Backorder ${l.qty - Math.max(0, a.available)}</span>`}</td>
          <td class="num"><input type="number" min="0" value="${l.qty}" data-qty="${idx}" style="width:70px" class="input-sm"></td><td class="num">${money(l.qty * l.live.price)}</td><td><button class="icon-btn" data-rm="${idx}">${icon('x')}</button></td></tr>`; })}
        </tbody></table></div></div>
      <div class="card"><h3>Pickup</h3><label class="field"><span>Pickup location</span><select data-loc>${state.meta.locations.filter(l => l.sellable).map(l => html`<option value="${l.id}" ${l.id === loc ? 'selected' : ''}>${l.name}</option>`)}</select></label>
        <label class="field"><span>Preferred pickup date</span><input type="date" data-date value="${addDays(today(), 2)}" min="${today()}"></label>
        <label class="field"><span>Notes</span><textarea data-notes placeholder="Gate code, delivery questions…" style="min-height:60px"></textarea></label>
        <div class="totals"><div><span>Subtotal</span><span>${money(sub)}</span></div><div><span>Est. tax (${state.meta.tax_rate}%)</span><span>${money(tax)}</span></div><div class="grand"><span>Total</span><span>${money(sub + tax)}</span></div></div>
        <p class="muted small">Pay at pickup. Items not in stock at your location are backordered with an estimated date.</p>
        ${state.user ? html`<button class="btn lg block" data-place>Place pickup order</button>` : html`<a class="btn lg block" href="#/login" data-login>Sign in to place order</a>`}</div></div></section>`;
  },
  after(view) {
    on(view, '[data-qty]', 'change', (e, t) => { const i = Number(t.dataset.qty); state.cart[i].qty = Math.max(0, Number(t.value) || 0); state.cart = state.cart.filter(l => l.qty > 0); saveCart(); render(); });
    on(view, '[data-rm]', 'click', (e, t) => { state.cart.splice(Number(t.dataset.rm), 1); saveCart(); render(); });
    const l = $('[data-loc]', view); if (l) l.addEventListener('change', () => { try { localStorage.setItem('vh_cart_loc', l.value); } catch (_) {} render(); });
    const lg = $('[data-login]', view); if (lg) lg.addEventListener('click', () => sessionStorage.setItem('vh_after_login', '#/cart'));
    const p = $('[data-place]', view);
    if (p) p.addEventListener('click', async () => {
      p.disabled = true;
      try {
        const o = await POST('/api/store/orders', { location_id: Number(l.value), requested_date: $('[data-date]', view).value, notes: $('[data-notes]', view).value, lines: state.cart.map(c => ({ item_id: c.item_id, qty: c.qty })), customer_id: isStaff() ? undefined : undefined });
        state.cart = []; saveCart();
        toast(`Order ${o.number} placed — we’ll have it ready at ${o.location_name}.`, 'ok');
        go('#/account');
      } catch (e) { errToast(e); p.disabled = false; }
    });
  },
};

// ---------- account ----------
const Account = {
  title: 'My orders',
  async render() {
    if (isStaff()) return html`<section class="section"><div class="empty"><div class="serif">You’re signed in as staff</div><p><a class="btn" href="#/staff">Open the staff portal</a></p></div></section>`;
    const [orders, inq] = await Promise.all([GET('/api/store/orders'), GET('/api/store/inquiries')]);
    const steps = o => {
      if (o.status === 'Cancelled') return html`<div class="timeline"><div class="step done">Placed<small>${date(o.order_date)}</small></div><div class="step cancel done">Cancelled<small>${date(o.cancelled_date)}</small></div></div>`;
      const st = ['Order Placed', 'Fulfilled', 'Closed'], idx = st.indexOf(o.status);
      const lab = ['Order placed', 'Ready for pickup', 'Picked up'], dts = [o.order_date, o.fulfilled_date, o.closed_date];
      return html`<div class="timeline">${st.map((s, i) => html`<div class="step ${i <= idx ? 'done' : ''}">${lab[i]}<small>${i <= idx ? date(dts[i]) : ''}</small></div>`)}</div>`;
    };
    return html`<section class="section"><div class="section-head"><div><div class="caps">Welcome back, ${state.user.name.split(' ')[0]}</div><h2>My orders</h2></div><button class="btn ghost more" data-logout>Sign out</button></div>
      ${orders.length ? orders.map(o => html`<div class="card" style="margin-bottom:18px"><div class="card-head"><h3>${o.number}</h3>${badge(o.status)}<span class="muted small">${o.channel} · ${o.location_name}</span>
        <div class="actions">${o.status === 'Order Placed' ? html`<button class="btn danger sm" data-cancel="${o.id}">Cancel order</button>` : ''}</div></div>${steps(o)}
        <div class="table-wrap"><table class="t compact"><tbody>${o.lines.map(l => html`<tr><td><div class="cell-item"><span class="thumb">${raw(itemImage(l))}</span><div><b>${l.name}</b><small>${l.qty} × ${money(l.unit_price * (1 - l.discount_pct / 100))}</small></div></div></td>
          <td>${l.backorder_qty > 0 && o.status === 'Order Placed' ? html`<span class="badge b-amber">Backordered ${l.backorder_qty} · est. ${date(l.eta_date)}</span>` : o.status === 'Order Placed' ? html`<span class="badge b-green">Reserved</span>` : ''}${l.returned_qty ? html` <span class="badge b-wine">Returned ${l.returned_qty}</span>` : ''}</td><td class="num">${money(l.qty * l.unit_price * (1 - l.discount_pct / 100))}</td></tr>`)}</tbody>
          <tfoot><tr><td colspan="2">Total incl. tax · pickup ${date(o.requested_date)}</td><td class="num">${money(o.total)}</td></tr></tfoot></table></div></div>`) : html`<div class="empty"><div class="serif">No orders yet</div><p><a class="btn" href="#/shop">Start shopping</a></p></div>`}
      ${inq.length ? html`<h3 style="margin-top:40px">My inquiries</h3>${inq.map(q => html`<div class="card flat" style="margin-bottom:10px"><div class="inline">${badge(q.status)}<b class="serif" style="font-size:18px">${q.item_name || 'General question'}</b><span class="muted small">${date(q.date)}</span></div><p style="margin:8px 0">${q.message}</p>${q.response ? html`<p class="note green" style="margin:0">${q.response}</p>` : ''}</div>`)}` : ''}</section>`;
  },
  after(view) {
    on(view, '[data-cancel]', 'click', async (e, t) => {
      if (!confirm('Cancel this order?')) return;
      try { await POST(`/api/store/orders/${t.dataset.cancel}/cancel`, { reason: 'Cancelled by customer online' }); toast('Order cancelled', 'ok'); render(); } catch (err) { errToast(err); }
    });
    const lo = $('[data-logout]', view); if (lo) lo.addEventListener('click', async () => { const { logout } = await import('./core.js'); logout(); });
  },
};

// ---------- login / register ----------
let regMode = false;
const Login = {
  title: 'Sign in',
  async render() {
    const d = await GET('/api/auth/demo-accounts');
    return html`<div class="login-wrap"><div class="login-art">${raw(loginArt())}</div><div class="login-form"><div class="box">
      <div class="caps" style="color:var(--brass)">${regMode ? 'New client' : 'Welcome'}</div><h1 style="font-size:46px">${regMode ? 'Create an account' : 'Sign in'}</h1>
      <form data-f>${regMode ? html`<label class="field"><span>Full name</span><input name="name" required></label><label class="field"><span>Phone</span><input name="phone"></label>` : ''}
        <label class="field"><span>Email</span><input name="email" type="email" required autocomplete="username"></label><label class="field"><span>Password</span><input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn lg block">${regMode ? 'Create account' : 'Sign in'}</button></form>
      <p style="margin-top:14px" class="small"><a href="#" data-mode style="color:var(--wine)">${regMode ? 'Have an account? Sign in' : 'New here? Create a customer account'}</a></p>
      ${regMode ? '' : html`<hr><div class="caps muted">One-click demo accounts</div><div class="demo-accts">${d.staff.map(s => html`<button data-demo="${s.email}" data-pw="${d.passwords.staff}"><b>${s.name}</b><span>${s.role}</span></button>`)}
        ${d.customers.slice(0, 2).map(s => html`<button data-demo="${s.email}" data-pw="${d.passwords.customer}"><b>${s.name}</b><span>customer</span></button>`)}</div>
        <p class="tiny muted" style="margin-top:10px">Staff password <span class="mono">${d.passwords.staff}</span> · customer password <span class="mono">${d.passwords.customer}</span></p>`}</div></div></div>`;
  },
  after(view) {
    const f = $('[data-f]', view);
    const done = async res => {
      state.user = res.user;
      const { reloadMeta, connectLive } = await import('./core.js');
      await reloadMeta(); connectLive();
      toast(`Welcome, ${res.user.name.split(' ')[0]}`, 'ok');
      const after = sessionStorage.getItem('vh_after_login'); sessionStorage.removeItem('vh_after_login');
      go(after && !after.includes('login') ? after : res.user.role === 'manager' ? '#/staff' : res.user.role === 'associate' ? '#/staff/pos' : '#/account');
    };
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
