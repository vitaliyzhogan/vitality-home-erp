// Core ERP transactions. Every function writes through the same inventory ledger (inv_txns),
// so inventory, cost (weighted average), COGS and financial reports always agree.
import * as db from './db.js';
import * as U from './util.js';
const { bad } = U;

const ts = ctx => (ctx && ctx.ts) || U.nowTs();
const uid = ctx => (ctx && ctx.user && ctx.user.id) || null;

// ---------- reference data ----------
const REASONS = {
  adjust: [
    { code: 'CC-CNT', label: 'Cycle count correction' },
    { code: 'DMG-WH', label: 'Damaged in warehouse / handling' },
    { code: 'DMG-SHW', label: 'Damaged on showroom floor' },
    { code: 'SHR', label: 'Shrinkage / missing' },
    { code: 'FND', label: 'Found stock' },
    { code: 'QC-WO', label: 'Quality hold write-off (unrepairable)' },
    { code: 'RTV', label: 'Returned to vendor' },
    { code: 'SMP', label: 'Moved to design sample library' },
    { code: 'OPEN', label: 'Opening stock (new item)' },
  ],
  return: [
    { code: 'CR-MIND', label: 'Customer changed mind', quality: false },
    { code: 'CR-SIZE', label: 'Wrong size / does not fit space', quality: false },
    { code: 'CR-COLOR', label: 'Color / finish not as expected', quality: false },
    { code: 'CR-WRONG', label: 'Ordered wrong item', quality: false },
    { code: 'QF-DMG', label: 'Quality failure — arrived damaged', quality: true },
    { code: 'QF-DEF', label: 'Quality failure — manufacturing defect', quality: true },
    { code: 'QF-FAB', label: 'Quality failure — fabric flaw / pilling', quality: true },
    { code: 'QF-FIN', label: 'Quality failure — finish flaw', quality: true },
    { code: 'QF-HW', label: 'Quality failure — missing / broken hardware', quality: true },
  ],
  scrap: [
    { code: 'SC-CUT', label: 'Fabric mis-cut / pattern error' },
    { code: 'SC-UPH', label: 'Upholstery defect (tension, wrinkles)' },
    { code: 'SC-DMG', label: 'Component damaged during build' },
    { code: 'SC-FIN', label: 'Finish defect' },
    { code: 'SC-MIS', label: 'Wrong / missing component' },
  ],
  rework: [
    { code: 'RW-STI', label: 'Re-stitch seam' },
    { code: 'RW-TCH', label: 'Finish touch-up' },
    { code: 'RW-ASM', label: 'Re-assembly / re-pack' },
  ],
};
const reasonLabel = (group, code) => (REASONS[group].find(r => r.code === code) || {}).label || code;
const isQualityReason = code => /^QF-/.test(code || '');

async function setting(key, def) { const v = await db.val('SELECT value FROM settings WHERE key=?', [key]); return v === undefined || v === null ? def : v; }
async function settingNum(key, def) { const v = await setting(key); return v === undefined || v === null || v === '' || isNaN(Number(v)) ? def : Number(v); }

async function nextNumber(prefix, table) {
  const n = await db.val(`SELECT COALESCE(MAX(id),0) FROM ${table}`) || 0;
  return `${prefix}-${10001 + n}`;
}
async function log(ctx, action, detail) {
  await db.insert('activity', { ts: ts(ctx), user_id: uid(ctx), user_name: (ctx && ctx.user && ctx.user.name) || 'System', action, detail });
}

// ---------- lookups ----------
async function getItem(id) { const it = await db.get('SELECT * FROM items WHERE id=?', [id]); if (!it) throw bad('Item not found'); return it; }
async function getLoc(id) { const l = await db.get('SELECT * FROM locations WHERE id=?', [id]); if (!l) throw bad('Location not found'); return l; }
async function qcLocationId() { return await db.val("SELECT id FROM locations WHERE sellable=0 ORDER BY id LIMIT 1"); }
async function warehouseId() { return await db.val("SELECT id FROM locations WHERE kind='Warehouse' ORDER BY id LIMIT 1") || 1; }
async function onHand(itemId, locId) { return await db.val('SELECT qty FROM inventory WHERE item_id=? AND location_id=?', [itemId, locId]) || 0; }
async function totalOnHand(itemId) { return await db.val('SELECT COALESCE(SUM(qty),0) FROM inventory WHERE item_id=?', [itemId]) || 0; }
async function sellableOnHand(itemId) {
  return await db.val('SELECT COALESCE(SUM(i.qty),0) FROM inventory i JOIN locations l ON l.id=i.location_id WHERE l.sellable=1 AND i.item_id=?', [itemId]) || 0;
}
async function committed(itemId, locId, excludeOrderId) {
  const p = { item: Number(itemId), ex: excludeOrderId || -1 };
  let where = '';
  if (locId !== undefined && locId !== null) { where = ' AND o.location_id=@loc'; p.loc = Number(locId); }
  return (await db.val(`SELECT COALESCE(SUM(l.qty),0) FROM so_lines l JOIN sales_orders o ON o.id=l.order_id
    WHERE o.status='Order Placed' AND l.item_id=@item${where} AND o.id<>@ex`, p)) || 0;
}
async function bomOf(parentId) {
  return await db.all('SELECT b.*, i.name, i.sku, i.avg_cost, i.uom, i.lead_time_days FROM boms b JOIN items i ON i.id=b.component_id WHERE b.parent_id=? ORDER BY b.id', [parentId]);
}
async function onOrder(itemId) {
  return await db.val(`SELECT COALESCE(SUM(l.qty_ordered-l.qty_received),0) FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id
    WHERE l.item_id=? AND p.status IN ('Order Sent','Partially Received')`, [itemId]) || 0;
}
async function inProduction(itemId) {
  return await db.val(`SELECT COALESCE(SUM(CASE WHEN status='Planned' THEN qty_planned ELSE qty_started END),0) FROM production_orders
    WHERE item_id=? AND status IN ('Planned','In Progress')`, [itemId]) || 0;
}

// ---------- inventory ledger primitives ----------
async function setQty(itemId, locId, delta) {
  const exists = await db.get('SELECT qty FROM inventory WHERE item_id=? AND location_id=?', [itemId, locId]);
  if (exists) await db.run('UPDATE inventory SET qty=qty+? WHERE item_id=? AND location_id=?', [delta, itemId, locId]);
  else await db.run('INSERT INTO inventory (item_id, location_id, qty) VALUES (?,?,?)', [itemId, locId, delta]);
}
async function postTxn(t, ctx) {
  return await db.insert('inv_txns', {
    ts: ts(ctx), item_id: t.item_id, location_id: t.location_id, qty: t.qty, unit_cost: U.r4(t.unit_cost),
    value: U.r2(t.qty * t.unit_cost), type: t.type, reason_code: t.reason_code || null, ref_type: t.ref_type || null,
    ref_id: t.ref_id || null, user_id: uid(ctx), note: t.note || null,
  });
}
// Remove stock at current weighted-average cost. Returns unit cost used.
async function issueStock(itemId, locId, qty, type, opts = {}, ctx) {
  const item = await getItem(itemId);
  const have = await onHand(itemId, locId);
  if (have + 1e-9 < qty && !opts.allowNegative) {
    throw bad(`Insufficient stock for ${item.name} (${item.sku}) at ${(await getLoc(locId)).name}: on hand ${have}, need ${qty}`);
  }
  await setQty(itemId, locId, -qty);
  await postTxn({ item_id: itemId, location_id: locId, qty: -qty, unit_cost: item.avg_cost, type, ...opts }, ctx);
  return item.avg_cost;
}
// Add stock at a given unit cost and roll the weighted-average cost.
async function receiveStock(itemId, locId, qty, unitCost, type, opts = {}, ctx) {
  const item = await getItem(itemId);
  const tot = Math.max(0, await totalOnHand(itemId));
  const newAvg = tot + qty > 0 ? (tot * item.avg_cost + qty * unitCost) / (tot + qty) : unitCost;
  await db.run('UPDATE items SET avg_cost=? WHERE id=?', [U.r4(newAvg), itemId]);
  await setQty(itemId, locId, qty);
  await postTxn({ item_id: itemId, location_id: locId, qty, unit_cost: unitCost, type, ...opts }, ctx);
}

async function transfer(p, ctx) {
  const qty = Number(p.qty);
  if (!(qty > 0)) throw bad('Transfer quantity must be positive');
  if (Number(p.from_id) === Number(p.to_id)) throw bad('Choose two different locations');
  return await db.tx(async () => {
    const item = await getItem(p.item_id);
    const from = await getLoc(p.from_id), to = await getLoc(p.to_id);
    const cost = await issueStock(item.id, from.id, qty, 'transfer_out', { ref_type: 'transfer', note: p.note || `To ${to.name}` }, ctx);
    await setQty(item.id, to.id, qty);
    await postTxn({ item_id: item.id, location_id: to.id, qty, unit_cost: cost, type: 'transfer_in', ref_type: 'transfer', note: p.note || `From ${from.name}` }, ctx);
    await log(ctx, 'Transfer', `${qty} × ${item.name}: ${from.name} → ${to.name}`);
    return { ok: true };
  });
}

async function adjust(p, ctx) {
  return await db.tx(async () => {
    const item = await getItem(p.item_id); const loc = await getLoc(p.location_id);
    if (!p.reason_code) throw bad('A reason code is required for every adjustment');
    const have = await onHand(item.id, loc.id);
    const delta = p.mode === 'count' ? Number(p.qty) - have : Number(p.qty);
    if (p.mode === 'count' && !(Number(p.qty) >= 0)) throw bad('Counted quantity must be 0 or more');
    if (!delta) return { ok: true, delta: 0, message: 'Count matches system — no adjustment needed' };
    if (delta < 0) await issueStock(item.id, loc.id, -delta, 'adjust', { reason_code: p.reason_code, note: p.note, ref_type: p.mode === 'count' ? 'cycle_count' : 'adjustment' }, ctx);
    else { await setQty(item.id, loc.id, delta); await postTxn({ item_id: item.id, location_id: loc.id, qty: delta, unit_cost: item.avg_cost, type: 'adjust', reason_code: p.reason_code, note: p.note, ref_type: p.mode === 'count' ? 'cycle_count' : 'adjustment' }, ctx); }
    await log(ctx, 'Inventory adjustment', `${delta > 0 ? '+' : ''}${delta} × ${item.name} at ${loc.name} (${reasonLabel('adjust', p.reason_code)})`);
    return { ok: true, delta, value: U.r2(delta * item.avg_cost) };
  });
}

// ---------- availability & ETA ----------
async function buildableAt(parentId, locId) {
  const bom = await bomOf(parentId);
  if (!bom.length) return 0;
  const caps = [];
  for (const c of bom) caps.push(Math.floor((await onHand(c.component_id, locId)) / c.qty_per));
  return Math.min(...caps);
}
async function etaFor(itemId, qtyNeeded, fromDate) {
  const item = await getItem(itemId);
  const base = fromDate || U.today();
  const bom = await bomOf(itemId);
  if (bom.length) {
    let latest = base, src = 'Built in our workroom';
    for (const c of bom) {
      const need = c.qty_per * qtyNeeded;
      if (await sellableOnHand(c.component_id) >= need) continue;
      const e = await etaFor(c.component_id, need - await sellableOnHand(c.component_id), base);
      if (e.date > latest) { latest = e.date; src = `Awaiting ${c.name}`; }
    }
    return { date: U.addDays(latest, item.lead_time_days || 3), source: src };
  }
  const elsewhere = await sellableOnHand(itemId) - await committed(itemId);
  if (elsewhere >= qtyNeeded) return { date: U.addDays(base, await settingNum('transfer_days', 2)), source: 'Transfer from another location' };
  const pos = await db.all(`SELECT p.number, p.expected_date, l.qty_ordered-l.qty_received AS rem FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id
    WHERE l.item_id=? AND p.status IN ('Order Sent','Partially Received') ORDER BY p.expected_date`, [itemId]);
  let cum = Math.max(0, elsewhere);
  for (const p of pos) {
    cum += p.rem;
    if (cum >= qtyNeeded) {
      const d = p.expected_date < base ? U.addDays(base, 2) : p.expected_date;
      return { date: d, source: `Incoming on ${p.number}` };
    }
  }
  return { date: U.addDays(base, item.lead_time_days || 14), source: 'Supplier lead time (new order)' };
}

// ---------- sales ----------
async function walkInId() { return await db.val("SELECT id FROM customers WHERE kind='Walk-in' ORDER BY id LIMIT 1"); }

async function createSalesOrder(p, ctx) {
  return await db.tx(async () => {
    const lines = (p.lines || []).filter(l => Number(l.qty) > 0);
    if (!lines.length) throw bad('Add at least one item');
    const loc = await getLoc(p.location_id);
    if (!loc.sellable) throw bad('Orders must be placed at a sellable location');
    const customerId = p.customer_id || await walkInId();
    const cust = await db.get('SELECT * FROM customers WHERE id=?', [customerId]);
    if (!cust) throw bad('Customer not found');
    const channel = p.channel || 'Sales Order';
    const taxRate = p.tax_exempt ? 0 : await settingNum('tax_rate', 7.45) / 100;
    const tradePct = cust.kind === 'Trade' ? await settingNum('trade_discount_pct', 15) : 0;
    let subtotal = 0, discount = 0;
    const priced = [];
    for (const l of lines) {
      const item = await getItem(l.item_id);
      if (!item.sellable) throw bad(`${item.name} is a component and is not sold individually`);
      const unit = l.unit_price !== undefined && l.unit_price !== null && l.unit_price !== '' ? Number(l.unit_price) : item.price;
      const disc = l.discount_pct !== undefined && l.discount_pct !== null && l.discount_pct !== '' ? Number(l.discount_pct)
        : (p.discount_pct ? Number(p.discount_pct) : tradePct);
      if (disc < 0 || disc > 100) throw bad('Discount must be between 0 and 100%');
      const q = Number(l.qty);
      subtotal += q * unit; discount += q * unit * disc / 100;
      priced.push({ item, qty: q, unit_price: unit, discount_pct: disc });
    }
    // custom whole-sale discount in dollars: spread across every line as the same percentage
    const amt = p.discount_amount !== undefined && p.discount_amount !== null && p.discount_amount !== '' ? Number(p.discount_amount) : 0;
    if (!(amt >= 0)) throw bad('Discount amount must be 0 or more');
    if (amt > 0) {
      if (amt > subtotal + 0.005) throw bad(`Discount can't be more than the subtotal (${U.r2(subtotal).toFixed(2)})`);
      const pct = Math.round(amt / subtotal * 100 * 1e6) / 1e6;
      discount = 0;
      for (const l of priced) { l.discount_pct = pct; discount += l.qty * l.unit_price * pct / 100; }
    }
    subtotal = U.r2(subtotal); discount = amt > 0 ? U.r2(amt) : U.r2(discount);
    const reason = String(p.discount_reason || '').trim().slice(0, 80);
    if (reason && discount > 0) p.notes = [p.notes, `Discount ${U.r2(discount).toFixed(2)} — ${reason}`].filter(Boolean).join(' · ');
    const tax = U.r2((subtotal - discount) * taxRate);
    const orderDate = ts(ctx);
    const id = await db.insert('sales_orders', {
      number: await nextNumber(channel === 'POS' ? 'POS' : 'SO', 'sales_orders'), customer_id: customerId, location_id: loc.id,
      channel, status: 'Order Placed', order_date: orderDate, requested_date: p.requested_date || U.dateOf(orderDate),
      subtotal, discount, tax, total: U.r2(subtotal - discount + tax), tax_rate: taxRate,
      payment_method: p.payment_method || null, created_by: uid(ctx), notes: p.notes || null,
      fulfillment: p.fulfillment || null, ship_address: p.ship_address || null, payment_status: p.payment_status || null,
      card_brand: p.card_brand || null, card_last4: p.card_last4 || null,
    });
    // reserve / backorder logic (per item, at the order's location)
    const need = {};
    for (const l of priced) need[l.item.id] = (need[l.item.id] || 0) + l.qty;
    const shortByItem = {};
    for (const [itemId, q] of Object.entries(need)) {
      const item = await getItem(itemId);
      let avail = await onHand(itemId, loc.id) - await committed(itemId, loc.id, id);
      if ((await bomOf(itemId)).length) avail += await buildableAt(itemId, loc.id);
      shortByItem[itemId] = Math.max(0, q - Math.max(0, avail));
      if (p.fulfill && shortByItem[itemId] > 0) {
        const other = await db.all(`SELECT l.name, i.qty FROM inventory i JOIN locations l ON l.id=i.location_id WHERE i.item_id=? AND l.sellable=1 AND l.id<>? AND i.qty>0`, [itemId, loc.id]);
        throw bad(`Only ${Math.max(0, avail)} × ${item.name} available at ${loc.name}.` + (other.length ? ` Stock elsewhere: ${other.map(o => `${o.name} (${o.qty})`).join(', ')} — transfer it first or place a sales order.` : ''));
      }
    }
    for (const l of priced) {
      const short = Math.min(l.qty, shortByItem[l.item.id] || 0);
      shortByItem[l.item.id] -= short;
      const eta = short > 0 ? await etaFor(l.item.id, short) : null;
      await db.insert('so_lines', {
        order_id: id, item_id: l.item.id, qty: l.qty, unit_price: l.unit_price, discount_pct: l.discount_pct,
        backorder_qty: short, eta_date: eta ? eta.date : null,
      });
    }
    await log(ctx, channel === 'POS' ? 'POS sale' : 'Order placed', `${await db.val('SELECT number FROM sales_orders WHERE id=?', [id])} · ${cust.name} · $${U.r2(subtotal - discount + tax).toFixed(2)}`);
    if (p.fulfill) { await fulfillOrder(id, ctx); await closeOrder(id, ctx, true); }
    return await getOrder(id);
  });
}

async function getOrder(id) {
  const o = await db.get(`SELECT o.*, c.name AS customer_name, c.email AS customer_email, c.kind AS customer_kind, l.name AS location_name
    FROM sales_orders o LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN locations l ON l.id=o.location_id WHERE o.id=?`, [id]);
  if (!o) throw bad('Order not found');
  o.lines = await db.all(`SELECT l.*, i.name, i.sku, i.barcode, i.art, i.image, i.kind FROM so_lines l JOIN items i ON i.id=l.item_id WHERE l.order_id=? ORDER BY l.id`, [id]);
  o.returns = await db.all('SELECT * FROM returns WHERE order_id=? ORDER BY id', [id]);
  return o;
}

async function assembleToOrder(itemId, locId, qty, orderNumber, ctx) {
  const id = (await createProductionOrder({ item_id: itemId, location_id: locId, qty_planned: qty, due_date: U.dateOf(ts(ctx)), notes: `Assemble-to-order for ${orderNumber}`, kind: 'ATO' }, ctx)).id;
  await startProductionOrder(id, { qty_started: qty }, ctx);
  await completeProductionOrder(id, { qty_good: qty, qty_scrapped: 0, qty_reworked: 0 }, ctx);
  return id;
}

async function fulfillOrder(id, ctx) {
  return await db.tx(async () => {
    const o = await getOrder(id);
    if (o.status !== 'Order Placed') throw bad(`Order ${o.number} is ${o.status}; only placed orders can be fulfilled`);
    const need = {};
    for (const l of o.lines) need[l.item_id] = (need[l.item_id] || 0) + l.qty;
    for (const [itemId, q] of Object.entries(need)) {
      const have = await onHand(itemId, o.location_id);
      if (have >= q) continue;
      if ((await bomOf(itemId)).length && await buildableAt(itemId, o.location_id) >= q - have) {
        await assembleToOrder(Number(itemId), o.location_id, q - have, o.number, ctx);
      } else {
        const item = await getItem(itemId);
        throw bad(`Cannot fulfill ${o.number}: ${item.name} has ${have} on hand at ${o.location_name}, needs ${q}. Receive, transfer or build stock first.`);
      }
    }
    let cogs = 0;
    for (const l of o.lines) {
      const cost = await issueStock(l.item_id, o.location_id, l.qty, 'sale', { ref_type: 'sales_order', ref_id: o.id }, ctx);
      await db.run('UPDATE so_lines SET unit_cost=?, backorder_qty=0 WHERE id=?', [cost, l.id]);
      cogs += cost * l.qty;
    }
    await db.update('sales_orders', o.id, { status: 'Fulfilled', fulfilled_date: ts(ctx), cogs: U.r2(cogs) });
    if (o.channel !== 'POS' && o.channel !== 'Exchange') await log(ctx, 'Order fulfilled', `${o.number} · ${o.customer_name}`);
    return await getOrder(id);
  });
}
async function closeOrder(id, ctx, silent) {
  const o = await getOrder(id);
  if (o.status !== 'Fulfilled') throw bad('Only fulfilled orders can be closed');
  await db.update('sales_orders', id, { status: 'Closed', closed_date: ts(ctx), payment_method: o.payment_method || 'Card', payment_status: o.payment_status ? 'Paid' : null });
  if (!silent) await log(ctx, 'Order closed', `${o.number} picked up & paid`);
  return await getOrder(id);
}
async function cancelOrder(id, reason, ctx) {
  const o = await getOrder(id);
  if (o.status !== 'Order Placed') throw bad(`${o.number} is ${o.status}. Fulfilled orders are reversed with a return instead.`);
  await db.update('sales_orders', id, { status: 'Cancelled', cancelled_date: ts(ctx), cancel_reason: reason || 'Cancelled', payment_status: o.payment_status === 'Paid' ? 'Refunded' : o.payment_status ? 'Not charged' : null });
  await log(ctx, 'Order cancelled', `${o.number} · ${reason || ''}`);
  return await getOrder(id);
}

// ---------- returns & exchanges ----------
async function processReturn(p, ctx) {
  return await db.tx(async () => {
    const o = await getOrder(p.order_id);
    if (!['Fulfilled', 'Closed'].includes(o.status)) throw bad('Only fulfilled or closed orders can be returned');
    const kind = p.kind === 'Exchange' ? 'Exchange' : 'Return';
    const restockLoc = await getLoc(p.location_id || o.location_id);
    if (!restockLoc.sellable) throw bad('Choose a sellable location to restock good items');
    const qcLoc = await qcLocationId();
    const lines = (p.lines || []).filter(l => Number(l.qty) > 0);
    if (!lines.length) throw bad('Select at least one item to return');
    let refund = 0, cogsRev = 0;
    const retId = await db.insert('returns', {
      number: await nextNumber('RMA', 'returns'), kind, order_id: o.id, customer_id: o.customer_id, location_id: restockLoc.id,
      date: ts(ctx), reason_code: p.reason_code || lines[0].reason_code, refund: 0, tax_refund: 0, cogs_reversed: 0,
      notes: p.notes || null, user_id: uid(ctx),
    });
    for (const l of lines) {
      const sol = o.lines.find(x => x.id === Number(l.so_line_id));
      if (!sol) throw bad('Return line does not belong to this order');
      const q = Number(l.qty);
      if (q > sol.qty - sol.returned_qty + 1e-9) throw bad(`Only ${sol.qty - sol.returned_qty} × ${sol.name} remain returnable`);
      const reason = l.reason_code || p.reason_code;
      if (!reason) throw bad('Every returned item needs a reason code');
      const disposition = l.disposition || (isQualityReason(reason) ? 'Quality Hold' : 'Restock');
      const loc = disposition === 'Quality Hold' ? qcLoc : restockLoc.id;
      const net = sol.unit_price * (1 - sol.discount_pct / 100);
      refund += q * net; cogsRev += q * sol.unit_cost;
      await receiveStock(sol.item_id, loc, q, sol.unit_cost, 'return', { reason_code: reason, ref_type: 'return', ref_id: retId, note: `${kind} on ${o.number} → ${disposition}` }, ctx);
      await db.run('UPDATE so_lines SET returned_qty=returned_qty+? WHERE id=?', [q, sol.id]);
      await db.insert('return_lines', { return_id: retId, so_line_id: sol.id, item_id: sol.item_id, qty: q, unit_price: U.r2(net), unit_cost: sol.unit_cost, disposition, reason_code: reason, location_id: loc });
    }
    refund = U.r2(refund);
    const taxRefund = U.r2(refund * o.tax_rate);
    const upd = { refund, tax_refund: taxRefund, cogs_reversed: U.r2(cogsRev), amount_due: U.r2(-(refund + taxRefund)) };
    if (kind === 'Exchange') {
      const newLines = (p.new_lines || []).filter(l => Number(l.qty) > 0);
      if (!newLines.length) throw bad('An exchange needs at least one replacement item');
      const ex = await createSalesOrder({
        customer_id: o.customer_id, location_id: restockLoc.id, channel: 'Exchange', lines: newLines.map(l => ({ ...l, discount_pct: l.discount_pct ?? (o.lines[0] ? o.lines[0].discount_pct : 0) })),
        fulfill: true, payment_method: 'Exchange credit', notes: `Exchange for ${o.number}`,
      }, ctx);
      upd.exchange_order_id = ex.id;
      upd.amount_due = U.r2(ex.total - (refund + taxRefund));
    }
    await db.update('returns', retId, upd);
    await log(ctx, kind === 'Exchange' ? 'Exchange processed' : 'Return processed', `${await db.val('SELECT number FROM returns WHERE id=?', [retId])} on ${o.number} · refund $${refund.toFixed(2)}`);
    return await getReturn(retId);
  });
}
async function getReturn(id) {
  const r = await db.get(`SELECT r.*, c.name AS customer_name, o.number AS order_number, x.number AS exchange_number, x.total AS exchange_total
    FROM returns r LEFT JOIN customers c ON c.id=r.customer_id LEFT JOIN sales_orders o ON o.id=r.order_id LEFT JOIN sales_orders x ON x.id=r.exchange_order_id WHERE r.id=?`, [id]);
  r.lines = await db.all('SELECT rl.*, i.name, i.sku, l.name AS location_name FROM return_lines rl JOIN items i ON i.id=rl.item_id LEFT JOIN locations l ON l.id=rl.location_id WHERE return_id=?', [id]);
  return r;
}

// ---------- purchasing ----------
async function createPO(p, ctx) {
  return await db.tx(async () => {
    const sup = await db.get('SELECT * FROM suppliers WHERE id=?', [p.supplier_id]);
    if (!sup) throw bad('Supplier not found');
    const lines = (p.lines || []).filter(l => Number(l.qty) > 0);
    if (!lines.length) throw bad('Add at least one line');
    const loc = await getLoc(p.location_id || await warehouseId());
    const orderDate = U.dateOf(ts(ctx));
    const send = p.send !== false;
    let total = 0;
    const id = await db.insert('purchase_orders', {
      number: await nextNumber('PO', 'purchase_orders'), supplier_id: sup.id, location_id: loc.id, status: send ? 'Order Sent' : 'Draft',
      order_date: orderDate, expected_date: U.addDays(orderDate, sup.lead_time_days), quoted_lead_days: sup.lead_time_days,
      terms_days: sup.payment_terms_days, total: 0, source: p.source || 'Manual', notes: p.notes || null, created_by: uid(ctx),
    });
    for (const l of lines) {
      const item = await getItem(l.item_id);
      const cost = l.unit_cost !== undefined && l.unit_cost !== '' && l.unit_cost !== null ? Number(l.unit_cost) : item.avg_cost;
      total += cost * Number(l.qty);
      await db.insert('po_lines', { po_id: id, item_id: item.id, qty_ordered: Number(l.qty), unit_cost: cost });
    }
    await db.update('purchase_orders', id, { total: U.r2(total) });
    await log(ctx, send ? 'PO sent' : 'PO drafted', `${await db.val('SELECT number FROM purchase_orders WHERE id=?', [id])} · ${sup.name} · $${U.r2(total).toFixed(2)}`);
    return await getPO(id);
  });
}
async function sendPO(id, ctx) {
  const po = await getPO(id);
  if (po.status !== 'Draft') throw bad('Only draft POs can be sent');
  const d = U.dateOf(ts(ctx));
  await db.update('purchase_orders', id, { status: 'Order Sent', order_date: d, expected_date: U.addDays(d, po.quoted_lead_days) });
  await log(ctx, 'PO sent', `${po.number} · ${po.supplier_name}`);
  return await getPO(id);
}
async function getPO(id) {
  const po = await db.get(`SELECT p.*, s.name AS supplier_name, s.email AS supplier_email, s.contact_name, s.terms_label, l.name AS location_name
    FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id LEFT JOIN locations l ON l.id=p.location_id WHERE p.id=?`, [id]);
  if (!po) throw bad('PO not found');
  po.lines = await db.all('SELECT l.*, i.name, i.sku, i.barcode, i.uom FROM po_lines l JOIN items i ON i.id=l.item_id WHERE po_id=? ORDER BY l.id', [id]);
  po.receipts = await db.all('SELECT r.*, i.name, i.sku, l.name AS location_name FROM po_receipts r JOIN items i ON i.id=r.item_id LEFT JOIN locations l ON l.id=r.location_id WHERE po_id=? ORDER BY r.id', [id]);
  po.payments = await db.all('SELECT * FROM supplier_payments WHERE po_id=? ORDER BY id', [id]);
  po.received_value = U.r2(po.lines.reduce((s, l) => s + l.qty_received * l.unit_cost, 0));
  po.balance = U.r2(po.received_value - po.paid_amount);
  const delivered = po.receipts.length ? po.receipts[po.receipts.length - 1].date : null;
  po.days_late = po.received_date ? U.daysBetween(po.expected_date, po.received_date)
    : (['Order Sent', 'Partially Received'].includes(po.status) ? Math.max(0, U.daysBetween(po.expected_date, U.today())) : null);
  po.last_receipt = delivered;
  return po;
}
async function maybeClosePO(id, ctx) {
  const po = await getPO(id);
  if (po.status === 'Received' && po.paid_amount + 0.005 >= po.received_value) {
    await db.update('purchase_orders', id, { status: 'Closed', closed_date: U.dateOf(ts(ctx)) });
  }
}
async function receivePO(id, p, ctx) {
  return await db.tx(async () => {
    const po = await getPO(id);
    if (!['Order Sent', 'Partially Received'].includes(po.status)) throw bad(`${po.number} is ${po.status}; nothing to receive`);
    const loc = await getLoc(p.location_id || po.location_id);
    const date = p.date || U.dateOf(ts(ctx));
    const lines = (p.lines || []).filter(l => Number(l.qty) > 0);
    if (!lines.length) throw bad('Enter a quantity to receive');
    for (const l of lines) {
      const pl = po.lines.find(x => x.id === Number(l.po_line_id));
      if (!pl) throw bad('Line not on this PO');
      const q = Number(l.qty);
      if (q > pl.qty_ordered - pl.qty_received + 1e-9) throw bad(`Cannot receive ${q} × ${pl.name}; only ${pl.qty_ordered - pl.qty_received} outstanding`);
      await receiveStock(pl.item_id, loc.id, q, pl.unit_cost, 'receipt', { ref_type: 'purchase_order', ref_id: po.id, note: po.number }, { ...ctx, ts: ctx && ctx.ts ? ctx.ts : `${date} ${U.nowTs().slice(11)}` });
      await db.run('UPDATE po_lines SET qty_received=qty_received+? WHERE id=?', [q, pl.id]);
      await db.insert('po_receipts', { po_id: po.id, po_line_id: pl.id, item_id: pl.item_id, date, qty: q, location_id: loc.id, unit_cost: pl.unit_cost, user_id: uid(ctx) });
    }
    const after = await getPO(id);
    const complete = after.lines.every(l => l.qty_received + 1e-9 >= l.qty_ordered);
    const upd = { status: complete ? 'Received' : 'Partially Received' };
    if (complete) upd.received_date = date;
    if (!po.due_date) upd.due_date = U.addDays(date, po.terms_days);
    await db.update('purchase_orders', id, upd);
    await log(ctx, 'PO received', `${po.number} · ${lines.reduce((s, l) => s + Number(l.qty), 0)} units into ${loc.name}${complete ? '' : ' (partial)'}`);
    await maybeClosePO(id, ctx);
    return await getPO(id);
  });
}
async function payPO(id, p, ctx) {
  return await db.tx(async () => {
    const po = await getPO(id);
    const amt = U.r2(p.amount !== undefined ? Number(p.amount) : po.balance);
    if (!(amt > 0)) throw bad('Nothing owed on this PO');
    const date = p.date || U.dateOf(ts(ctx));
    await db.insert('supplier_payments', { po_id: id, supplier_id: po.supplier_id, date, amount: amt, user_id: uid(ctx) });
    await db.update('purchase_orders', id, { paid_amount: U.r2(po.paid_amount + amt), paid_date: date });
    await log(ctx, 'Supplier paid', `${po.number} · ${po.supplier_name} · $${amt.toFixed(2)}`);
    await maybeClosePO(id, ctx);
    return await getPO(id);
  });
}
async function closePO(id, ctx) {
  const po = await getPO(id);
  if (!['Received', 'Partially Received', 'Order Sent'].includes(po.status)) throw bad(`${po.number} is ${po.status}`);
  if (po.status === 'Order Sent' && !po.receipts.length) {
    await db.update('purchase_orders', id, { status: 'Cancelled', closed_date: U.dateOf(ts(ctx)) });
    await log(ctx, 'PO cancelled', po.number);
  } else {
    await db.update('purchase_orders', id, { status: 'Closed', closed_date: U.dateOf(ts(ctx)), received_date: po.received_date || po.last_receipt });
    await log(ctx, 'PO closed', `${po.number}${po.status === 'Partially Received' ? ' (short-closed, remaining qty cancelled)' : ''}`);
  }
  return await getPO(id);
}

// ---------- production (work orders / kitting / workroom builds) ----------
async function createProductionOrder(p, ctx) {
  return await db.tx(async () => {
    const item = await getItem(p.item_id);
    if (!(await bomOf(item.id)).length) throw bad(`${item.name} has no bill of materials`);
    const qty = Number(p.qty_planned);
    if (!(qty > 0)) throw bad('Quantity must be positive');
    const loc = await getLoc(p.location_id || await warehouseId());
    const id = await db.insert('production_orders', {
      number: await nextNumber(p.kind === 'ATO' ? 'ATO' : 'WO', 'production_orders'), item_id: item.id, location_id: loc.id, status: 'Planned',
      qty_planned: qty, created_date: ts(ctx), due_date: p.due_date || U.addDays(U.dateOf(ts(ctx)), item.lead_time_days || 3),
      notes: p.notes || null, created_by: uid(ctx),
    });
    if (p.kind !== 'ATO') await log(ctx, 'Work order created', `${await db.val('SELECT number FROM production_orders WHERE id=?', [id])} · ${qty} × ${item.name}`);
    return await getProductionOrder(id);
  });
}
async function getProductionOrder(id) {
  const w = await db.get(`SELECT w.*, i.name AS item_name, i.sku, l.name AS location_name FROM production_orders w JOIN items i ON i.id=w.item_id LEFT JOIN locations l ON l.id=w.location_id WHERE w.id=?`, [id]);
  if (!w) throw bad('Work order not found');
  const qty = w.status === 'Planned' ? w.qty_planned : w.qty_started;
  w.components = [];
  for (const c of await bomOf(w.item_id)) w.components.push({ ...c, required: U.r4(c.qty_per * qty), on_hand: await onHand(c.component_id, w.location_id) });
  w.issues = await db.all(`SELECT t.*, i.name, i.sku FROM inv_txns t JOIN items i ON i.id=t.item_id WHERE ref_type='production' AND ref_id=? ORDER BY t.id`, [id]);
  w.std_unit_cost = U.r2(w.components.reduce((s, c) => s + c.qty_per * c.avg_cost, 0));
  return w;
}
async function startProductionOrder(id, p, ctx) {
  return await db.tx(async () => {
    const w = await getProductionOrder(id);
    if (w.status !== 'Planned') throw bad(`${w.number} is ${w.status}`);
    const qty = Number(p.qty_started || w.qty_planned);
    if (!(qty > 0)) throw bad('Quantity started must be positive');
    const short = w.components.filter(c => c.on_hand + 1e-9 < c.qty_per * qty);
    if (short.length) throw bad(`Not enough components at ${w.location_name}: ${short.map(c => `${c.name} (have ${c.on_hand}, need ${U.r4(c.qty_per * qty)})`).join('; ')}`);
    let cost = 0;
    for (const c of w.components) cost += await issueStock(c.component_id, w.location_id, U.r4(c.qty_per * qty), 'production_issue', { ref_type: 'production', ref_id: w.id, note: `Issued to ${w.number}` }, ctx) * c.qty_per * qty;
    await db.update('production_orders', id, { status: 'In Progress', qty_started: qty, start_time: ts(ctx), component_cost: U.r2(cost) });
    if (!String(w.number).startsWith('ATO')) await log(ctx, 'Work order started', `${w.number} · components issued ($${U.r2(cost).toFixed(2)})`);
    return await getProductionOrder(id);
  });
}
async function completeProductionOrder(id, p, ctx) {
  return await db.tx(async () => {
    const w = await getProductionOrder(id);
    if (w.status !== 'In Progress') throw bad(`${w.number} must be In Progress to complete`);
    const good = Number(p.qty_good), scrap = Number(p.qty_scrapped || 0), rework = Number(p.qty_reworked || 0);
    if (good < 0 || scrap < 0 || rework < 0) throw bad('Quantities cannot be negative');
    if (Math.abs(good + scrap - w.qty_started) > 1e-9) throw bad(`Good (${good}) + scrapped (${scrap}) must equal quantity started (${w.qty_started})`);
    if (rework > good) throw bad('Reworked units are counted within the good units, so rework cannot exceed good');
    if (scrap > 0 && !p.scrap_reason) throw bad('Scrapped units need a scrap reason code');
    if (rework > 0 && !p.rework_reason) throw bad('Reworked units need a rework reason code');
    const unitCost = w.component_cost / w.qty_started; // rolled up from actual components issued
    if (good > 0) await receiveStock(w.item_id, w.location_id, good, unitCost, 'production_receipt', { ref_type: 'production', ref_id: w.id, note: `Completed ${w.number}` }, ctx);
    await db.update('production_orders', id, {
      status: 'Completed', qty_good: good, qty_scrapped: scrap, qty_reworked: rework, scrap_reason: scrap ? p.scrap_reason : null,
      rework_reason: rework ? p.rework_reason : null, finish_time: ts(ctx), unit_cost: U.r4(unitCost), scrap_cost: U.r2(unitCost * scrap),
    });
    if (!String(w.number).startsWith('ATO')) await log(ctx, 'Work order completed', `${w.number} · ${good} good, ${scrap} scrapped`);
    return await getProductionOrder(id);
  });
}
async function cancelProductionOrder(id, ctx) {
  const w = await getProductionOrder(id);
  if (w.status !== 'Planned') throw bad('Only planned work orders can be cancelled (started orders must be completed with scrap)');
  await db.update('production_orders', id, { status: 'Cancelled' });
  await log(ctx, 'Work order cancelled', w.number);
  return await getProductionOrder(id);
}

// ---------- master data ----------
const CAT_PREFIX = {
  Sofas: 'SOF', Sectionals: 'SEC', Chairs: 'CHR', Tables: 'TBL', 'Side Tables': 'TBL', Nightstands: 'NST', Dressers: 'DRS', Beds: 'BED',
  Cabinets: 'CAB', Bookshelves: 'BKS', Benches: 'BEN', Lighting: 'LGT', Rugs: 'RUG', 'Wall Art': 'ART', Mirrors: 'MIR',
  Baskets: 'BSK', Books: 'BOK', Decor: 'DEC', Textiles: 'TXT', Window: 'WIN', 'Styling Kits': 'KIT', Components: 'CMP',
};
async function nextSku(category) {
  const pfx = CAT_PREFIX[category] || 'GEN';
  const skus = await db.all(`SELECT sku FROM items WHERE sku LIKE 'VH-${pfx}-%'`);
  const max = Math.max(0, ...skus.map(r => parseInt(r.sku.slice(7), 10) || 0));
  return `VH-${pfx}-${Math.max(max + 1, 100 + 1)}`;
}
// SKU: letters, digits and dashes; barcode: 8–14 digits (UPC-A / EAN). Both must be unique.
function cleanSku(v) {
  const sku = String(v).trim().toUpperCase().replace(/\s+/g, '-');
  if (!/^[A-Z0-9][A-Z0-9-]{1,31}$/.test(sku)) throw bad('SKU can use letters, numbers and dashes (2–32 characters)');
  return sku;
}
function cleanBarcode(v) {
  const code = String(v).trim().replace(/\s+/g, '');
  if (!/^\d{8,14}$/.test(code)) throw bad('Barcode must be 8–14 digits');
  return code;
}
async function createItem(p, ctx) {
  return await db.tx(async () => {
    if (!p.name || !String(p.name).trim()) throw bad('Item name is required');
    const category = p.category || 'Decor';
    const seq = (await db.val('SELECT COALESCE(MAX(id),0) FROM items') || 0) + 1;
    const sku = p.sku && String(p.sku).trim() ? cleanSku(p.sku) : await nextSku(category);
    if (await db.val('SELECT id FROM items WHERE upper(sku)=?', [sku])) throw bad(`SKU ${sku} already exists`);
    if (p.cost !== undefined && p.cost !== '' && !(Number(p.cost) >= 0)) throw bad('Unit cost must be 0 or more');
    if (p.price !== undefined && p.price !== '' && p.price !== null && !(Number(p.price) >= 0)) throw bad('Price must be 0 or more');
    if (p.barcode && String(p.barcode).trim()) { p.barcode = cleanBarcode(p.barcode); if (await db.val('SELECT id FROM items WHERE barcode=?', [p.barcode])) throw bad(`Barcode ${p.barcode} is already used by another item`); }
    let barcode = p.barcode && String(p.barcode).trim() ? String(p.barcode).trim() : U.makeUpc(seq);
    while (await db.val('SELECT id FROM items WHERE barcode=?', [barcode])) barcode = U.makeUpc(seq + Math.floor(Math.random() * 90000));
    const sup = p.supplier_id ? await db.get('SELECT * FROM suppliers WHERE id=?', [p.supplier_id]) : null;
    const cost = Number(p.cost || 0);
    const id = await db.insert('items', {
      sku, barcode, name: p.name, category, kind: p.kind || 'merchandise', sellable: p.sellable === false ? 0 : 1,
      description: p.description || null, supplier_id: sup ? sup.id : null, avg_cost: cost,
      price: Number(p.price || U.r2(cost * await settingNum('default_markup', 2.4))), reorder_point: Number(p.reorder_point || 0),
      safety_stock: Number(p.safety_stock || 0), lead_time_days: Number(p.lead_time_days || (sup ? sup.lead_time_days : 14)),
      uom: p.uom || 'ea', dimensions: p.dimensions || null, finish: p.finish || null, fabric: p.fabric || null,
      image: p.image || null, art: p.art || artFor(category), source_url: p.source_url || null, created_via: p.created_via || 'manual',
      active: 1, created_at: ts(ctx),
    });
    for (const l of await db.all('SELECT id FROM locations')) await setQty(id, l.id, 0);
    await log(ctx, 'Item created', `${sku} · ${p.name}`);
    // optional opening stock, posted to the ledger at the unit cost so valuation stays reconciled
    const oq = Number(p.opening_qty || 0);
    if (oq) {
      if (!(oq > 0) || !Number.isInteger(oq)) throw bad('Opening stock must be a whole number');
      const loc = await getLoc(p.opening_location_id);
      await setQty(id, loc.id, oq);
      await postTxn({ item_id: id, location_id: loc.id, qty: oq, unit_cost: cost, type: 'adjust', reason_code: 'OPEN', note: 'Opening stock', ref_type: 'adjustment' }, ctx);
      await log(ctx, 'Inventory adjustment', `+${oq} × ${p.name} at ${loc.name} (Opening stock (new item))`);
    }
    return await db.get('SELECT * FROM items WHERE id=?', [id]);
  });
}
function artFor(category) {
  return ({ Sofas: 'sofa', Sectionals: 'sectional', Chairs: 'chair', Tables: 'coffee-table', 'Side Tables': 'side-table', Nightstands: 'nightstand', Dressers: 'dresser', Beds: 'bed', Cabinets: 'cabinet', Bookshelves: 'bookshelf', Benches: 'bench', Lighting: 'table-lamp', Rugs: 'rug', 'Wall Art': 'art', Mirrors: 'mirror', Baskets: 'basket', Books: 'books', Decor: 'vase', Textiles: 'throw', Window: 'drapery', 'Styling Kits': 'kit', Components: 'hardware' })[category] || 'vase';
}
async function updateItem(id, p, ctx) {
  const cur = await getItem(id);
  const allowed = ['name', 'category', 'description', 'supplier_id', 'price', 'reorder_point', 'safety_stock', 'lead_time_days', 'dimensions', 'finish', 'fabric', 'image', 'active', 'sellable', 'lot_size'];
  const upd = {};
  for (const k of allowed) if (p[k] !== undefined) upd[k] = p[k];
  if (upd.name !== undefined && !String(upd.name).trim()) throw bad('Item name is required');
  if (upd.price !== undefined && !(Number(upd.price) >= 0)) throw bad('Price must be 0 or more');
  // SKU and barcode can be changed; every record links to the item by id, so history stays attached
  if (p.sku !== undefined && String(p.sku).trim() && cleanSku(p.sku) !== cur.sku) {
    const sku = cleanSku(p.sku);
    if (await db.val('SELECT id FROM items WHERE upper(sku)=? AND id<>?', [sku, id])) throw bad(`SKU ${sku} already exists`);
    upd.sku = sku;
  }
  if (p.barcode !== undefined && String(p.barcode).trim() && String(p.barcode).trim() !== cur.barcode) {
    const code = cleanBarcode(p.barcode);
    if (await db.val('SELECT id FROM items WHERE barcode=? AND id<>?', [code, id])) throw bad(`Barcode ${code} is already used by another item`);
    upd.barcode = code;
  }
  if (!Object.keys(upd).length) return cur;
  await db.update('items', id, upd);
  await log(ctx, 'Item updated', upd.sku ? `${cur.sku} → ${upd.sku} · ${Object.keys(upd).join(', ')}` : `${cur.sku} · ${Object.keys(upd).join(', ')}`);
  return await getItem(id);
}
async function saveSupplier(p, ctx) {
  const fields = ['name', 'contact_name', 'email', 'phone', 'address', 'website', 'lead_time_days', 'payment_terms_days', 'terms_label', 'notes', 'active'];
  const o = {};
  for (const k of fields) if (p[k] !== undefined) o[k] = p[k];
  if (o.payment_terms_days !== undefined && !o.terms_label) o.terms_label = `Net ${o.payment_terms_days}`;
  if (p.id) { await db.update('suppliers', p.id, o); await log(ctx, 'Supplier updated', o.name || p.id); return await db.get('SELECT * FROM suppliers WHERE id=?', [p.id]); }
  if (!o.name) throw bad('Supplier name is required');
  o.lead_time_days = Number(o.lead_time_days || 14); o.payment_terms_days = Number(o.payment_terms_days || 30); o.terms_label = o.terms_label || `Net ${o.payment_terms_days}`;
  const id = await db.insert('suppliers', o);
  await log(ctx, 'Supplier added', o.name);
  return await db.get('SELECT * FROM suppliers WHERE id=?', [id]);
}
async function saveCustomer(p, ctx) {
  const fields = ['name', 'email', 'phone', 'address', 'kind', 'notes'];
  const o = {};
  for (const k of fields) if (p[k] !== undefined) o[k] = p[k];
  if (p.id) { await db.update('customers', p.id, o); return await db.get('SELECT * FROM customers WHERE id=?', [p.id]); }
  if (!o.name) throw bad('Customer name is required');
  o.kind = o.kind || 'Retail'; o.created_at = ts(ctx);
  const id = await db.insert('customers', o);
  await log(ctx, 'Customer added', o.name);
  return await db.get('SELECT * FROM customers WHERE id=?', [id]);
}


// ---------- notifications ----------
// audience 'staff' = every manager and associate; 'customer' = one customer's account. Read state is per user.
async function notify(n) {
  return await db.insert('notifications', { ts: U.nowTs(), audience: n.audience, customer_id: n.customer_id || null, kind: n.kind || 'info', title: n.title, body: n.body || null, link: n.link || null });
}
function notifScope(user) {
  return ['manager', 'associate'].includes(user.role) ? { sql: "n.audience='staff'", params: [] } : { sql: "n.audience='customer' AND n.customer_id=?", params: [user.customer_id || -1] };
}
async function listNotifications(user, limit = 60) {
  const sc = notifScope(user);
  const rows = await db.all(`SELECT n.*, CASE WHEN r.user_id IS NULL THEN 0 ELSE 1 END AS is_read FROM notifications n
    LEFT JOIN notification_reads r ON r.notification_id=n.id AND r.user_id=? WHERE ${sc.sql} ORDER BY n.ts DESC, n.id DESC LIMIT ${Number(limit) || 60}`, [user.id, ...sc.params]);
  const unread = await db.val(`SELECT COUNT(*) FROM notifications n WHERE ${sc.sql} AND NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id=n.id AND r.user_id=?)`, [...sc.params, user.id]);
  return { items: rows.map(({ is_read, ...r }) => ({ ...r, read: !!Number(is_read) })), unread: Number(unread) || 0 };
}
async function markNotificationsRead(user, ids) {
  const sc = notifScope(user);
  const rows = ids === 'all'
    ? await db.all(`SELECT n.id FROM notifications n WHERE ${sc.sql} AND NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id=n.id AND r.user_id=?)`, [...sc.params, user.id])
    : await db.all(`SELECT n.id FROM notifications n WHERE ${sc.sql} AND n.id IN (${(ids || []).map(Number).filter(Boolean).join(',') || '0'})`, sc.params);
  for (const r of rows) {
    if (!await db.val('SELECT 1 FROM notification_reads WHERE notification_id=? AND user_id=?', [r.id, user.id])) await db.insert('notification_reads', { notification_id: r.id, user_id: user.id });
  }
  return { ok: true, marked: rows.length };
}
// After stock leaves, flag items that have dropped to or below their reorder point (once per item per week)
async function checkLowStock(itemIds) {
  for (const id of [...new Set(itemIds.map(Number))]) {
    const it = await db.get('SELECT id, sku, name, reorder_point FROM items WHERE id=?', [id]);
    if (!it || !it.reorder_point) continue;
    const oh = await sellableOnHand(id);
    if (oh > it.reorder_point) continue;
    const recent = await db.val("SELECT id FROM notifications WHERE kind='low_stock' AND link=? AND ts>=?", [`#/staff/items?q=${it.sku}`, U.addDays(U.today(), -7)]);
    if (recent) continue;
    await notify({ audience: 'staff', kind: 'low_stock', title: `${it.name} is at its reorder point`, body: `${oh} on hand across sellable locations · reorder point ${it.reorder_point}`, link: `#/staff/items?q=${it.sku}` });
  }
}

// ---------- saved payment cards (tokenized: only brand, last 4 and expiry are ever stored) ----------
const CARD_BRANDS = ['Visa', 'Mastercard', 'American Express', 'Discover'];
function checkCard(c) {
  if (!c || !CARD_BRANDS.includes(c.brand)) throw bad('Card type not accepted');
  if (!/^\d{4}$/.test(String(c.last4 || ''))) throw bad('Card details are incomplete');
  const m = Number(c.exp_month), y = Number(c.exp_year);
  if (!(m >= 1 && m <= 12) || !(y >= 2000 && y <= 2100)) throw bad('Card expiry is invalid');
  const [ty, tm] = U.today().split('-').map(Number);
  if (y < ty || (y === ty && m < tm)) throw bad('This card has expired');
  if (!String(c.holder || '').trim()) throw bad('Name on card is required');
  return { brand: c.brand, last4: String(c.last4), exp_month: m, exp_year: y, holder: String(c.holder).trim().slice(0, 80), token: String(c.token || '').slice(0, 64) || 'tok_' + Math.random().toString(36).slice(2, 14) };
}
async function saveCard(customerId, c) {
  const card = checkCard(c);
  const id = await db.insert('payment_cards', { customer_id: customerId, ...card, created_at: U.nowTs() });
  return await db.get('SELECT id, brand, last4, exp_month, exp_year, holder FROM payment_cards WHERE id=?', [id]);
}
async function listCards(customerId) { return await db.all('SELECT id, brand, last4, exp_month, exp_year, holder FROM payment_cards WHERE customer_id=? ORDER BY id DESC', [customerId]); }

export {
  notify, listNotifications, markNotificationsRead, checkLowStock, checkCard, saveCard, listCards, CARD_BRANDS,
  REASONS, reasonLabel, isQualityReason, setting, settingNum, log, getItem, getLoc, qcLocationId, warehouseId,
  onHand, totalOnHand, sellableOnHand, committed, bomOf, onOrder, inProduction, buildableAt, etaFor,
  setQty, postTxn, issueStock, receiveStock, transfer, adjust,
  createSalesOrder, getOrder, fulfillOrder, closeOrder, cancelOrder, walkInId,
  processReturn, getReturn, createPO, sendPO, getPO, receivePO, payPO, closePO,
  createProductionOrder, getProductionOrder, startProductionOrder, completeProductionOrder, cancelProductionOrder,
  createItem, updateItem, saveSupplier, saveCustomer, nextSku, artFor, CAT_PREFIX,
};
