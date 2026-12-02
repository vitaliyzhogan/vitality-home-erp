var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all2) => {
  for (var name in all2)
    __defProp(target, name, { get: all2[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server/edge-entry.js
var edge_entry_exports = {};
__export(edge_entry_exports, {
  createApp: () => createApp,
  db: () => db_exports,
  openPg: () => openPg
});
module.exports = __toCommonJS(edge_entry_exports);

// server/app.js
var import_express = __toESM(require("express"), 1);
var import_node_crypto2 = __toESM(require("node:crypto"), 1);
var import_node_buffer2 = require("node:buffer");

// server/db.js
var db_exports = {};
__export(db_exports, {
  all: () => all,
  bind: () => bind,
  get: () => get,
  insert: () => insert,
  kind: () => kind,
  run: () => run,
  saveNow: () => saveNow,
  scheduleSave: () => scheduleSave,
  setBackend: () => setBackend,
  tx: () => tx,
  update: () => update,
  val: () => val
});
var backend = null;
function setBackend(b) {
  backend = b;
}
var kind = () => backend ? backend.kind : null;
var NO_ID = /* @__PURE__ */ new Set(["sessions", "settings", "inventory", "notification_reads"]);
function check(params) {
  if (!params) return;
  for (const v of Object.values(params)) if (v && typeof v.then === "function") throw new Error("Internal error: unawaited value passed to SQL");
}
function bind(params) {
  if (params === void 0) return void 0;
  const fix = (v) => v === void 0 ? null : typeof v === "boolean" ? v ? 1 : 0 : v;
  if (Array.isArray(params)) return params.map(fix);
  const o = {};
  for (const [k, v] of Object.entries(params)) o[k] = fix(v);
  return o;
}
async function all(sql, params) {
  check(params);
  return backend.all(sql, bind(params));
}
async function get(sql, params) {
  return (await all(sql, params))[0];
}
async function val(sql, params) {
  const r = await get(sql, params);
  return r ? Object.values(r)[0] : void 0;
}
async function run(sql, params) {
  check(params);
  return backend.run(sql, bind(params));
}
async function insert(table, obj) {
  const keys = Object.keys(obj);
  const sql = `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map((k) => "@" + k).join(",")})${NO_ID.has(table) ? "" : " RETURNING id"}`;
  const rows = await all(sql, obj);
  return rows[0] ? rows[0].id : void 0;
}
async function update(table, id, obj) {
  const keys = Object.keys(obj);
  if (!keys.length) return;
  await run(`UPDATE ${table} SET ${keys.map((k) => `${k}=@${k}`).join(",")} WHERE id=@__id`, { ...obj, __id: id });
}
function tx(fn) {
  return backend.tx(fn);
}
function scheduleSave() {
  if (backend && backend.scheduleSave) backend.scheduleSave();
}
function saveNow() {
  if (backend && backend.saveNow) backend.saveNow();
}

// server/util.js
var util_exports = {};
__export(util_exports, {
  HttpError: () => HttpError,
  addDays: () => addDays,
  addDaysTs: () => addDaysTs,
  bad: () => bad,
  dateOf: () => dateOf,
  daysBetween: () => daysBetween,
  fmtDate: () => fmtDate,
  fmtTs: () => fmtTs,
  hoursBetween: () => hoursBetween,
  makeUpc: () => makeUpc,
  mean: () => mean,
  mondayOf: () => mondayOf,
  monthKey: () => monthKey,
  nowTs: () => nowTs,
  parseDate: () => parseDate,
  r2: () => r2,
  r4: () => r4,
  stdev: () => stdev,
  today: () => today,
  upcCheck: () => upcCheck,
  zFromServiceLevel: () => zFromServiceLevel
});
var pad = (n) => String(n).padStart(2, "0");
function fmtDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fmtTs(d) {
  return `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function parseDate(s) {
  if (!s) return null;
  if (s instanceof Date) return new Date(s.getTime());
  const [datePart, timePart] = String(s).replace("T", " ").split(" ");
  const [y, m, d] = datePart.split("-").map(Number);
  let hh = 0, mm = 0, ss = 0;
  if (timePart) [hh, mm, ss] = timePart.split(":").map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, ss || 0);
}
var TZ = typeof process !== "undefined" && process.env && process.env.VH_TZ || "America/Denver";
var tzFmt = null;
function nowLocal() {
  try {
    tzFmt = tzFmt || new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const p = Object.fromEntries(tzFmt.formatToParts(/* @__PURE__ */ new Date()).map((x) => [x.type, x.value]));
    return new Date(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  } catch (_) {
    return /* @__PURE__ */ new Date();
  }
}
function today() {
  return fmtDate(nowLocal());
}
function nowTs() {
  return fmtTs(nowLocal());
}
function dateOf(ts2) {
  return String(ts2).slice(0, 10);
}
function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + Math.round(n));
  return fmtDate(d);
}
function addDaysTs(s, n) {
  const d = parseDate(s);
  d.setTime(d.getTime() + n * 864e5);
  return fmtTs(d);
}
function daysBetween(a, b) {
  const da = parseDate(dateOf(a)), db = parseDate(dateOf(b));
  return Math.round((db - da) / 864e5);
}
function hoursBetween(a, b) {
  return (parseDate(b) - parseDate(a)) / 36e5;
}
function mondayOf(s) {
  const d = parseDate(s);
  const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd);
  return fmtDate(d);
}
function monthKey(s) {
  return String(s).slice(0, 7);
}
var r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
var r4 = (n) => Math.round((Number(n) + Number.EPSILON) * 1e4) / 1e4;
function mean(a) {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}
function stdev(a) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}
function zFromServiceLevel(p) {
  p = Math.min(Math.max(Number(p), 0.5), 0.9999);
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let q, r;
  if (p < pl) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= 1 - pl) {
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}
function upcCheck(eleven) {
  const ds = String(eleven).split("").map(Number);
  let odd = 0, even = 0;
  ds.forEach((d, i) => i % 2 === 0 ? odd += d : even += d);
  return String((10 - (odd * 3 + even) % 10) % 10);
}
function makeUpc(seq) {
  const base = "860426" + String(seq).padStart(5, "0");
  return base + upcCheck(base);
}
var HttpError = class extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
};
var bad = (msg) => new HttpError(400, msg);

// server/services.js
var { bad: bad2 } = util_exports;
var ts = (ctx) => ctx && ctx.ts || nowTs();
var uid = (ctx) => ctx && ctx.user && ctx.user.id || null;
var REASONS = {
  adjust: [
    { code: "CC-CNT", label: "Cycle count correction" },
    { code: "DMG-WH", label: "Damaged in warehouse / handling" },
    { code: "DMG-SHW", label: "Damaged on showroom floor" },
    { code: "SHR", label: "Shrinkage / missing" },
    { code: "FND", label: "Found stock" },
    { code: "QC-WO", label: "Quality hold write-off (unrepairable)" },
    { code: "RTV", label: "Returned to vendor" },
    { code: "SMP", label: "Moved to design sample library" },
    { code: "OPEN", label: "Opening stock (new item)" }
  ],
  return: [
    { code: "CR-MIND", label: "Customer changed mind", quality: false },
    { code: "CR-SIZE", label: "Wrong size / does not fit space", quality: false },
    { code: "CR-COLOR", label: "Color / finish not as expected", quality: false },
    { code: "CR-WRONG", label: "Ordered wrong item", quality: false },
    { code: "QF-DMG", label: "Quality failure \u2014 arrived damaged", quality: true },
    { code: "QF-DEF", label: "Quality failure \u2014 manufacturing defect", quality: true },
    { code: "QF-FAB", label: "Quality failure \u2014 fabric flaw / pilling", quality: true },
    { code: "QF-FIN", label: "Quality failure \u2014 finish flaw", quality: true },
    { code: "QF-HW", label: "Quality failure \u2014 missing / broken hardware", quality: true }
  ],
  scrap: [
    { code: "SC-CUT", label: "Fabric mis-cut / pattern error" },
    { code: "SC-UPH", label: "Upholstery defect (tension, wrinkles)" },
    { code: "SC-DMG", label: "Component damaged during build" },
    { code: "SC-FIN", label: "Finish defect" },
    { code: "SC-MIS", label: "Wrong / missing component" }
  ],
  rework: [
    { code: "RW-STI", label: "Re-stitch seam" },
    { code: "RW-TCH", label: "Finish touch-up" },
    { code: "RW-ASM", label: "Re-assembly / re-pack" }
  ]
};
var reasonLabel = (group, code) => (REASONS[group].find((r) => r.code === code) || {}).label || code;
var isQualityReason = (code) => /^QF-/.test(code || "");
async function setting(key, def) {
  const v = await val("SELECT value FROM settings WHERE key=?", [key]);
  return v === void 0 || v === null ? def : v;
}
async function settingNum(key, def) {
  const v = await setting(key);
  return v === void 0 || v === null || v === "" || isNaN(Number(v)) ? def : Number(v);
}
async function nextNumber(prefix, table) {
  const n = await val(`SELECT COALESCE(MAX(id),0) FROM ${table}`) || 0;
  return `${prefix}-${10001 + n}`;
}
async function log(ctx, action, detail) {
  await insert("activity", { ts: ts(ctx), user_id: uid(ctx), user_name: ctx && ctx.user && ctx.user.name || "System", action, detail });
}
async function getItem(id) {
  const it = await get("SELECT * FROM items WHERE id=?", [id]);
  if (!it) throw bad2("Item not found");
  return it;
}
async function getLoc(id) {
  const l = await get("SELECT * FROM locations WHERE id=?", [id]);
  if (!l) throw bad2("Location not found");
  return l;
}
async function qcLocationId() {
  return await val("SELECT id FROM locations WHERE sellable=0 ORDER BY id LIMIT 1");
}
async function warehouseId() {
  return await val("SELECT id FROM locations WHERE kind='Warehouse' ORDER BY id LIMIT 1") || 1;
}
async function onHand(itemId, locId) {
  return await val("SELECT qty FROM inventory WHERE item_id=? AND location_id=?", [itemId, locId]) || 0;
}
async function totalOnHand(itemId) {
  return await val("SELECT COALESCE(SUM(qty),0) FROM inventory WHERE item_id=?", [itemId]) || 0;
}
async function sellableOnHand(itemId) {
  return await val("SELECT COALESCE(SUM(i.qty),0) FROM inventory i JOIN locations l ON l.id=i.location_id WHERE l.sellable=1 AND i.item_id=?", [itemId]) || 0;
}
async function committed(itemId, locId, excludeOrderId) {
  const p = { item: Number(itemId), ex: excludeOrderId || -1 };
  let where = "";
  if (locId !== void 0 && locId !== null) {
    where = " AND o.location_id=@loc";
    p.loc = Number(locId);
  }
  return await val(`SELECT COALESCE(SUM(l.qty),0) FROM so_lines l JOIN sales_orders o ON o.id=l.order_id
    WHERE o.status='Order Placed' AND l.item_id=@item${where} AND o.id<>@ex`, p) || 0;
}
async function bomOf(parentId) {
  return await all("SELECT b.*, i.name, i.sku, i.avg_cost, i.uom, i.lead_time_days FROM boms b JOIN items i ON i.id=b.component_id WHERE b.parent_id=? ORDER BY b.id", [parentId]);
}
async function setQty(itemId, locId, delta) {
  const exists = await get("SELECT qty FROM inventory WHERE item_id=? AND location_id=?", [itemId, locId]);
  if (exists) await run("UPDATE inventory SET qty=qty+? WHERE item_id=? AND location_id=?", [delta, itemId, locId]);
  else await run("INSERT INTO inventory (item_id, location_id, qty) VALUES (?,?,?)", [itemId, locId, delta]);
}
async function postTxn(t, ctx) {
  return await insert("inv_txns", {
    ts: ts(ctx),
    item_id: t.item_id,
    location_id: t.location_id,
    qty: t.qty,
    unit_cost: r4(t.unit_cost),
    value: r2(t.qty * t.unit_cost),
    type: t.type,
    reason_code: t.reason_code || null,
    ref_type: t.ref_type || null,
    ref_id: t.ref_id || null,
    user_id: uid(ctx),
    note: t.note || null
  });
}
async function issueStock(itemId, locId, qty, type, opts = {}, ctx) {
  const item = await getItem(itemId);
  const have = await onHand(itemId, locId);
  if (have + 1e-9 < qty && !opts.allowNegative) {
    throw bad2(`Insufficient stock for ${item.name} (${item.sku}) at ${(await getLoc(locId)).name}: on hand ${have}, need ${qty}`);
  }
  await setQty(itemId, locId, -qty);
  await postTxn({ item_id: itemId, location_id: locId, qty: -qty, unit_cost: item.avg_cost, type, ...opts }, ctx);
  return item.avg_cost;
}
async function receiveStock(itemId, locId, qty, unitCost, type, opts = {}, ctx) {
  const item = await getItem(itemId);
  const tot = Math.max(0, await totalOnHand(itemId));
  const newAvg = tot + qty > 0 ? (tot * item.avg_cost + qty * unitCost) / (tot + qty) : unitCost;
  await run("UPDATE items SET avg_cost=? WHERE id=?", [r4(newAvg), itemId]);
  await setQty(itemId, locId, qty);
  await postTxn({ item_id: itemId, location_id: locId, qty, unit_cost: unitCost, type, ...opts }, ctx);
}
async function transfer(p, ctx) {
  const qty = Number(p.qty);
  if (!(qty > 0)) throw bad2("Transfer quantity must be positive");
  if (Number(p.from_id) === Number(p.to_id)) throw bad2("Choose two different locations");
  return await tx(async () => {
    const item = await getItem(p.item_id);
    const from = await getLoc(p.from_id), to = await getLoc(p.to_id);
    const cost = await issueStock(item.id, from.id, qty, "transfer_out", { ref_type: "transfer", note: p.note || `To ${to.name}` }, ctx);
    await setQty(item.id, to.id, qty);
    await postTxn({ item_id: item.id, location_id: to.id, qty, unit_cost: cost, type: "transfer_in", ref_type: "transfer", note: p.note || `From ${from.name}` }, ctx);
    await log(ctx, "Transfer", `${qty} \xD7 ${item.name}: ${from.name} \u2192 ${to.name}`);
    return { ok: true };
  });
}
async function adjust(p, ctx) {
  return await tx(async () => {
    const item = await getItem(p.item_id);
    const loc = await getLoc(p.location_id);
    if (!p.reason_code) throw bad2("A reason code is required for every adjustment");
    const have = await onHand(item.id, loc.id);
    const delta = p.mode === "count" ? Number(p.qty) - have : Number(p.qty);
    if (p.mode === "count" && !(Number(p.qty) >= 0)) throw bad2("Counted quantity must be 0 or more");
    if (!delta) return { ok: true, delta: 0, message: "Count matches system \u2014 no adjustment needed" };
    if (delta < 0) await issueStock(item.id, loc.id, -delta, "adjust", { reason_code: p.reason_code, note: p.note, ref_type: p.mode === "count" ? "cycle_count" : "adjustment" }, ctx);
    else {
      await setQty(item.id, loc.id, delta);
      await postTxn({ item_id: item.id, location_id: loc.id, qty: delta, unit_cost: item.avg_cost, type: "adjust", reason_code: p.reason_code, note: p.note, ref_type: p.mode === "count" ? "cycle_count" : "adjustment" }, ctx);
    }
    await log(ctx, "Inventory adjustment", `${delta > 0 ? "+" : ""}${delta} \xD7 ${item.name} at ${loc.name} (${reasonLabel("adjust", p.reason_code)})`);
    return { ok: true, delta, value: r2(delta * item.avg_cost) };
  });
}
async function buildableAt(parentId, locId) {
  const bom = await bomOf(parentId);
  if (!bom.length) return 0;
  const caps = [];
  for (const c of bom) caps.push(Math.floor(await onHand(c.component_id, locId) / c.qty_per));
  return Math.min(...caps);
}
async function etaFor(itemId, qtyNeeded, fromDate) {
  const item = await getItem(itemId);
  const base = fromDate || today();
  const bom = await bomOf(itemId);
  if (bom.length) {
    let latest = base, src = "Built in our workroom";
    for (const c of bom) {
      const need = c.qty_per * qtyNeeded;
      if (await sellableOnHand(c.component_id) >= need) continue;
      const e = await etaFor(c.component_id, need - await sellableOnHand(c.component_id), base);
      if (e.date > latest) {
        latest = e.date;
        src = `Awaiting ${c.name}`;
      }
    }
    return { date: addDays(latest, item.lead_time_days || 3), source: src };
  }
  const elsewhere = await sellableOnHand(itemId) - await committed(itemId);
  if (elsewhere >= qtyNeeded) return { date: addDays(base, await settingNum("transfer_days", 2)), source: "Transfer from another location" };
  const pos = await all(`SELECT p.number, p.expected_date, l.qty_ordered-l.qty_received AS rem FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id
    WHERE l.item_id=? AND p.status IN ('Order Sent','Partially Received') ORDER BY p.expected_date`, [itemId]);
  let cum = Math.max(0, elsewhere);
  for (const p of pos) {
    cum += p.rem;
    if (cum >= qtyNeeded) {
      const d = p.expected_date < base ? addDays(base, 2) : p.expected_date;
      return { date: d, source: `Incoming on ${p.number}` };
    }
  }
  return { date: addDays(base, item.lead_time_days || 14), source: "Supplier lead time (new order)" };
}
async function walkInId() {
  return await val("SELECT id FROM customers WHERE kind='Walk-in' ORDER BY id LIMIT 1");
}
async function createSalesOrder(p, ctx) {
  return await tx(async () => {
    const lines = (p.lines || []).filter((l) => Number(l.qty) > 0);
    if (!lines.length) throw bad2("Add at least one item");
    const loc = await getLoc(p.location_id);
    if (!loc.sellable) throw bad2("Orders must be placed at a sellable location");
    const customerId = p.customer_id || await walkInId();
    const cust = await get("SELECT * FROM customers WHERE id=?", [customerId]);
    if (!cust) throw bad2("Customer not found");
    const channel = p.channel || "Sales Order";
    const taxRate = p.tax_exempt ? 0 : await settingNum("tax_rate", 7.45) / 100;
    const tradePct = cust.kind === "Trade" ? await settingNum("trade_discount_pct", 15) : 0;
    let subtotal = 0, discount = 0;
    const priced = [];
    for (const l of lines) {
      const item = await getItem(l.item_id);
      if (!item.sellable) throw bad2(`${item.name} is a component and is not sold individually`);
      const unit = l.unit_price !== void 0 && l.unit_price !== null && l.unit_price !== "" ? Number(l.unit_price) : item.price;
      const disc = l.discount_pct !== void 0 && l.discount_pct !== null && l.discount_pct !== "" ? Number(l.discount_pct) : p.discount_pct ? Number(p.discount_pct) : tradePct;
      if (disc < 0 || disc > 100) throw bad2("Discount must be between 0 and 100%");
      const q = Number(l.qty);
      subtotal += q * unit;
      discount += q * unit * disc / 100;
      priced.push({ item, qty: q, unit_price: unit, discount_pct: disc });
    }
    const amt = p.discount_amount !== void 0 && p.discount_amount !== null && p.discount_amount !== "" ? Number(p.discount_amount) : 0;
    if (!(amt >= 0)) throw bad2("Discount amount must be 0 or more");
    if (amt > 0) {
      if (amt > subtotal + 5e-3) throw bad2(`Discount can't be more than the subtotal (${r2(subtotal).toFixed(2)})`);
      const pct = Math.round(amt / subtotal * 100 * 1e6) / 1e6;
      discount = 0;
      for (const l of priced) {
        l.discount_pct = pct;
        discount += l.qty * l.unit_price * pct / 100;
      }
    }
    subtotal = r2(subtotal);
    discount = amt > 0 ? r2(amt) : r2(discount);
    const reason = String(p.discount_reason || "").trim().slice(0, 80);
    if (reason && discount > 0) p.notes = [p.notes, `Discount ${r2(discount).toFixed(2)} \u2014 ${reason}`].filter(Boolean).join(" \xB7 ");
    const tax = r2((subtotal - discount) * taxRate);
    const orderDate = ts(ctx);
    const id = await insert("sales_orders", {
      number: await nextNumber(channel === "POS" ? "POS" : "SO", "sales_orders"),
      customer_id: customerId,
      location_id: loc.id,
      channel,
      status: "Order Placed",
      order_date: orderDate,
      requested_date: p.requested_date || dateOf(orderDate),
      subtotal,
      discount,
      tax,
      total: r2(subtotal - discount + tax),
      tax_rate: taxRate,
      payment_method: p.payment_method || null,
      created_by: uid(ctx),
      notes: p.notes || null,
      fulfillment: p.fulfillment || null,
      ship_address: p.ship_address || null,
      payment_status: p.payment_status || null,
      card_brand: p.card_brand || null,
      card_last4: p.card_last4 || null
    });
    const need = {};
    for (const l of priced) need[l.item.id] = (need[l.item.id] || 0) + l.qty;
    const shortByItem = {};
    for (const [itemId, q] of Object.entries(need)) {
      const item = await getItem(itemId);
      let avail = await onHand(itemId, loc.id) - await committed(itemId, loc.id, id);
      if ((await bomOf(itemId)).length) avail += await buildableAt(itemId, loc.id);
      shortByItem[itemId] = Math.max(0, q - Math.max(0, avail));
      if (p.fulfill && shortByItem[itemId] > 0) {
        const other = await all(`SELECT l.name, i.qty FROM inventory i JOIN locations l ON l.id=i.location_id WHERE i.item_id=? AND l.sellable=1 AND l.id<>? AND i.qty>0`, [itemId, loc.id]);
        throw bad2(`Only ${Math.max(0, avail)} \xD7 ${item.name} available at ${loc.name}.` + (other.length ? ` Stock elsewhere: ${other.map((o) => `${o.name} (${o.qty})`).join(", ")} \u2014 transfer it first or place a sales order.` : ""));
      }
    }
    for (const l of priced) {
      const short = Math.min(l.qty, shortByItem[l.item.id] || 0);
      shortByItem[l.item.id] -= short;
      const eta = short > 0 ? await etaFor(l.item.id, short) : null;
      await insert("so_lines", {
        order_id: id,
        item_id: l.item.id,
        qty: l.qty,
        unit_price: l.unit_price,
        discount_pct: l.discount_pct,
        backorder_qty: short,
        eta_date: eta ? eta.date : null
      });
    }
    await log(ctx, channel === "POS" ? "POS sale" : "Order placed", `${await val("SELECT number FROM sales_orders WHERE id=?", [id])} \xB7 ${cust.name} \xB7 $${r2(subtotal - discount + tax).toFixed(2)}`);
    if (p.fulfill) {
      await fulfillOrder(id, ctx);
      await closeOrder(id, ctx, true);
    }
    return await getOrder(id);
  });
}
async function getOrder(id) {
  const o = await get(`SELECT o.*, c.name AS customer_name, c.email AS customer_email, c.kind AS customer_kind, l.name AS location_name
    FROM sales_orders o LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN locations l ON l.id=o.location_id WHERE o.id=?`, [id]);
  if (!o) throw bad2("Order not found");
  o.lines = await all(`SELECT l.*, i.name, i.sku, i.barcode, i.art, i.image, i.kind FROM so_lines l JOIN items i ON i.id=l.item_id WHERE l.order_id=? ORDER BY l.id`, [id]);
  o.returns = await all("SELECT * FROM returns WHERE order_id=? ORDER BY id", [id]);
  return o;
}
async function assembleToOrder(itemId, locId, qty, orderNumber, ctx) {
  const id = (await createProductionOrder({ item_id: itemId, location_id: locId, qty_planned: qty, due_date: dateOf(ts(ctx)), notes: `Assemble-to-order for ${orderNumber}`, kind: "ATO" }, ctx)).id;
  await startProductionOrder(id, { qty_started: qty }, ctx);
  await completeProductionOrder(id, { qty_good: qty, qty_scrapped: 0, qty_reworked: 0 }, ctx);
  return id;
}
async function fulfillOrder(id, ctx) {
  return await tx(async () => {
    const o = await getOrder(id);
    if (o.status !== "Order Placed") throw bad2(`Order ${o.number} is ${o.status}; only placed orders can be fulfilled`);
    const need = {};
    for (const l of o.lines) need[l.item_id] = (need[l.item_id] || 0) + l.qty;
    for (const [itemId, q] of Object.entries(need)) {
      const have = await onHand(itemId, o.location_id);
      if (have >= q) continue;
      if ((await bomOf(itemId)).length && await buildableAt(itemId, o.location_id) >= q - have) {
        await assembleToOrder(Number(itemId), o.location_id, q - have, o.number, ctx);
      } else {
        const item = await getItem(itemId);
        throw bad2(`Cannot fulfill ${o.number}: ${item.name} has ${have} on hand at ${o.location_name}, needs ${q}. Receive, transfer or build stock first.`);
      }
    }
    let cogs = 0;
    for (const l of o.lines) {
      const cost = await issueStock(l.item_id, o.location_id, l.qty, "sale", { ref_type: "sales_order", ref_id: o.id }, ctx);
      await run("UPDATE so_lines SET unit_cost=?, backorder_qty=0 WHERE id=?", [cost, l.id]);
      cogs += cost * l.qty;
    }
    await update("sales_orders", o.id, { status: "Fulfilled", fulfilled_date: ts(ctx), cogs: r2(cogs) });
    if (o.channel !== "POS" && o.channel !== "Exchange") await log(ctx, "Order fulfilled", `${o.number} \xB7 ${o.customer_name}`);
    return await getOrder(id);
  });
}
async function closeOrder(id, ctx, silent) {
  const o = await getOrder(id);
  if (o.status !== "Fulfilled") throw bad2("Only fulfilled orders can be closed");
  await update("sales_orders", id, { status: "Closed", closed_date: ts(ctx), payment_method: o.payment_method || "Card", payment_status: o.payment_status ? "Paid" : null });
  if (!silent) await log(ctx, "Order closed", `${o.number} picked up & paid`);
  return await getOrder(id);
}
async function cancelOrder(id, reason, ctx) {
  const o = await getOrder(id);
  if (o.status !== "Order Placed") throw bad2(`${o.number} is ${o.status}. Fulfilled orders are reversed with a return instead.`);
  await update("sales_orders", id, { status: "Cancelled", cancelled_date: ts(ctx), cancel_reason: reason || "Cancelled", payment_status: o.payment_status === "Paid" ? "Refunded" : o.payment_status ? "Not charged" : null });
  await log(ctx, "Order cancelled", `${o.number} \xB7 ${reason || ""}`);
  return await getOrder(id);
}
async function processReturn(p, ctx) {
  return await tx(async () => {
    const o = await getOrder(p.order_id);
    if (!["Fulfilled", "Closed"].includes(o.status)) throw bad2("Only fulfilled or closed orders can be returned");
    const kind2 = p.kind === "Exchange" ? "Exchange" : "Return";
    const restockLoc = await getLoc(p.location_id || o.location_id);
    if (!restockLoc.sellable) throw bad2("Choose a sellable location to restock good items");
    const qcLoc = await qcLocationId();
    const lines = (p.lines || []).filter((l) => Number(l.qty) > 0);
    if (!lines.length) throw bad2("Select at least one item to return");
    let refund = 0, cogsRev = 0;
    const retId = await insert("returns", {
      number: await nextNumber("RMA", "returns"),
      kind: kind2,
      order_id: o.id,
      customer_id: o.customer_id,
      location_id: restockLoc.id,
      date: ts(ctx),
      reason_code: p.reason_code || lines[0].reason_code,
      refund: 0,
      tax_refund: 0,
      cogs_reversed: 0,
      notes: p.notes || null,
      user_id: uid(ctx)
    });
    for (const l of lines) {
      const sol = o.lines.find((x) => x.id === Number(l.so_line_id));
      if (!sol) throw bad2("Return line does not belong to this order");
      const q = Number(l.qty);
      if (q > sol.qty - sol.returned_qty + 1e-9) throw bad2(`Only ${sol.qty - sol.returned_qty} \xD7 ${sol.name} remain returnable`);
      const reason = l.reason_code || p.reason_code;
      if (!reason) throw bad2("Every returned item needs a reason code");
      const disposition = l.disposition || (isQualityReason(reason) ? "Quality Hold" : "Restock");
      const loc = disposition === "Quality Hold" ? qcLoc : restockLoc.id;
      const net = sol.unit_price * (1 - sol.discount_pct / 100);
      refund += q * net;
      cogsRev += q * sol.unit_cost;
      await receiveStock(sol.item_id, loc, q, sol.unit_cost, "return", { reason_code: reason, ref_type: "return", ref_id: retId, note: `${kind2} on ${o.number} \u2192 ${disposition}` }, ctx);
      await run("UPDATE so_lines SET returned_qty=returned_qty+? WHERE id=?", [q, sol.id]);
      await insert("return_lines", { return_id: retId, so_line_id: sol.id, item_id: sol.item_id, qty: q, unit_price: r2(net), unit_cost: sol.unit_cost, disposition, reason_code: reason, location_id: loc });
    }
    refund = r2(refund);
    const taxRefund = r2(refund * o.tax_rate);
    const upd = { refund, tax_refund: taxRefund, cogs_reversed: r2(cogsRev), amount_due: r2(-(refund + taxRefund)) };
    if (kind2 === "Exchange") {
      const newLines = (p.new_lines || []).filter((l) => Number(l.qty) > 0);
      if (!newLines.length) throw bad2("An exchange needs at least one replacement item");
      const ex = await createSalesOrder({
        customer_id: o.customer_id,
        location_id: restockLoc.id,
        channel: "Exchange",
        lines: newLines.map((l) => ({ ...l, discount_pct: l.discount_pct ?? (o.lines[0] ? o.lines[0].discount_pct : 0) })),
        fulfill: true,
        payment_method: "Exchange credit",
        notes: `Exchange for ${o.number}`
      }, ctx);
      upd.exchange_order_id = ex.id;
      upd.amount_due = r2(ex.total - (refund + taxRefund));
    }
    await update("returns", retId, upd);
    await log(ctx, kind2 === "Exchange" ? "Exchange processed" : "Return processed", `${await val("SELECT number FROM returns WHERE id=?", [retId])} on ${o.number} \xB7 refund $${refund.toFixed(2)}`);
    return await getReturn(retId);
  });
}
async function getReturn(id) {
  const r = await get(`SELECT r.*, c.name AS customer_name, o.number AS order_number, x.number AS exchange_number, x.total AS exchange_total
    FROM returns r LEFT JOIN customers c ON c.id=r.customer_id LEFT JOIN sales_orders o ON o.id=r.order_id LEFT JOIN sales_orders x ON x.id=r.exchange_order_id WHERE r.id=?`, [id]);
  r.lines = await all("SELECT rl.*, i.name, i.sku, l.name AS location_name FROM return_lines rl JOIN items i ON i.id=rl.item_id LEFT JOIN locations l ON l.id=rl.location_id WHERE return_id=?", [id]);
  return r;
}
async function createPO(p, ctx) {
  return await tx(async () => {
    const sup = await get("SELECT * FROM suppliers WHERE id=?", [p.supplier_id]);
    if (!sup) throw bad2("Supplier not found");
    const lines = (p.lines || []).filter((l) => Number(l.qty) > 0);
    if (!lines.length) throw bad2("Add at least one line");
    const loc = await getLoc(p.location_id || await warehouseId());
    const orderDate = dateOf(ts(ctx));
    const send = p.send !== false;
    let total = 0;
    const id = await insert("purchase_orders", {
      number: await nextNumber("PO", "purchase_orders"),
      supplier_id: sup.id,
      location_id: loc.id,
      status: send ? "Order Sent" : "Draft",
      order_date: orderDate,
      expected_date: addDays(orderDate, sup.lead_time_days),
      quoted_lead_days: sup.lead_time_days,
      terms_days: sup.payment_terms_days,
      total: 0,
      source: p.source || "Manual",
      notes: p.notes || null,
      created_by: uid(ctx)
    });
    for (const l of lines) {
      const item = await getItem(l.item_id);
      const cost = l.unit_cost !== void 0 && l.unit_cost !== "" && l.unit_cost !== null ? Number(l.unit_cost) : item.avg_cost;
      total += cost * Number(l.qty);
      await insert("po_lines", { po_id: id, item_id: item.id, qty_ordered: Number(l.qty), unit_cost: cost });
    }
    await update("purchase_orders", id, { total: r2(total) });
    await log(ctx, send ? "PO sent" : "PO drafted", `${await val("SELECT number FROM purchase_orders WHERE id=?", [id])} \xB7 ${sup.name} \xB7 $${r2(total).toFixed(2)}`);
    return await getPO(id);
  });
}
async function sendPO(id, ctx) {
  const po = await getPO(id);
  if (po.status !== "Draft") throw bad2("Only draft POs can be sent");
  const d = dateOf(ts(ctx));
  await update("purchase_orders", id, { status: "Order Sent", order_date: d, expected_date: addDays(d, po.quoted_lead_days) });
  await log(ctx, "PO sent", `${po.number} \xB7 ${po.supplier_name}`);
  return await getPO(id);
}
async function getPO(id) {
  const po = await get(`SELECT p.*, s.name AS supplier_name, s.email AS supplier_email, s.contact_name, s.terms_label, l.name AS location_name
    FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id LEFT JOIN locations l ON l.id=p.location_id WHERE p.id=?`, [id]);
  if (!po) throw bad2("PO not found");
  po.lines = await all("SELECT l.*, i.name, i.sku, i.barcode, i.uom FROM po_lines l JOIN items i ON i.id=l.item_id WHERE po_id=? ORDER BY l.id", [id]);
  po.receipts = await all("SELECT r.*, i.name, i.sku, l.name AS location_name FROM po_receipts r JOIN items i ON i.id=r.item_id LEFT JOIN locations l ON l.id=r.location_id WHERE po_id=? ORDER BY r.id", [id]);
  po.payments = await all("SELECT * FROM supplier_payments WHERE po_id=? ORDER BY id", [id]);
  po.received_value = r2(po.lines.reduce((s, l) => s + l.qty_received * l.unit_cost, 0));
  po.balance = r2(po.received_value - po.paid_amount);
  const delivered = po.receipts.length ? po.receipts[po.receipts.length - 1].date : null;
  po.days_late = po.received_date ? daysBetween(po.expected_date, po.received_date) : ["Order Sent", "Partially Received"].includes(po.status) ? Math.max(0, daysBetween(po.expected_date, today())) : null;
  po.last_receipt = delivered;
  return po;
}
async function maybeClosePO(id, ctx) {
  const po = await getPO(id);
  if (po.status === "Received" && po.paid_amount + 5e-3 >= po.received_value) {
    await update("purchase_orders", id, { status: "Closed", closed_date: dateOf(ts(ctx)) });
  }
}
async function receivePO(id, p, ctx) {
  return await tx(async () => {
    const po = await getPO(id);
    if (!["Order Sent", "Partially Received"].includes(po.status)) throw bad2(`${po.number} is ${po.status}; nothing to receive`);
    const loc = await getLoc(p.location_id || po.location_id);
    const date = p.date || dateOf(ts(ctx));
    const lines = (p.lines || []).filter((l) => Number(l.qty) > 0);
    if (!lines.length) throw bad2("Enter a quantity to receive");
    for (const l of lines) {
      const pl = po.lines.find((x) => x.id === Number(l.po_line_id));
      if (!pl) throw bad2("Line not on this PO");
      const q = Number(l.qty);
      if (q > pl.qty_ordered - pl.qty_received + 1e-9) throw bad2(`Cannot receive ${q} \xD7 ${pl.name}; only ${pl.qty_ordered - pl.qty_received} outstanding`);
      await receiveStock(pl.item_id, loc.id, q, pl.unit_cost, "receipt", { ref_type: "purchase_order", ref_id: po.id, note: po.number }, { ...ctx, ts: ctx && ctx.ts ? ctx.ts : `${date} ${nowTs().slice(11)}` });
      await run("UPDATE po_lines SET qty_received=qty_received+? WHERE id=?", [q, pl.id]);
      await insert("po_receipts", { po_id: po.id, po_line_id: pl.id, item_id: pl.item_id, date, qty: q, location_id: loc.id, unit_cost: pl.unit_cost, user_id: uid(ctx) });
    }
    const after = await getPO(id);
    const complete = after.lines.every((l) => l.qty_received + 1e-9 >= l.qty_ordered);
    const upd = { status: complete ? "Received" : "Partially Received" };
    if (complete) upd.received_date = date;
    if (!po.due_date) upd.due_date = addDays(date, po.terms_days);
    await update("purchase_orders", id, upd);
    await log(ctx, "PO received", `${po.number} \xB7 ${lines.reduce((s, l) => s + Number(l.qty), 0)} units into ${loc.name}${complete ? "" : " (partial)"}`);
    await maybeClosePO(id, ctx);
    return await getPO(id);
  });
}
async function payPO(id, p, ctx) {
  return await tx(async () => {
    const po = await getPO(id);
    const amt = r2(p.amount !== void 0 ? Number(p.amount) : po.balance);
    if (!(amt > 0)) throw bad2("Nothing owed on this PO");
    const date = p.date || dateOf(ts(ctx));
    await insert("supplier_payments", { po_id: id, supplier_id: po.supplier_id, date, amount: amt, user_id: uid(ctx) });
    await update("purchase_orders", id, { paid_amount: r2(po.paid_amount + amt), paid_date: date });
    await log(ctx, "Supplier paid", `${po.number} \xB7 ${po.supplier_name} \xB7 $${amt.toFixed(2)}`);
    await maybeClosePO(id, ctx);
    return await getPO(id);
  });
}
async function closePO(id, ctx) {
  const po = await getPO(id);
  if (!["Received", "Partially Received", "Order Sent"].includes(po.status)) throw bad2(`${po.number} is ${po.status}`);
  if (po.status === "Order Sent" && !po.receipts.length) {
    await update("purchase_orders", id, { status: "Cancelled", closed_date: dateOf(ts(ctx)) });
    await log(ctx, "PO cancelled", po.number);
  } else {
    await update("purchase_orders", id, { status: "Closed", closed_date: dateOf(ts(ctx)), received_date: po.received_date || po.last_receipt });
    await log(ctx, "PO closed", `${po.number}${po.status === "Partially Received" ? " (short-closed, remaining qty cancelled)" : ""}`);
  }
  return await getPO(id);
}
async function createProductionOrder(p, ctx) {
  return await tx(async () => {
    const item = await getItem(p.item_id);
    if (!(await bomOf(item.id)).length) throw bad2(`${item.name} has no bill of materials`);
    const qty = Number(p.qty_planned);
    if (!(qty > 0)) throw bad2("Quantity must be positive");
    const loc = await getLoc(p.location_id || await warehouseId());
    const id = await insert("production_orders", {
      number: await nextNumber(p.kind === "ATO" ? "ATO" : "WO", "production_orders"),
      item_id: item.id,
      location_id: loc.id,
      status: "Planned",
      qty_planned: qty,
      created_date: ts(ctx),
      due_date: p.due_date || addDays(dateOf(ts(ctx)), item.lead_time_days || 3),
      notes: p.notes || null,
      created_by: uid(ctx)
    });
    if (p.kind !== "ATO") await log(ctx, "Work order created", `${await val("SELECT number FROM production_orders WHERE id=?", [id])} \xB7 ${qty} \xD7 ${item.name}`);
    return await getProductionOrder(id);
  });
}
async function getProductionOrder(id) {
  const w = await get(`SELECT w.*, i.name AS item_name, i.sku, l.name AS location_name FROM production_orders w JOIN items i ON i.id=w.item_id LEFT JOIN locations l ON l.id=w.location_id WHERE w.id=?`, [id]);
  if (!w) throw bad2("Work order not found");
  const qty = w.status === "Planned" ? w.qty_planned : w.qty_started;
  w.components = [];
  for (const c of await bomOf(w.item_id)) w.components.push({ ...c, required: r4(c.qty_per * qty), on_hand: await onHand(c.component_id, w.location_id) });
  w.issues = await all(`SELECT t.*, i.name, i.sku FROM inv_txns t JOIN items i ON i.id=t.item_id WHERE ref_type='production' AND ref_id=? ORDER BY t.id`, [id]);
  w.std_unit_cost = r2(w.components.reduce((s, c) => s + c.qty_per * c.avg_cost, 0));
  return w;
}
async function startProductionOrder(id, p, ctx) {
  return await tx(async () => {
    const w = await getProductionOrder(id);
    if (w.status !== "Planned") throw bad2(`${w.number} is ${w.status}`);
    const qty = Number(p.qty_started || w.qty_planned);
    if (!(qty > 0)) throw bad2("Quantity started must be positive");
    const short = w.components.filter((c) => c.on_hand + 1e-9 < c.qty_per * qty);
    if (short.length) throw bad2(`Not enough components at ${w.location_name}: ${short.map((c) => `${c.name} (have ${c.on_hand}, need ${r4(c.qty_per * qty)})`).join("; ")}`);
    let cost = 0;
    for (const c of w.components) cost += await issueStock(c.component_id, w.location_id, r4(c.qty_per * qty), "production_issue", { ref_type: "production", ref_id: w.id, note: `Issued to ${w.number}` }, ctx) * c.qty_per * qty;
    await update("production_orders", id, { status: "In Progress", qty_started: qty, start_time: ts(ctx), component_cost: r2(cost) });
    if (!String(w.number).startsWith("ATO")) await log(ctx, "Work order started", `${w.number} \xB7 components issued ($${r2(cost).toFixed(2)})`);
    return await getProductionOrder(id);
  });
}
async function completeProductionOrder(id, p, ctx) {
  return await tx(async () => {
    const w = await getProductionOrder(id);
    if (w.status !== "In Progress") throw bad2(`${w.number} must be In Progress to complete`);
    const good = Number(p.qty_good), scrap = Number(p.qty_scrapped || 0), rework = Number(p.qty_reworked || 0);
    if (good < 0 || scrap < 0 || rework < 0) throw bad2("Quantities cannot be negative");
    if (Math.abs(good + scrap - w.qty_started) > 1e-9) throw bad2(`Good (${good}) + scrapped (${scrap}) must equal quantity started (${w.qty_started})`);
    if (rework > good) throw bad2("Reworked units are counted within the good units, so rework cannot exceed good");
    if (scrap > 0 && !p.scrap_reason) throw bad2("Scrapped units need a scrap reason code");
    if (rework > 0 && !p.rework_reason) throw bad2("Reworked units need a rework reason code");
    const unitCost = w.component_cost / w.qty_started;
    if (good > 0) await receiveStock(w.item_id, w.location_id, good, unitCost, "production_receipt", { ref_type: "production", ref_id: w.id, note: `Completed ${w.number}` }, ctx);
    await update("production_orders", id, {
      status: "Completed",
      qty_good: good,
      qty_scrapped: scrap,
      qty_reworked: rework,
      scrap_reason: scrap ? p.scrap_reason : null,
      rework_reason: rework ? p.rework_reason : null,
      finish_time: ts(ctx),
      unit_cost: r4(unitCost),
      scrap_cost: r2(unitCost * scrap)
    });
    if (!String(w.number).startsWith("ATO")) await log(ctx, "Work order completed", `${w.number} \xB7 ${good} good, ${scrap} scrapped`);
    return await getProductionOrder(id);
  });
}
async function cancelProductionOrder(id, ctx) {
  const w = await getProductionOrder(id);
  if (w.status !== "Planned") throw bad2("Only planned work orders can be cancelled (started orders must be completed with scrap)");
  await update("production_orders", id, { status: "Cancelled" });
  await log(ctx, "Work order cancelled", w.number);
  return await getProductionOrder(id);
}
var CAT_PREFIX = {
  Sofas: "SOF",
  Sectionals: "SEC",
  Chairs: "CHR",
  Tables: "TBL",
  "Side Tables": "TBL",
  Nightstands: "NST",
  Dressers: "DRS",
  Beds: "BED",
  Cabinets: "CAB",
  Bookshelves: "BKS",
  Benches: "BEN",
  Lighting: "LGT",
  Rugs: "RUG",
  "Wall Art": "ART",
  Mirrors: "MIR",
  Baskets: "BSK",
  Books: "BOK",
  Decor: "DEC",
  Textiles: "TXT",
  Window: "WIN",
  "Styling Kits": "KIT",
  Components: "CMP"
};
async function nextSku(category) {
  const pfx = CAT_PREFIX[category] || "GEN";
  const skus = await all(`SELECT sku FROM items WHERE sku LIKE 'VH-${pfx}-%'`);
  const max = Math.max(0, ...skus.map((r) => parseInt(r.sku.slice(7), 10) || 0));
  return `VH-${pfx}-${Math.max(max + 1, 100 + 1)}`;
}
function cleanSku(v) {
  const sku = String(v).trim().toUpperCase().replace(/\s+/g, "-");
  if (!/^[A-Z0-9][A-Z0-9-]{1,31}$/.test(sku)) throw bad2("SKU can use letters, numbers and dashes (2\u201332 characters)");
  return sku;
}
function cleanBarcode(v) {
  const code = String(v).trim().replace(/\s+/g, "");
  if (!/^\d{8,14}$/.test(code)) throw bad2("Barcode must be 8\u201314 digits");
  return code;
}
async function createItem(p, ctx) {
  return await tx(async () => {
    if (!p.name || !String(p.name).trim()) throw bad2("Item name is required");
    const category = p.category || "Decor";
    const seq = (await val("SELECT COALESCE(MAX(id),0) FROM items") || 0) + 1;
    const sku = p.sku && String(p.sku).trim() ? cleanSku(p.sku) : await nextSku(category);
    if (await val("SELECT id FROM items WHERE upper(sku)=?", [sku])) throw bad2(`SKU ${sku} already exists`);
    if (p.cost !== void 0 && p.cost !== "" && !(Number(p.cost) >= 0)) throw bad2("Unit cost must be 0 or more");
    if (p.price !== void 0 && p.price !== "" && p.price !== null && !(Number(p.price) >= 0)) throw bad2("Price must be 0 or more");
    if (p.barcode && String(p.barcode).trim()) {
      p.barcode = cleanBarcode(p.barcode);
      if (await val("SELECT id FROM items WHERE barcode=?", [p.barcode])) throw bad2(`Barcode ${p.barcode} is already used by another item`);
    }
    let barcode = p.barcode && String(p.barcode).trim() ? String(p.barcode).trim() : makeUpc(seq);
    while (await val("SELECT id FROM items WHERE barcode=?", [barcode])) barcode = makeUpc(seq + Math.floor(Math.random() * 9e4));
    const sup = p.supplier_id ? await get("SELECT * FROM suppliers WHERE id=?", [p.supplier_id]) : null;
    const cost = Number(p.cost || 0);
    const id = await insert("items", {
      sku,
      barcode,
      name: p.name,
      category,
      kind: p.kind || "merchandise",
      sellable: p.sellable === false ? 0 : 1,
      description: p.description || null,
      supplier_id: sup ? sup.id : null,
      avg_cost: cost,
      price: Number(p.price || r2(cost * await settingNum("default_markup", 2.4))),
      reorder_point: Number(p.reorder_point || 0),
      safety_stock: Number(p.safety_stock || 0),
      lead_time_days: Number(p.lead_time_days || (sup ? sup.lead_time_days : 14)),
      uom: p.uom || "ea",
      dimensions: p.dimensions || null,
      finish: p.finish || null,
      fabric: p.fabric || null,
      image: p.image || null,
      art: p.art || artFor(category),
      source_url: p.source_url || null,
      created_via: p.created_via || "manual",
      active: 1,
      created_at: ts(ctx)
    });
    for (const l of await all("SELECT id FROM locations")) await setQty(id, l.id, 0);
    await log(ctx, "Item created", `${sku} \xB7 ${p.name}`);
    const oq = Number(p.opening_qty || 0);
    if (oq) {
      if (!(oq > 0) || !Number.isInteger(oq)) throw bad2("Opening stock must be a whole number");
      const loc = await getLoc(p.opening_location_id);
      await setQty(id, loc.id, oq);
      await postTxn({ item_id: id, location_id: loc.id, qty: oq, unit_cost: cost, type: "adjust", reason_code: "OPEN", note: "Opening stock", ref_type: "adjustment" }, ctx);
      await log(ctx, "Inventory adjustment", `+${oq} \xD7 ${p.name} at ${loc.name} (Opening stock (new item))`);
    }
    return await get("SELECT * FROM items WHERE id=?", [id]);
  });
}
function artFor(category) {
  return { Sofas: "sofa", Sectionals: "sectional", Chairs: "chair", Tables: "coffee-table", "Side Tables": "side-table", Nightstands: "nightstand", Dressers: "dresser", Beds: "bed", Cabinets: "cabinet", Bookshelves: "bookshelf", Benches: "bench", Lighting: "table-lamp", Rugs: "rug", "Wall Art": "art", Mirrors: "mirror", Baskets: "basket", Books: "books", Decor: "vase", Textiles: "throw", Window: "drapery", "Styling Kits": "kit", Components: "hardware" }[category] || "vase";
}
async function updateItem(id, p, ctx) {
  const cur = await getItem(id);
  const allowed = ["name", "category", "description", "supplier_id", "price", "reorder_point", "safety_stock", "lead_time_days", "dimensions", "finish", "fabric", "image", "active", "sellable", "lot_size"];
  const upd = {};
  for (const k of allowed) if (p[k] !== void 0) upd[k] = p[k];
  if (upd.name !== void 0 && !String(upd.name).trim()) throw bad2("Item name is required");
  if (upd.price !== void 0 && !(Number(upd.price) >= 0)) throw bad2("Price must be 0 or more");
  if (p.sku !== void 0 && String(p.sku).trim() && cleanSku(p.sku) !== cur.sku) {
    const sku = cleanSku(p.sku);
    if (await val("SELECT id FROM items WHERE upper(sku)=? AND id<>?", [sku, id])) throw bad2(`SKU ${sku} already exists`);
    upd.sku = sku;
  }
  if (p.barcode !== void 0 && String(p.barcode).trim() && String(p.barcode).trim() !== cur.barcode) {
    const code = cleanBarcode(p.barcode);
    if (await val("SELECT id FROM items WHERE barcode=? AND id<>?", [code, id])) throw bad2(`Barcode ${code} is already used by another item`);
    upd.barcode = code;
  }
  if (!Object.keys(upd).length) return cur;
  await update("items", id, upd);
  await log(ctx, "Item updated", upd.sku ? `${cur.sku} \u2192 ${upd.sku} \xB7 ${Object.keys(upd).join(", ")}` : `${cur.sku} \xB7 ${Object.keys(upd).join(", ")}`);
  return await getItem(id);
}
async function saveSupplier(p, ctx) {
  const fields = ["name", "contact_name", "email", "phone", "address", "website", "lead_time_days", "payment_terms_days", "terms_label", "notes", "active"];
  const o = {};
  for (const k of fields) if (p[k] !== void 0) o[k] = p[k];
  if (o.payment_terms_days !== void 0 && !o.terms_label) o.terms_label = `Net ${o.payment_terms_days}`;
  if (p.id) {
    await update("suppliers", p.id, o);
    await log(ctx, "Supplier updated", o.name || p.id);
    return await get("SELECT * FROM suppliers WHERE id=?", [p.id]);
  }
  if (!o.name) throw bad2("Supplier name is required");
  o.lead_time_days = Number(o.lead_time_days || 14);
  o.payment_terms_days = Number(o.payment_terms_days || 30);
  o.terms_label = o.terms_label || `Net ${o.payment_terms_days}`;
  const id = await insert("suppliers", o);
  await log(ctx, "Supplier added", o.name);
  return await get("SELECT * FROM suppliers WHERE id=?", [id]);
}
async function saveCustomer(p, ctx) {
  const fields = ["name", "email", "phone", "address", "kind", "notes"];
  const o = {};
  for (const k of fields) if (p[k] !== void 0) o[k] = p[k];
  if (p.id) {
    await update("customers", p.id, o);
    return await get("SELECT * FROM customers WHERE id=?", [p.id]);
  }
  if (!o.name) throw bad2("Customer name is required");
  o.kind = o.kind || "Retail";
  o.created_at = ts(ctx);
  const id = await insert("customers", o);
  await log(ctx, "Customer added", o.name);
  return await get("SELECT * FROM customers WHERE id=?", [id]);
}
async function notify(n) {
  return await insert("notifications", { ts: nowTs(), audience: n.audience, customer_id: n.customer_id || null, kind: n.kind || "info", title: n.title, body: n.body || null, link: n.link || null });
}
function notifScope(user) {
  return ["manager", "associate"].includes(user.role) ? { sql: "n.audience='staff'", params: [] } : { sql: "n.audience='customer' AND n.customer_id=?", params: [user.customer_id || -1] };
}
async function listNotifications(user, limit = 60) {
  const sc = notifScope(user);
  const rows = await all(`SELECT n.*, CASE WHEN r.user_id IS NULL THEN 0 ELSE 1 END AS is_read FROM notifications n
    LEFT JOIN notification_reads r ON r.notification_id=n.id AND r.user_id=? WHERE ${sc.sql} ORDER BY n.ts DESC, n.id DESC LIMIT ${Number(limit) || 60}`, [user.id, ...sc.params]);
  const unread = await val(`SELECT COUNT(*) FROM notifications n WHERE ${sc.sql} AND NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id=n.id AND r.user_id=?)`, [...sc.params, user.id]);
  return { items: rows.map(({ is_read, ...r }) => ({ ...r, read: !!Number(is_read) })), unread: Number(unread) || 0 };
}
async function markNotificationsRead(user, ids) {
  const sc = notifScope(user);
  const rows = ids === "all" ? await all(`SELECT n.id FROM notifications n WHERE ${sc.sql} AND NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id=n.id AND r.user_id=?)`, [...sc.params, user.id]) : await all(`SELECT n.id FROM notifications n WHERE ${sc.sql} AND n.id IN (${(ids || []).map(Number).filter(Boolean).join(",") || "0"})`, sc.params);
  for (const r of rows) {
    if (!await val("SELECT 1 FROM notification_reads WHERE notification_id=? AND user_id=?", [r.id, user.id])) await insert("notification_reads", { notification_id: r.id, user_id: user.id });
  }
  return { ok: true, marked: rows.length };
}
async function checkLowStock(itemIds) {
  for (const id of [...new Set(itemIds.map(Number))]) {
    const it = await get("SELECT id, sku, name, reorder_point FROM items WHERE id=?", [id]);
    if (!it || !it.reorder_point) continue;
    const oh = await sellableOnHand(id);
    if (oh > it.reorder_point) continue;
    const recent = await val("SELECT id FROM notifications WHERE kind='low_stock' AND link=? AND ts>=?", [`#/staff/items?q=${it.sku}`, addDays(today(), -7)]);
    if (recent) continue;
    await notify({ audience: "staff", kind: "low_stock", title: `${it.name} is at its reorder point`, body: `${oh} on hand across sellable locations \xB7 reorder point ${it.reorder_point}`, link: `#/staff/items?q=${it.sku}` });
  }
}
var CARD_BRANDS = ["Visa", "Mastercard", "American Express", "Discover"];
function checkCard(c) {
  if (!c || !CARD_BRANDS.includes(c.brand)) throw bad2("Card type not accepted");
  if (!/^\d{4}$/.test(String(c.last4 || ""))) throw bad2("Card details are incomplete");
  const m = Number(c.exp_month), y = Number(c.exp_year);
  if (!(m >= 1 && m <= 12) || !(y >= 2e3 && y <= 2100)) throw bad2("Card expiry is invalid");
  const [ty, tm] = today().split("-").map(Number);
  if (y < ty || y === ty && m < tm) throw bad2("This card has expired");
  if (!String(c.holder || "").trim()) throw bad2("Name on card is required");
  return { brand: c.brand, last4: String(c.last4), exp_month: m, exp_year: y, holder: String(c.holder).trim().slice(0, 80), token: String(c.token || "").slice(0, 64) || "tok_" + Math.random().toString(36).slice(2, 14) };
}
async function saveCard(customerId, c) {
  const card = checkCard(c);
  const id = await insert("payment_cards", { customer_id: customerId, ...card, created_at: nowTs() });
  return await get("SELECT id, brand, last4, exp_month, exp_year, holder FROM payment_cards WHERE id=?", [id]);
}
async function listCards(customerId) {
  return await all("SELECT id, brand, last4, exp_month, exp_year, holder FROM payment_cards WHERE customer_id=? ORDER BY id DESC", [customerId]);
}

// server/analytics.js
async function demandHistory(days, end) {
  end = end || today();
  const start = addDays(end, -days);
  const weeks = Math.round(days / 7);
  const rows = await all(`SELECT item_id, substr(ts,1,10) AS d, SUM(-qty) AS usage
    FROM inv_txns WHERE type IN ('sale','production_issue','return') AND substr(ts,1,10) > @start AND substr(ts,1,10) <= @end
    GROUP BY item_id, substr(ts,1,10)`, { start, end });
  const map = {};
  for (const r of rows) {
    const wk = Math.floor(daysBetween(r.d, end) / 7);
    if (!map[r.item_id]) map[r.item_id] = new Array(weeks).fill(0);
    if (wk >= 0 && wk < weeks) map[r.item_id][wk] += r.usage;
  }
  return { map, weeks, days: weeks * 7, start, end };
}
async function sumMap(sql, params) {
  const m = {};
  for (const r of await all(sql, params)) m[r.k] = r.v;
  return m;
}
async function stockMaps() {
  const [onHand2, onOrder, inProd, committed2, made] = await Promise.all([
    sumMap(`SELECT i.item_id AS k, SUM(i.qty) AS v FROM inventory i JOIN locations l ON l.id=i.location_id WHERE l.sellable=1 GROUP BY i.item_id`),
    sumMap(`SELECT l.item_id AS k, SUM(l.qty_ordered-l.qty_received) AS v FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id WHERE p.status IN ('Order Sent','Partially Received') GROUP BY l.item_id`),
    sumMap(`SELECT item_id AS k, SUM(CASE WHEN status='Planned' THEN qty_planned ELSE qty_started END) AS v FROM production_orders WHERE status IN ('Planned','In Progress') GROUP BY item_id`),
    sumMap(`SELECT l.item_id AS k, SUM(l.qty) AS v FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.status='Order Placed' GROUP BY l.item_id`),
    sumMap(`SELECT parent_id AS k, COUNT(*) AS v FROM boms GROUP BY parent_id`)
  ]);
  return { onHand: onHand2, onOrder, inProd, committed: committed2, made };
}
async function policy(opts = {}) {
  const days = await settingNum("history_days", 182);
  const hist = await demandHistory(days);
  const z = zFromServiceLevel(await settingNum("service_level", 95) / 100);
  const orderCost = await settingNum("ordering_cost", 85);
  const setupCost = await settingNum("setup_cost", 40);
  const holdRate = await settingNum("holding_cost_rate", 24) / 100;
  const R = await settingNum("review_period_days", 14);
  const items = await all(`SELECT i.*, s.name AS supplier_name FROM items i LEFT JOIN suppliers s ON s.id=i.supplier_id WHERE i.active=1 ${opts.itemId ? "AND i.id=" + Number(opts.itemId) : ""} ORDER BY i.sku`);
  const today2 = today();
  const sm = await stockMaps();
  return items.map((it) => {
    const weekly = (hist.map[it.id] || new Array(hist.weeks).fill(0)).slice().reverse();
    const total = weekly.reduce((s, x) => s + x, 0);
    const d = total / hist.days;
    const sdW = stdev(weekly);
    const sdD = sdW / Math.sqrt(7);
    const L = it.lead_time_days || 1;
    const isMade = !!sm.made[it.id];
    const ss = z * sdD * Math.sqrt(L);
    const rop = Math.ceil(d * L + ss);
    const D = d * 365;
    const H = holdRate * (it.avg_cost || 0);
    const K = isMade ? setupCost : orderCost;
    const eoq = D > 0 && H > 0 ? Math.max(1, Math.round(Math.sqrt(2 * D * K / H))) : 0;
    const T = R + L;
    const orderUpTo = Math.ceil(d * T + z * sdD * Math.sqrt(T));
    const onHand2 = sm.onHand[it.id] || 0;
    const onOrd = (isMade ? sm.inProd[it.id] : sm.onOrder[it.id]) || 0;
    const comm = sm.committed[it.id] || 0;
    const ip = onHand2 + onOrd - comm;
    const storedRop = it.reorder_point;
    const trigger = ip <= storedRop;
    const qtyCont = trigger ? eoq > 0 ? eoq * Math.ceil((storedRop - ip + 1) / eoq) : Math.max(1, storedRop - ip + 1) : 0;
    const qtyPeriodic = Math.max(0, orderUpTo - ip);
    const daysToRop = d > 0 ? Math.floor((ip - storedRop) / d) : null;
    const orderBy = trigger ? today2 : daysToRop !== null ? addDays(today2, daysToRop) : null;
    const daysSupply = d > 0 ? onHand2 / d : null;
    const annualOrdering = eoq ? D / eoq * K : 0;
    const annualHolding = eoq ? eoq / 2 * H : 0;
    return {
      id: it.id,
      sku: it.sku,
      name: it.name,
      category: it.category,
      kind: it.kind,
      art: it.art,
      image: it.image,
      supplier: it.supplier_name,
      made_in_house: isMade,
      uom: it.uom,
      avg_cost: it.avg_cost,
      price: it.price,
      lead_time_days: L,
      history_weeks: hist.weeks,
      weekly_usage: weekly,
      total_usage: total,
      avg_daily: r4(d),
      avg_weekly: r2(d * 7),
      sd_weekly: r2(sdW),
      sd_daily: r4(sdD),
      z: r2(z),
      annual_demand: Math.round(D),
      lead_time_demand: r2(d * L),
      safety_stock: Math.ceil(ss),
      rop_recommended: rop,
      reorder_point: storedRop,
      ordering_cost: K,
      holding_cost_unit: r2(H),
      eoq,
      annual_ordering_cost: r2(annualOrdering),
      annual_holding_cost: r2(annualHolding),
      review_period: R,
      order_up_to: orderUpTo,
      on_hand: onHand2,
      on_order: onOrd,
      committed: comm,
      inventory_position: ip,
      reorder_now: trigger,
      suggested_qty: qtyCont,
      periodic_qty: qtyPeriodic,
      order_by: orderBy,
      stockout_date: d > 0 ? addDays(today2, Math.floor(onHand2 / d)) : null,
      days_of_supply: daysSupply === null ? null : r2(daysSupply),
      last_review_date: it.last_review_date,
      supplier_id: it.supplier_id
    };
  });
}
async function mrp(opts = {}) {
  const weeks = Number(opts.weeks || await settingNum("mrp_weeks", 4));
  const netParent = opts.netParent !== false;
  const today2 = today();
  const w1 = mondayOf(today2);
  const buckets = [{ label: "Past due", start: null, end: addDays(w1, -1) }];
  for (let k = 0; k < weeks; k++) buckets.push({ label: `Wk ${k + 1}`, start: addDays(w1, 7 * k), end: addDays(w1, 7 * k + 6) });
  const idxOf = (date) => {
    if (!date) return 1;
    if (date < w1) return 0;
    const i = Math.floor(daysBetween(w1, date) / 7) + 1;
    return i <= weeks ? i : null;
  };
  const n = weeks + 1;
  const zero = () => new Array(n).fill(0);
  const ltWeeks = (days) => Math.ceil((days || 0) / 7);
  const lotSize = (net, q) => q > 0 ? Math.ceil(net / q) * q : net;
  const sm = await stockMaps();
  const itemsById = Object.fromEntries((await all("SELECT * FROM items")).map((i) => [i.id, i]));
  const supName = Object.fromEntries((await all("SELECT id, name FROM suppliers")).map((x) => [x.id, x.name]));
  function runGrid(rec) {
    const poh = zero(), net = zero(), por = zero(), rel = zero(), relDates = new Array(n).fill(null);
    const beyond = (rec.beyond || []).map((b) => ({ ...b }));
    rec.expedite = [];
    for (const pg of rec.pegging) delete pg.left;
    let prev = rec.on_hand;
    for (let t = 0; t < n; t++) {
      let avail = prev + rec.scheduled[t] - rec.gross[t];
      if (avail < 0) {
        let short = -avail;
        const needBy = t === 0 ? today2 : rec.need_dates[t] || buckets[t].start || today2;
        const flag = (ref, qty, from) => {
          const e = rec.expedite.find((x) => x.ref === ref);
          if (e) {
            e.qty = r4(e.qty + qty);
            if (needBy < e.need_date) e.need_date = needBy;
          } else rec.expedite.push({ ref, qty: r4(qty), from, to: buckets[t].label, need_date: needBy });
          const pg = rec.pegging.find((x) => x.ref === ref && x.receipt);
          if (pg) pg.expedite = true;
        };
        for (let u = t + 1; u < n && short > 1e-9; u++) {
          if (rec.scheduled[u] <= 0) continue;
          for (const pg of rec.pegging) {
            if (short <= 1e-9) break;
            if (!pg.receipt || pg.bucket !== u) continue;
            pg.left = pg.left === void 0 ? pg.qty : pg.left;
            const take = Math.min(pg.left, short, rec.scheduled[u]);
            if (take <= 0) continue;
            pg.left -= take;
            rec.scheduled[u] -= take;
            rec.scheduled[t] += take;
            short -= take;
            flag(pg.ref, take, buckets[u].label);
          }
        }
        for (const b of beyond) {
          if (short <= 1e-9) break;
          const take = Math.min(b.qty, short);
          if (take <= 0) continue;
          b.qty -= take;
          rec.scheduled[t] += take;
          short -= take;
          flag(b.ref, take, "after horizon");
        }
        avail = prev + rec.scheduled[t] - rec.gross[t];
      }
      if (avail < 0) {
        net[t] = -avail;
        por[t] = lotSize(-avail, rec.lot_size);
        const r = t - rec.lt_weeks;
        const ri = r < 0 ? 0 : r;
        rel[ri] += por[t];
        const needDate = rec.need_dates[t] || (buckets[t].start || today2);
        const orderBy = addDays(needDate, -rec.lead_time_days);
        relDates[ri] = relDates[ri] && relDates[ri] < orderBy ? relDates[ri] : orderBy;
        rec.planned.push({ bucket: t, release_bucket: ri, qty: por[t], need_date: needDate, order_by: orderBy, late: orderBy < today2 });
      }
      poh[t] = avail + por[t];
      prev = poh[t];
    }
    for (const pg of rec.pegging) delete pg.left;
    Object.assign(rec, { projected: poh, net, planned_receipts: por, planned_releases: rel, release_dates: relDates });
    return rec;
  }
  const parents = await all(`SELECT DISTINCT i.* FROM items i JOIN boms b ON b.parent_id=i.id WHERE i.active=1 ORDER BY i.sku`);
  const parentRecs = [];
  for (const p of parents) {
    const rec = {
      id: p.id,
      sku: p.sku,
      name: p.name,
      level: 0,
      uom: p.uom,
      lead_time_days: p.lead_time_days,
      lt_weeks: ltWeeks(p.lead_time_days),
      lot_size: p.lot_size || 0,
      on_hand: netParent ? sm.onHand[p.id] || 0 : 0,
      gross: zero(),
      scheduled: zero(),
      need_dates: new Array(n).fill(null),
      pegging: [],
      planned: [],
      source: "Make (work order)",
      art: p.art
    };
    const sos = await all(`SELECT o.number, o.requested_date, o.order_date, c.name AS customer, l.qty FROM so_lines l JOIN sales_orders o ON o.id=l.order_id
      LEFT JOIN customers c ON c.id=o.customer_id WHERE o.status='Order Placed' AND l.item_id=? ORDER BY o.requested_date`, [p.id]);
    for (const s of sos) {
      const date = s.requested_date || dateOf(s.order_date);
      const i = idxOf(date);
      if (i === null) continue;
      rec.gross[i] += s.qty;
      rec.need_dates[i] = rec.need_dates[i] && rec.need_dates[i] < date ? rec.need_dates[i] : date;
      rec.pegging.push({ ref: s.number, customer: s.customer, qty: s.qty, date, bucket: i });
    }
    if (netParent) {
      const wos = await all(`SELECT number, status, due_date, qty_planned, qty_started FROM production_orders WHERE item_id=? AND status IN ('Planned','In Progress')`, [p.id]);
      rec.beyond = [];
      for (const w of wos) {
        const i = idxOf(w.due_date);
        if (i === null) {
          const q = w.status === "Planned" ? w.qty_planned : w.qty_started;
          rec.beyond.push({ ref: w.number, qty: q });
          rec.pegging.push({ ref: w.number, customer: `Scheduled receipt (${w.status}) \u2014 due after the horizon`, qty: q, date: w.due_date, bucket: null, receipt: true });
          continue;
        }
        rec.scheduled[Math.max(1, i)] += w.status === "Planned" ? w.qty_planned : w.qty_started;
        rec.pegging.push({ ref: w.number, customer: `Scheduled receipt (${w.status})`, qty: w.status === "Planned" ? w.qty_planned : w.qty_started, date: w.due_date, bucket: Math.max(1, i), receipt: true });
      }
    }
    parentRecs.push(runGrid(rec));
  }
  const compMap = {};
  const comp = (id) => {
    if (!compMap[id]) {
      const c = itemsById[id];
      compMap[id] = {
        id: c.id,
        sku: c.sku,
        name: c.name,
        level: 1,
        uom: c.uom,
        lead_time_days: c.lead_time_days,
        lt_weeks: ltWeeks(c.lead_time_days),
        lot_size: c.lot_size || 0,
        on_hand: sm.onHand[c.id] || 0,
        gross: zero(),
        scheduled: zero(),
        need_dates: new Array(n).fill(null),
        pegging: [],
        planned: [],
        source: "Buy (purchase order)",
        supplier_id: c.supplier_id,
        supplier: supName[c.supplier_id] || null,
        art: c.art,
        avg_cost: c.avg_cost,
        parents: /* @__PURE__ */ new Set()
      };
    }
    return compMap[id];
  };
  for (const pr of parentRecs) {
    const bom = await bomOf(pr.id);
    for (const pl of pr.planned) {
      for (const b of bom) {
        const c = comp(b.component_id);
        const q = pl.qty * b.qty_per;
        const date = pl.order_by < today2 ? today2 : pl.order_by;
        c.gross[pl.release_bucket] += q;
        c.need_dates[pl.release_bucket] = c.need_dates[pl.release_bucket] && c.need_dates[pl.release_bucket] < date ? c.need_dates[pl.release_bucket] : date;
        c.pegging.push({ ref: `${pr.sku} planned order`, customer: `${pl.qty} \xD7 ${pr.name} \xD7 ${b.qty_per} per`, qty: r4(q), date, bucket: pl.release_bucket });
        c.parents.add(pr.sku);
      }
    }
  }
  const firm = await all(`SELECT w.*, i.lead_time_days, i.sku AS psku, i.name AS pname FROM production_orders w JOIN items i ON i.id=w.item_id WHERE w.status='Planned'`);
  for (const w of firm) {
    const start = addDays(w.due_date, -(w.lead_time_days || 0));
    const i = idxOf(start);
    if (i === null) continue;
    for (const b of await bomOf(w.item_id)) {
      const c = comp(b.component_id);
      const q = w.qty_planned * b.qty_per;
      c.gross[i] += q;
      const date = start < today2 ? today2 : start;
      c.need_dates[i] = c.need_dates[i] && c.need_dates[i] < date ? c.need_dates[i] : date;
      c.pegging.push({ ref: w.number, customer: `Firm work order: ${w.qty_planned} \xD7 ${w.pname}`, qty: r4(q), date, bucket: i });
      c.parents.add(w.psku);
    }
  }
  for (const b of await all("SELECT DISTINCT component_id FROM boms")) comp(b.component_id);
  const openLines = await all(`SELECT l.item_id, p.number, p.status, p.expected_date, p.order_date, s.lead_time_days, l.qty_ordered-l.qty_received AS rem FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id
      LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE p.status IN ('Draft','Order Sent','Partially Received') AND l.qty_ordered>l.qty_received`);
  const compRecs = Object.values(compMap).map((c) => {
    const pos = openLines.filter((x) => x.item_id === c.id);
    c.beyond = [];
    for (const p of pos) {
      const exp = p.status === "Draft" ? addDays(today2, p.lead_time_days || c.lead_time_days || 14) : p.expected_date;
      const label = p.status === "Draft" ? "Draft PO (not sent yet)" : "Open PO (scheduled receipt)";
      let i = idxOf(exp);
      if (i === null) {
        c.beyond.push({ ref: p.number, qty: p.rem });
        c.pegging.push({ ref: p.number, customer: `${label} \u2014 due after the horizon`, qty: p.rem, date: exp, bucket: null, receipt: true });
        continue;
      }
      const late = i === 0;
      if (late) i = 1;
      c.scheduled[i] += p.rem;
      c.pegging.push({ ref: p.number, customer: late ? "Open PO \u2014 overdue, expected this week" : label, qty: p.rem, date: exp, bucket: i, receipt: true });
    }
    c.parents = [...c.parents];
    return runGrid(c);
  });
  compRecs.sort((a, b) => a.sku.localeCompare(b.sku));
  const suggestions = [];
  for (const r of [...parentRecs, ...compRecs]) {
    for (const pl of r.planned) {
      suggestions.push({
        item_id: r.id,
        sku: r.sku,
        name: r.name,
        level: r.level,
        action: r.level === 0 ? "Work order" : "Purchase order",
        supplier_id: r.supplier_id || null,
        supplier: r.supplier || null,
        qty: r4(pl.qty),
        need_date: pl.need_date,
        order_by: pl.order_by,
        late: pl.late,
        release_bucket: buckets[pl.release_bucket].label,
        uom: r.uom,
        est_cost: r.avg_cost ? r2(r.avg_cost * pl.qty) : null
      });
    }
  }
  suggestions.sort((a, b) => a.order_by.localeCompare(b.order_by));
  return { today: today2, week1: w1, weeks, net_parent: netParent, buckets, parents: parentRecs, components: compRecs, suggestions };
}
async function pnl(from, to) {
  const sales = await get(`SELECT COALESCE(SUM(l.qty*l.unit_price),0) AS gross, COALESCE(SUM(l.qty*l.unit_price*l.discount_pct/100.0),0) AS disc,
      COALESCE(SUM(l.qty*l.unit_cost),0) AS cogs, COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(l.qty),0) AS units
    FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to`, { from, to });
  const tax = await val(`SELECT COALESCE(SUM(tax),0) FROM sales_orders WHERE fulfilled_date IS NOT NULL AND substr(fulfilled_date,1,10) BETWEEN @from AND @to`, { from, to });
  const ret = await get(`SELECT COALESCE(SUM(refund),0) AS refund, COALESCE(SUM(tax_refund),0) AS tax_refund, COALESCE(SUM(cogs_reversed),0) AS cogs_rev, COUNT(*) AS n
    FROM returns WHERE substr(date,1,10) BETWEEN @from AND @to`, { from, to });
  const shrink = -(await val(`SELECT COALESCE(SUM(value),0) FROM inv_txns WHERE type='adjust' AND substr(ts,1,10) BETWEEN @from AND @to`, { from, to }) || 0);
  const scrap = await val(`SELECT COALESCE(SUM(scrap_cost),0) FROM production_orders WHERE status='Completed' AND substr(finish_time,1,10) BETWEEN @from AND @to`, { from, to }) || 0;
  const expenses = await all(`SELECT category, SUM(amount) AS amount FROM expenses WHERE date BETWEEN @from AND @to GROUP BY category ORDER BY amount DESC`, { from, to });
  const grossSales = r2(sales.gross), discounts = r2(sales.disc), returns = r2(ret.refund);
  const netSales = r2(grossSales - discounts - returns);
  const cogs = r2(sales.cogs - ret.cogs_rev);
  const grossProfit = r2(netSales - cogs);
  const opex = [
    ...expenses.map((e) => ({ label: e.category, amount: r2(e.amount) })),
    { label: "Inventory shrink, damage & write-offs", amount: r2(shrink), computed: true },
    { label: "Production scrap", amount: r2(scrap), computed: true }
  ];
  const totalOpex = r2(opex.reduce((s, e) => s + e.amount, 0));
  return {
    from,
    to,
    gross_sales: grossSales,
    discounts,
    returns,
    net_sales: netSales,
    cogs,
    cogs_sales: r2(sales.cogs),
    cogs_reversed: r2(ret.cogs_rev),
    gross_profit: grossProfit,
    gross_margin: netSales ? r4(grossProfit / netSales) : 0,
    opex,
    total_opex: totalOpex,
    operating_income: r2(grossProfit - totalOpex),
    net_margin: netSales ? r4((grossProfit - totalOpex) / netSales) : 0,
    sales_tax_collected: r2(tax - ret.tax_refund),
    orders: sales.orders,
    units: sales.units,
    return_count: ret.n
  };
}
async function monthlyPnl(months = 6) {
  const out = [];
  const t = parseDate(today());
  for (let k = months - 1; k >= 0; k--) {
    const d = new Date(t.getFullYear(), t.getMonth() - k, 1);
    const from = fmtDate(d);
    const to = fmtDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    const p = await pnl(from, to > today() ? today() : to);
    out.push({ month: from.slice(0, 7), label: d.toLocaleString("en-US", { month: "short", year: "2-digit" }), ...p });
  }
  return out;
}
async function inventoryValueAt(date, category) {
  return await val(`SELECT COALESCE(SUM(t.value),0) FROM inv_txns t ${category ? "JOIN items i ON i.id=t.item_id" : ""} WHERE substr(t.ts,1,10) <= @d ${category ? "AND i.category=@c" : ""}`, { d: date, c: category || null }) || 0;
}
async function valuation() {
  const rows = await all(`SELECT i.id, i.sku, i.name, i.category, i.kind, i.avg_cost, i.price, l.id AS loc_id, l.code AS loc_code, l.name AS loc_name, l.sellable, inv.qty
    FROM inventory inv JOIN items i ON i.id=inv.item_id JOIN locations l ON l.id=inv.location_id WHERE inv.qty<>0 ORDER BY i.sku, l.id`);
  const byItem = {}, byLoc = {}, byCat = {};
  let total = 0, retail = 0;
  for (const r of rows) {
    const v = r.qty * r.avg_cost;
    total += v;
    if (r.sellable) retail += r.qty * r.price;
    byItem[r.id] = byItem[r.id] || { id: r.id, sku: r.sku, name: r.name, category: r.category, avg_cost: r.avg_cost, price: r.price, qty: 0, value: 0, locs: {} };
    byItem[r.id].qty += r.qty;
    byItem[r.id].value += v;
    byItem[r.id].locs[r.loc_code] = r.qty;
    byLoc[r.loc_code] = byLoc[r.loc_code] || { code: r.loc_code, name: r.loc_name, qty: 0, value: 0 };
    byLoc[r.loc_code].qty += r.qty;
    byLoc[r.loc_code].value += v;
    byCat[r.category] = byCat[r.category] || { category: r.category, qty: 0, value: 0 };
    byCat[r.category].qty += r.qty;
    byCat[r.category].value += v;
  }
  const fix = (o) => Object.values(o).map((x) => ({ ...x, value: r2(x.value) })).sort((a, b) => b.value - a.value);
  return {
    method: "Weighted average cost",
    total: r2(total),
    retail_value: r2(retail),
    ledger_total: r2(await inventoryValueAt(today())),
    items: fix(byItem),
    locations: fix(byLoc),
    categories: fix(byCat)
  };
}
async function turnover(from, to) {
  const p = await pnl(from, to);
  const days = daysBetween(from, to) + 1;
  const points = [addDays(from, -1)];
  let d = parseDate(from);
  while (true) {
    const eom = fmtDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    if (eom >= to) break;
    points.push(eom);
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  }
  points.push(to);
  const deltas = await all(`SELECT substr(t.ts,1,10) AS d, i.category AS c, SUM(t.value) AS v FROM inv_txns t JOIN items i ON i.id=t.item_id GROUP BY substr(t.ts,1,10), i.category`);
  const valueAt = (date, cat) => deltas.reduce((acc, r) => acc + (r.d <= date && (!cat || r.c === cat) ? r.v : 0), 0);
  const snaps = points.map((x) => ({ date: x, value: r2(valueAt(x)) }));
  const avgInv = mean(snaps.map((s) => s.value));
  const turns = avgInv ? p.cogs / avgInv : 0;
  const annual = turns * 365 / days;
  const cats = await all(`SELECT i.category, -SUM(CASE WHEN t.type='sale' THEN t.value WHEN t.type='return' THEN t.value ELSE 0 END) AS cogs
    FROM inv_txns t JOIN items i ON i.id=t.item_id WHERE t.type IN ('sale','return') AND substr(t.ts,1,10) BETWEEN @from AND @to GROUP BY i.category`, { from, to });
  const byCat = cats.map((c) => {
    const avg = mean(points.map((x) => valueAt(x, c.category)));
    const t2 = avg ? c.cogs / avg * 365 / days : 0;
    return { category: c.category, cogs: r2(c.cogs), avg_inventory: r2(avg), annual_turns: r2(t2), days_on_hand: t2 ? Math.round(365 / t2) : null };
  }).sort((a, b) => b.annual_turns - a.annual_turns);
  return {
    from,
    to,
    days,
    cogs: p.cogs,
    gross_profit: p.gross_profit,
    snapshots: snaps,
    avg_inventory: r2(avgInv),
    period_turns: r2(turns),
    annual_turns: r2(annual),
    days_on_hand: annual ? Math.round(365 / annual) : null,
    gmroi: avgInv ? r2(p.gross_profit / avgInv * 365 / days) : 0,
    categories: byCat
  };
}
async function scorecards() {
  const grace = await settingNum("on_time_grace_days", 1);
  const today2 = today();
  const tKeep = await settingNum("score_keep", 88), tWatch = await settingNum("score_watch", 75);
  const [allPos, allLines, lastRecs, allPays] = await Promise.all([
    all(`SELECT * FROM purchase_orders WHERE status NOT IN ('Draft','Cancelled') ORDER BY order_date, id`),
    all("SELECT po_id, qty_ordered, qty_received, unit_cost FROM po_lines"),
    all("SELECT po_id, MAX(date) AS d FROM po_receipts GROUP BY po_id"),
    all("SELECT po_id, date FROM supplier_payments")
  ]);
  const group = (rows, k) => {
    const m = {};
    for (const r of rows) (m[r[k]] = m[r[k]] || []).push(r);
    return m;
  };
  const linesBy = group(allLines, "po_id"), paysBy = group(allPays, "po_id"), posBy = group(allPos, "supplier_id");
  const lastBy = Object.fromEntries(lastRecs.map((r) => [r.po_id, r.d]));
  return (await all("SELECT * FROM suppliers ORDER BY name")).map((s) => {
    const pos = posBy[s.id] || [];
    let onTime = 0, evaluated = 0, ordered = 0, received = 0, ltSum = 0, ltN = 0, owed = 0, overdue = 0, spend = 0, paidOnTime = 0, paidN = 0;
    let nextDue = null;
    const history = [];
    for (const p of pos) {
      const lines = linesBy[p.id] || [];
      const lastRec = lastBy[p.id] || null;
      const recVal = lines.reduce((x, l) => x + l.qty_received * l.unit_cost, 0);
      spend += recVal;
      const done = ["Received", "Closed"].includes(p.status) && lastRec;
      const overdueOpen = ["Order Sent", "Partially Received"].includes(p.status) && p.expected_date < addDays(today2, -grace);
      if (done || overdueOpen) {
        evaluated++;
        const delivered = done ? p.received_date || lastRec : null;
        const ok = delivered && daysBetween(p.expected_date, delivered) <= grace;
        if (ok) onTime++;
        ordered += lines.reduce((x, l) => x + l.qty_ordered, 0);
        received += lines.reduce((x, l) => x + l.qty_received, 0);
        if (delivered) {
          ltSum += daysBetween(p.order_date, delivered);
          ltN++;
        }
        history.push({ number: p.number, order_date: p.order_date, expected: p.expected_date, delivered, on_time: !!ok, actual_lt: delivered ? daysBetween(p.order_date, delivered) : null });
      }
      const bal = recVal - p.paid_amount;
      if (bal > 5e-3) {
        owed += bal;
        if (p.due_date && p.due_date < today2) overdue += bal;
        if (p.due_date && (!nextDue || p.due_date < nextDue.date)) nextDue = { date: p.due_date, po: p.number, amount: r2(bal) };
      }
      for (const pay of paysBy[p.id] || []) {
        paidN++;
        if (!p.due_date || pay.date <= p.due_date) paidOnTime++;
      }
    }
    const onTimeRate = evaluated ? onTime / evaluated : null;
    const fillRate = ordered ? received / ordered : null;
    const avgLt = ltN ? ltSum / ltN : null;
    const ltAccuracy = avgLt ? Math.min(1, s.lead_time_days / avgLt) : null;
    const score = evaluated ? Math.round(100 * (0.4 * (onTimeRate ?? 0) + 0.3 * (fillRate ?? 0) + 0.3 * (ltAccuracy ?? 0))) : null;
    const verdict = score === null ? "Not enough history" : score >= tKeep ? "Keep" : score >= tWatch ? "Watch" : "Replace";
    return {
      id: s.id,
      name: s.name,
      website: s.website,
      contact_name: s.contact_name,
      email: s.email,
      phone: s.phone,
      terms_label: s.terms_label,
      payment_terms_days: s.payment_terms_days,
      quoted_lead_days: s.lead_time_days,
      po_count: pos.length,
      evaluated,
      on_time_rate: onTimeRate === null ? null : r4(onTimeRate),
      avg_actual_lead_days: avgLt === null ? null : Math.round(avgLt * 10) / 10,
      lead_time_variance: avgLt === null ? null : Math.round((avgLt - s.lead_time_days) * 10) / 10,
      fill_rate: fillRate === null ? null : r4(fillRate),
      units_ordered: ordered,
      units_received: received,
      spend: r2(spend),
      owed: r2(owed),
      overdue: r2(overdue),
      next_due: nextDue,
      paid_on_time_rate: paidN ? r4(paidOnTime / paidN) : null,
      score,
      verdict,
      history: history.slice(-12)
    };
  });
}
async function productionReport(from, to) {
  const orders = await all(`SELECT w.*, i.name AS item_name, i.sku, l.name AS location_name FROM production_orders w JOIN items i ON i.id=w.item_id LEFT JOIN locations l ON l.id=w.location_id
    WHERE w.status='Completed' AND substr(w.finish_time,1,10) BETWEEN @from AND @to ORDER BY w.finish_time DESC`, { from, to });
  const started = orders.reduce((s, o) => s + o.qty_started, 0);
  const good = orders.reduce((s, o) => s + o.qty_good, 0);
  const scrap = orders.reduce((s, o) => s + o.qty_scrapped, 0);
  const rework = orders.reduce((s, o) => s + o.qty_reworked, 0);
  const cycle = orders.filter((o) => o.start_time && o.finish_time).map((o) => hoursBetween(o.start_time, o.finish_time));
  const onTime = orders.filter((o) => dateOf(o.finish_time) <= o.due_date).length;
  const days = daysBetween(from, to) + 1;
  const reasons = {};
  for (const o of orders) {
    if (o.qty_scrapped) {
      const k = o.scrap_reason;
      reasons[k] = reasons[k] || { code: k, label: reasonLabel("scrap", k), type: "Scrap", qty: 0, cost: 0 };
      reasons[k].qty += o.qty_scrapped;
      reasons[k].cost += o.scrap_cost;
    }
    if (o.qty_reworked) {
      const k = o.rework_reason;
      reasons[k] = reasons[k] || { code: k, label: reasonLabel("rework", k), type: "Rework", qty: 0, cost: 0 };
      reasons[k].qty += o.qty_reworked;
    }
  }
  const byItem = {};
  for (const o of orders) {
    const b = byItem[o.item_id] = byItem[o.item_id] || { sku: o.sku, name: o.item_name, orders: 0, started: 0, good: 0, scrapped: 0, reworked: 0, cost: 0 };
    b.orders++;
    b.started += o.qty_started;
    b.good += o.qty_good;
    b.scrapped += o.qty_scrapped;
    b.reworked += o.qty_reworked;
    b.cost += o.component_cost;
  }
  return {
    from,
    to,
    orders,
    metrics: {
      orders_completed: orders.length,
      units_started: started,
      units_good: good,
      units_scrapped: scrap,
      units_reworked: rework,
      yield: started ? r4(good / started) : null,
      first_pass_yield: started ? r4((good - rework) / started) : null,
      scrap_rate: started ? r4(scrap / started) : null,
      rework_rate: started ? r4(rework / started) : null,
      avg_cycle_hours: cycle.length ? Math.round(mean(cycle) * 10) / 10 : null,
      on_time_rate: orders.length ? r4(onTime / orders.length) : null,
      throughput_per_week: r2(good / days * 7),
      scrap_cost: r2(orders.reduce((s, o) => s + o.scrap_cost, 0)),
      avg_unit_cost: good ? r2(orders.reduce((s, o) => s + o.unit_cost * o.qty_good, 0) / good) : null
    },
    reasons: Object.values(reasons).map((r) => ({ ...r, cost: r2(r.cost) })).sort((a, b) => b.qty - a.qty),
    by_item: Object.values(byItem).map((b) => ({ ...b, cost: r2(b.cost), yield: b.started ? r4(b.good / b.started) : null }))
  };
}
async function salesByPeriod(from, to, group = "day") {
  const keyOf = (d) => group === "month" ? d.slice(0, 7) : group === "week" ? mondayOf(d) : d;
  const sales = await all(`SELECT substr(o.fulfilled_date,1,10) AS d, COUNT(DISTINCT o.id) AS orders, SUM(l.qty) AS units, SUM(l.qty*l.unit_price*(1-l.discount_pct/100.0)) AS sales, SUM(l.qty*l.unit_cost) AS cogs
    FROM sales_orders o JOIN so_lines l ON l.order_id=o.id WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to GROUP BY substr(o.fulfilled_date,1,10)`, { from, to });
  const rets = await all(`SELECT substr(date,1,10) AS d, SUM(refund) AS refund, SUM(cogs_reversed) AS cogs FROM returns WHERE substr(date,1,10) BETWEEN @from AND @to GROUP BY substr(date,1,10)`, { from, to });
  const agg = {};
  const slot = (k) => agg[k] = agg[k] || { orders: 0, units: 0, sales: 0, cogs: 0, refund: 0, rcogs: 0 };
  for (const r of sales) {
    const a = slot(keyOf(r.d));
    a.orders += r.orders;
    a.units += r.units;
    a.sales += r.sales;
    a.cogs += r.cogs;
  }
  for (const r of rets) {
    const a = slot(keyOf(r.d));
    a.refund += r.refund;
    a.rcogs += r.cogs;
  }
  return Object.keys(agg).sort().map((k) => {
    const a = agg[k];
    const net = a.sales - a.refund, cogs = a.cogs - a.rcogs;
    return { period: k, orders: a.orders, units: a.units, gross_sales: r2(a.sales), returns: r2(a.refund), net_sales: r2(net), cogs: r2(cogs), gross_profit: r2(net - cogs), margin: net ? r4((net - cogs) / net) : 0 };
  });
}
async function topItems(from, to, limit = 10) {
  return (await all(`SELECT i.id, i.sku, i.name, i.category, i.art, i.image, SUM(l.qty - l.returned_qty) AS units,
      SUM((l.qty - l.returned_qty)*l.unit_price*(1-l.discount_pct/100.0)) AS revenue, SUM((l.qty - l.returned_qty)*l.unit_cost) AS cogs
    FROM so_lines l JOIN sales_orders o ON o.id=l.order_id JOIN items i ON i.id=l.item_id
    WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to GROUP BY i.id ORDER BY revenue DESC LIMIT @lim`, { from, to, lim: Number(limit) })).map((r) => ({ ...r, revenue: r2(r.revenue), cogs: r2(r.cogs), gross_profit: r2(r.revenue - r.cogs), margin: r.revenue ? r4((r.revenue - r.cogs) / r.revenue) : 0 }));
}
async function lowStock() {
  return (await policy()).filter((p) => p.reorder_now || p.on_hand <= p.reorder_point).sort((a, b) => (a.order_by || "").localeCompare(b.order_by || ""));
}
async function inventoryByLocation() {
  const locs = await all("SELECT * FROM locations ORDER BY id");
  const items = await all("SELECT id, sku, name, category, avg_cost, reorder_point, uom, art, image FROM items WHERE active=1 ORDER BY category, sku");
  const inv = await all("SELECT * FROM inventory");
  const sm = await stockMaps();
  const m = {};
  for (const r of inv) m[`${r.item_id}:${r.location_id}`] = r.qty;
  return { locations: locs, rows: items.map((i) => {
    const q = Object.fromEntries(locs.map((l) => [l.id, m[`${i.id}:${l.id}`] || 0]));
    const total = Object.values(q).reduce((s, x) => s + x, 0);
    return { ...i, qty: q, total, committed: sm.committed[i.id] || 0, on_order: sm.onOrder[i.id] || 0, value: r2(total * i.avg_cost) };
  }) };
}
async function returnsAnalysis(from, to) {
  const rows = await all(`SELECT rl.reason_code, SUM(rl.qty) AS units, SUM(rl.qty*rl.unit_price) AS value, COUNT(DISTINCT rl.return_id) AS returns
    FROM return_lines rl JOIN returns r ON r.id=rl.return_id WHERE substr(r.date,1,10) BETWEEN @from AND @to GROUP BY rl.reason_code ORDER BY units DESC`, { from, to });
  const sold = await val(`SELECT COALESCE(SUM(l.qty),0) FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to`, { from, to }) || 0;
  const units = rows.reduce((s, r) => s + r.units, 0), qual = rows.filter((r) => isQualityReason(r.reason_code)).reduce((s, r) => s + r.units, 0);
  return {
    reasons: rows.map((r) => ({ ...r, value: r2(r.value), label: reasonLabel("return", r.reason_code), quality: isQualityReason(r.reason_code) })),
    units_returned: units,
    quality_units: qual,
    units_sold: sold,
    return_rate: sold ? r4(units / sold) : 0,
    quality_rate: sold ? r4(qual / sold) : 0
  };
}
async function dashboard() {
  const today2 = today();
  const mStart = today2.slice(0, 8) + "01";
  const pToday = await pnl(today2, today2), pMonth = await pnl(mStart, today2);
  const booked = await get(`SELECT COALESCE(SUM(subtotal - discount),0) AS amount, COUNT(*) AS n FROM sales_orders
    WHERE status <> 'Cancelled' AND channel <> 'Exchange' AND substr(order_date,1,10) = @t`, { t: today2 });
  const last30 = await pnl(addDays(today2, -29), today2), prev30 = await pnl(addDays(today2, -59), addDays(today2, -30));
  const pol = await policy();
  const reorder = pol.filter((p) => p.reorder_now).sort((a, b) => a.inventory_position / Math.max(1, a.reorder_point) - b.inventory_position / Math.max(1, b.reorder_point));
  const val2 = await valuation();
  const turn = await turnover(addDays(today2, -179), today2);
  const openOrders = await val("SELECT COUNT(*) FROM sales_orders WHERE status='Order Placed'");
  const backorders = await all(`SELECT o.number, o.id, c.name AS customer, i.name, l.backorder_qty, l.eta_date FROM so_lines l JOIN sales_orders o ON o.id=l.order_id JOIN items i ON i.id=l.item_id
    LEFT JOIN customers c ON c.id=o.customer_id WHERE o.status='Order Placed' AND l.backorder_qty>0 ORDER BY l.eta_date`);
  const latePOs = await all(`SELECT p.id, p.number, s.name AS supplier, p.expected_date FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id
    WHERE p.status IN ('Order Sent','Partially Received') AND p.expected_date < @t ORDER BY p.expected_date`, { t: today2 });
  const openPOs = await val("SELECT COUNT(*) FROM purchase_orders WHERE status IN ('Order Sent','Partially Received')");
  const due7 = await all(`SELECT p.number, s.name AS supplier, p.due_date, p.total, p.paid_amount FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id WHERE p.due_date IS NOT NULL AND p.due_date <= @d AND p.status IN ('Received','Partially Received')`, { d: addDays(today2, 7) });
  const trend = await salesByPeriod(addDays(mondayOf(today2), -7 * 25), today2, "week");
  const mrpRes = await mrp();
  const cards = await scorecards();
  const recs = [];
  for (const r of reorder.slice(0, 6)) recs.push({ type: "reorder", text: `Reorder ${r.suggested_qty} \xD7 ${r.name} (EOQ ${r.eoq}) \u2014 position ${r.inventory_position} \u2264 ROP ${r.reorder_point}`, item_id: r.id, order_by: r.order_by });
  for (const s of mrpRes.suggestions.filter((x) => x.late).slice(0, 4)) recs.push({ type: "mrp", text: `MRP: ${s.action} for ${s.qty} ${s.uom} ${s.name} was due ${s.order_by} \u2014 expedite`, item_id: s.item_id, order_by: s.order_by });
  for (const p of pol.filter((p2) => Math.abs(p2.rop_recommended - p2.reorder_point) >= Math.max(2, p2.reorder_point * 0.25)).slice(0, 4)) recs.push({ type: "policy", text: `Update ${p.name} reorder point ${p.reorder_point} \u2192 ${p.rop_recommended} (demand changed)`, item_id: p.id });
  for (const c of cards.filter((c2) => c2.verdict === "Replace" || c2.verdict === "Watch")) recs.push({ type: "supplier", text: `${c.name}: score ${c.score} (${c.verdict}) \u2014 on-time ${Math.round(c.on_time_rate * 100)}%, fill ${Math.round(c.fill_rate * 100)}%`, supplier_id: c.id });
  return {
    today: today2,
    sales_today: pToday.net_sales,
    orders_today: pToday.orders,
    booked_today: r2(booked.amount),
    booked_orders_today: booked.n,
    mtd: pMonth,
    last30,
    prev30,
    inventory_value: val2.total,
    retail_value: val2.retail_value,
    turnover: turn,
    open_orders: openOrders,
    backorders,
    reorder_count: reorder.length,
    reorder: reorder.slice(0, 8),
    late_pos: latePOs,
    open_pos: openPOs,
    payables_due: due7,
    trend,
    recommendations: recs,
    mrp_late: mrpRes.suggestions.filter((s) => s.late).length,
    mrp_actions: mrpRes.suggestions.length,
    pending_inquiries: await val("SELECT COUNT(*) FROM inquiries WHERE status='Open'"),
    activity: await all("SELECT * FROM activity ORDER BY id DESC LIMIT 12"),
    top: await topItems(addDays(today2, -29), today2, 5)
  };
}

// server/auth.js
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_buffer = require("node:buffer");
function hashPassword(pw) {
  const salt = import_node_crypto.default.randomBytes(16).toString("hex");
  const hash = import_node_crypto.default.scryptSync(String(pw), salt, 32).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  const h = import_node_crypto.default.scryptSync(String(pw), salt, 32).toString("hex");
  return import_node_crypto.default.timingSafeEqual(import_node_buffer.Buffer.from(h, "hex"), import_node_buffer.Buffer.from(hash, "hex"));
}
async function createSession(userId) {
  const token = import_node_crypto.default.randomBytes(24).toString("hex");
  await insert("sessions", { token, user_id: userId, created_at: nowTs() });
  return token;
}
async function userFromToken(token) {
  if (!token) return null;
  return await get(`SELECT u.id, u.email, u.name, u.role, u.customer_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?`, [token]) || null;
}
function parseCookies(header) {
  const out = {};
  (header || "").split(";").forEach((p) => {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

// public/js/calendar.js
var pad2 = (n) => String(n).padStart(2, "0");
var iso = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
var dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
function nthWeekday(y, m, weekday, n) {
  if (n > 0) {
    const first = dow(y, m, 1);
    return 1 + (weekday - first + 7) % 7 + (n - 1) * 7;
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - (dow(y, m, last) - weekday + 7) % 7;
}
function addDaysIso(s, n) {
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
var cache = {};
function holidays(year) {
  if (cache[year]) return cache[year];
  const out = {};
  const add = (m, d, name, observe) => {
    out[iso(year, m, d)] = name;
    if (!observe) return;
    const w = dow(year, m, d);
    if (w === 6) out[addDaysIso(iso(year, m, d), -1)] = `${name} (observed)`;
    if (w === 0) out[addDaysIso(iso(year, m, d), 1)] = `${name} (observed)`;
  };
  add(1, 1, "New Year's Day", true);
  add(1, nthWeekday(year, 1, 1, 3), "Martin Luther King Jr. Day");
  add(2, nthWeekday(year, 2, 1, 3), "Presidents' Day");
  add(5, nthWeekday(year, 5, 1, -1), "Memorial Day");
  add(6, 19, "Juneteenth", true);
  add(7, 4, "Independence Day", true);
  add(7, 24, "Pioneer Day (Utah)", true);
  add(9, nthWeekday(year, 9, 1, 1), "Labor Day");
  const tg = nthWeekday(year, 11, 4, 4);
  add(11, tg, "Thanksgiving Day");
  add(11, tg + 1, "Day after Thanksgiving");
  add(12, 24, "Christmas Eve");
  add(12, 25, "Christmas Day", true);
  add(12, 31, "New Year's Eve");
  return cache[year] = out;
}
function closedReason(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return "Invalid date";
  const [y, m, d] = s.split("-").map(Number);
  const w = dow(y, m, d);
  if (w === 6) return "Saturday \u2014 closed";
  if (w === 0) return "Sunday \u2014 closed";
  const h = holidays(y)[s];
  return h ? `${h} \u2014 closed` : null;
}

// server/app.js
function createApp(opts = {}) {
  const broadcast = opts.broadcast || (async () => {
  });
  const onlineCount = opts.onlineCount || (() => 0);
  const app = (0, import_express.default)();
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Auth-Token, Authorization, apikey, x-client-info");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.use(import_express.default.json({ limit: "15mb" }));
  async function currentUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = req.headers["x-auth-token"] || cookies.vh_token;
    return await userFromToken(token);
  }
  app.use(async (req, res, next) => {
    try {
      req.user = await currentUser(req);
    } catch (e) {
      console.error(e);
      req.user = null;
    }
    next();
  });
  const STAFF = ["manager", "associate"];
  const need = (roles) => (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Please sign in" });
    if (roles && !roles.includes(req.user.role)) return res.status(403).json({ error: "Your role does not have access to this function" });
    next();
  };
  const staff = need(STAFF), manager = need(["manager"]), anyUser = need();
  const ctx = (req) => ({ user: req.user });
  const tokenOf = (req) => req.headers["x-auth-token"] || parseCookies(req.headers.cookie).vh_token;
  const h = (fn) => async (req, res) => {
    try {
      const r = await fn(req, res);
      if (r !== void 0 && !res.headersSent) res.json(r);
    } catch (e) {
      if (!res.headersSent) res.status(e.status || 500).json({ error: e.message });
      if (!e.status) console.error(e);
    }
  };
  const mut = (topic, fn) => async (req, res) => {
    try {
      const r = await fn(req, res);
      scheduleSave();
      try {
        await broadcast({ type: "change", topic, by: req.user ? req.user.name : "Customer", summary: r && (r.number || r.sku || r.message) || "" });
      } catch (_) {
      }
      if (!res.headersSent) res.json(r === void 0 ? { ok: true } : r);
    } catch (e) {
      if (!res.headersSent) res.status(e.status || 500).json({ error: e.message });
      if (!e.status) console.error(e);
    }
  };
  app.post("/api/auth/login", h(async (req, res) => {
    const { email, password } = req.body || {};
    const u = await get("SELECT * FROM users WHERE lower(email)=lower(?)", [String(email || "").trim()]);
    if (!u || !verifyPassword(password || "", u.password_hash)) throw new HttpError(401, "Email or password is incorrect");
    const token = await createSession(u.id);
    scheduleSave();
    res.setHeader("Set-Cookie", `vh_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
    return { token, user: { id: u.id, name: u.name, email: u.email, role: u.role, customer_id: u.customer_id } };
  }));
  app.post("/api/auth/logout", h(async (req, res) => {
    const t = tokenOf(req);
    if (t) await run("DELETE FROM sessions WHERE token=?", [t]);
    res.setHeader("Set-Cookie", "vh_token=; Path=/; Max-Age=0");
    return { ok: true };
  }));
  app.post("/api/auth/register", mut("customers", async (req, res) => {
    const { name, email, password, phone, address } = req.body || {};
    if (!name || !email || !password) throw bad("Name, email and password are required");
    if (String(password).length < 6) throw bad("Password must be at least 6 characters");
    if (await val("SELECT id FROM users WHERE lower(email)=lower(?)", [email])) throw bad("An account with that email already exists");
    const c = await saveCustomer({ name, email, phone, address, kind: "Retail" }, { user: { name } });
    const id = await insert("users", { email, name, role: "customer", customer_id: c.id, password_hash: hashPassword(password), created_at: nowTs() });
    const token = await createSession(id);
    res.setHeader("Set-Cookie", `vh_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
    return { token, user: { id, name, email, role: "customer", customer_id: c.id } };
  }));
  app.get("/api/auth/me", h(async (req) => ({ user: req.user })));
  const DEMO_PW = { staff: "vitality", customer: "welcome" };
  app.get("/api/auth/demo-accounts", h(async () => {
    const keep = (rows, pw) => rows.filter((u) => verifyPassword(pw, u.password_hash)).map(({ password_hash, ...u }) => u);
    return {
      staff: keep(await all("SELECT email, name, role, password_hash FROM users WHERE role='associate' ORDER BY id LIMIT 6"), DEMO_PW.staff),
      customers: keep(await all("SELECT email, name, password_hash FROM users WHERE role='customer' ORDER BY id LIMIT 4"), DEMO_PW.customer),
      passwords: DEMO_PW,
      needs_manager: !await val("SELECT COUNT(*) FROM users WHERE role='manager'")
    };
  }));
  app.post("/api/auth/setup", h(async (req, res) => {
    const b = req.body || {};
    if (await val("SELECT COUNT(*) FROM users WHERE role='manager'")) throw new HttpError(403, "A manager account already exists \u2014 ask a manager to add you under Settings \u2192 Users");
    const name = String(b.name || "").trim(), email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || "");
    if (name.length < 2) throw bad("Enter your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw bad("Enter a valid email address");
    if (pw.length < 8) throw bad("Password must be at least 8 characters");
    if (await val("SELECT id FROM users WHERE lower(email)=lower(?)", [email])) throw bad("An account with that email already exists");
    const id = await insert("users", { email, name, role: "manager", password_hash: hashPassword(pw), created_at: nowTs() });
    await log({ user: { id, name } }, "User added", `${name} (manager) \u2014 first-run setup`);
    const token = await createSession(id);
    scheduleSave();
    res.setHeader("Set-Cookie", `vh_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
    return { token, user: { id, name, email, role: "manager", customer_id: null } };
  }));
  app.get("/api/meta", h(async (req) => {
    const isStaff = req.user && STAFF.includes(req.user.role);
    return {
      company: await setting("company_name", "Vitality Home"),
      tax_rate: await settingNum("tax_rate", 7.45),
      trade_discount_pct: await settingNum("trade_discount_pct", 15),
      locations: await all("SELECT * FROM locations ORDER BY id"),
      categories: await all("SELECT category, COUNT(*) AS n FROM items WHERE active=1 AND sellable=1 GROUP BY category ORDER BY category"),
      reasons: REASONS,
      today: today(),
      suppliers: isStaff ? await all("SELECT id, name, lead_time_days, payment_terms_days, terms_label FROM suppliers WHERE active=1 ORDER BY name") : [],
      customers: isStaff ? await all("SELECT id, name, kind, email FROM customers ORDER BY kind='Walk-in' DESC, name") : [],
      default_markup: await settingNum("default_markup", 2.4),
      online: onlineCount()
    };
  }));
  async function availabilityMap(itemIds) {
    const [locs, inv, comm, boms] = await Promise.all([
      all("SELECT * FROM locations WHERE sellable=1 ORDER BY id"),
      all("SELECT item_id, location_id, qty FROM inventory"),
      all(`SELECT l.item_id, o.location_id, SUM(l.qty) AS q FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.status='Order Placed' GROUP BY l.item_id, o.location_id`),
      all("SELECT parent_id, component_id, qty_per FROM boms")
    ]);
    const oh = {}, cm = {}, bom = {};
    for (const r of inv) oh[r.item_id + ":" + r.location_id] = r.qty;
    for (const r of comm) cm[r.item_id + ":" + r.location_id] = r.q;
    for (const b of boms) (bom[b.parent_id] = bom[b.parent_id] || []).push(b);
    const out = {};
    for (const id of itemIds) {
      out[id] = locs.map((l) => {
        const o = oh[id + ":" + l.id] || 0, c = cm[id + ":" + l.id] || 0;
        const build = bom[id] ? Math.min(...bom[id].map((b) => Math.floor((oh[b.component_id + ":" + l.id] || 0) / b.qty_per))) : 0;
        return { location_id: l.id, code: l.code, name: l.name, city: l.city, on_hand: o, committed: c, available: Math.max(0, o - c) + build, buildable: build };
      });
    }
    return out;
  }
  async function availability(itemId) {
    return (await availabilityMap([itemId]))[itemId];
  }
  async function soldMap() {
    const rows = await all(`SELECT l.item_id AS k, SUM(l.qty - COALESCE(l.returned_qty,0)) AS v FROM so_lines l JOIN sales_orders o ON o.id=l.order_id
    WHERE o.status IN ('Fulfilled','Closed') AND substr(o.order_date,1,10) >= ? GROUP BY l.item_id`, [addDays(today(), -90)]);
    const m = {};
    for (const r of rows) m[r.k] = Number(r.v) || 0;
    return m;
  }
  app.get("/api/catalog", h(async () => {
    const items = await all(`SELECT id, sku, barcode, name, category, kind, price, description, dimensions, finish, fabric, art, image, lead_time_days, uom FROM items WHERE active=1 AND sellable=1 ORDER BY category, name`);
    const [av, sold] = await Promise.all([availabilityMap(items.map((i) => i.id)), soldMap()]);
    const ranked = items.map((i) => i.id).sort((a, b) => (sold[b] || 0) - (sold[a] || 0));
    return items.map((i) => ({ ...i, availability: av[i.id], available: av[i.id].reduce((s, a) => s + a.available, 0), sold_90d: sold[i.id] || 0, best_rank: (sold[i.id] || 0) > 0 ? ranked.indexOf(i.id) + 1 : null }));
  }));
  app.get("/api/store/lookup", h(async (req) => {
    const code = String(req.query.code || "").trim().replace(/\s+/g, "");
    if (!code) throw bad("Scan or type a barcode");
    const q = "SELECT id, name, sellable FROM items WHERE active=1 AND ";
    const it = await get(q + "(barcode=? OR upper(sku)=upper(?))", [code, code]) || (code.length === 13 && code.startsWith("0") ? await get(q + "barcode=?", [code.slice(1)]) : null) || (code.length === 11 ? await get(q + "substr(barcode,1,11)=?", [code]) : null);
    if (!it) throw new HttpError(404, `No product matches "${code}"`);
    if (!it.sellable) throw new HttpError(404, `${it.name} isn't sold in the store`);
    return { id: it.id, name: it.name };
  }));
  app.get("/api/catalog/:id", h(async (req) => {
    const i = await get(`SELECT id, sku, barcode, name, category, kind, price, description, dimensions, finish, fabric, art, image, lead_time_days, uom FROM items WHERE id=? AND active=1`, [req.params.id]);
    if (!i) throw bad("Item not found");
    i.availability = await availability(i.id);
    i.available = i.availability.reduce((s, a) => s + a.available, 0);
    i.eta = i.available > 0 ? null : await etaFor(i.id, 1);
    i.components = (await bomOf(i.id)).map((c) => ({ name: c.name, qty_per: c.qty_per, uom: c.uom }));
    i.related = await all("SELECT id, name, price, art, image, category FROM items WHERE category=? AND id<>? AND active=1 AND sellable=1 LIMIT 4", [i.category, i.id]);
    return i;
  }));
  const fmtDay = (d) => (/* @__PURE__ */ new Date(d + "T12:00:00Z")).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  app.post("/api/store/orders", need(["customer", "manager", "associate"]), mut("orders", async (req) => {
    const b = req.body || {};
    const customerId = req.user.role === "customer" ? req.user.customer_id : b.customer_id;
    if (!customerId) throw bad("Choose a customer");
    const fulfillment = b.fulfillment === "delivery" ? "delivery" : "pickup";
    let locationId = Number(b.location_id);
    if (fulfillment === "delivery") locationId = await val("SELECT id FROM locations WHERE kind='Warehouse' AND sellable=1 ORDER BY id LIMIT 1") || locationId;
    if (!locationId) throw bad("Choose a pickup location");
    const day = String(b.requested_date || "");
    const why = closedReason(day);
    if (why) throw bad(`${fulfillment === "delivery" ? "Deliveries" : "Pickups"} can't be scheduled on ${day ? fmtDay(day) : "that date"}: ${why}. Choose a weekday that isn't a holiday.`);
    if (day <= today()) throw bad("Choose a date after today");
    const address = String(b.ship_address || "").trim();
    if (fulfillment === "delivery" && address.length < 8) throw bad("Enter the delivery address");
    const pay = b.payment || {};
    let card = null;
    if (pay.type === "card") {
      if (pay.card_id) {
        card = await get("SELECT * FROM payment_cards WHERE id=? AND customer_id=?", [pay.card_id, customerId]);
        if (!card) throw bad("That saved card was not found");
        checkCard(card);
      } else {
        card = checkCard(pay.card);
        if (pay.save) card = await saveCard(customerId, pay.card);
      }
    } else if (fulfillment === "delivery") throw bad("Delivery orders are paid by card at checkout");
    const o = await createSalesOrder({
      customer_id: customerId,
      location_id: locationId,
      channel: fulfillment === "delivery" ? "Online Delivery" : "Online Pickup",
      lines: b.lines,
      requested_date: day,
      notes: b.notes,
      fulfillment,
      ship_address: fulfillment === "delivery" ? address : null,
      payment_method: card ? `${card.brand} \u2022\u2022\u2022\u2022 ${card.last4}` : "Pay at pickup",
      payment_status: card ? "Paid" : "Due at pickup",
      card_brand: card ? card.brand : null,
      card_last4: card ? card.last4 : null
    }, ctx(req));
    const how = fulfillment === "delivery" ? `Delivery ${fmtDay(day)}` : `Pickup at ${o.location_name} ${fmtDay(day)}`;
    await notify({ audience: "staff", kind: "order", title: `New online order ${o.number}`, body: `${o.customer_name} \xB7 $${o.total.toFixed(2)} \xB7 ${how}${card ? " \xB7 paid by card" : ""}`, link: `#/staff/orders?open=order:${o.id}` });
    await notify({ audience: "customer", customer_id: customerId, kind: "order", title: `Order ${o.number} confirmed`, body: `${how}. ${card ? `Charged $${o.total.toFixed(2)} to ${card.brand} \u2022\u2022\u2022\u2022 ${card.last4}.` : "Pay when you pick it up."}`, link: "#/account" });
    return o;
  }));
  app.get("/api/store/orders", anyUser, h(async (req) => {
    const cid = req.user.role === "customer" ? req.user.customer_id : Number(req.query.customer_id || 0);
    const out = [];
    for (const o of await all("SELECT id FROM sales_orders WHERE customer_id=? ORDER BY id DESC", [cid])) out.push(await getOrder(o.id));
    return out;
  }));
  app.post("/api/store/orders/:id/cancel", anyUser, mut("orders", async (req) => {
    const o = await getOrder(req.params.id);
    if (req.user.role === "customer" && o.customer_id !== req.user.customer_id) throw new HttpError(403, "Not your order");
    const r = await cancelOrder(o.id, req.body.reason || "Cancelled by customer online", ctx(req));
    await notify({ audience: "staff", kind: "cancel", title: `${r.customer_name} cancelled ${r.number}`, body: `Cancelled online \xB7 $${r.total.toFixed(2)}${r.payment_status === "Refunded" ? " \xB7 card refunded" : ""}`, link: `#/staff/orders?open=order:${r.id}` });
    await notify({ audience: "customer", customer_id: r.customer_id, kind: "cancel", title: `Order ${r.number} cancelled`, body: r.payment_status === "Refunded" ? `$${r.total.toFixed(2)} refunded to ${r.card_brand} \u2022\u2022\u2022\u2022 ${r.card_last4}.` : "Nothing was charged.", link: "#/account" });
    return r;
  }));
  const profileOf = async (u) => {
    const c = await get("SELECT name, email, phone, address FROM customers WHERE id=?", [u.customer_id]);
    return { name: c && c.name || u.name, email: u.email, phone: c && c.phone || "", address: c && c.address || "" };
  };
  app.get("/api/store/profile", need(["customer"]), h(async (req) => await profileOf(req.user)));
  app.put("/api/store/profile", need(["customer"]), mut("customers", async (req) => {
    const b = req.body || {};
    const cur = await profileOf(req.user);
    const name = b.name === void 0 ? cur.name : String(b.name).trim();
    const email = b.email === void 0 ? cur.email : String(b.email).trim().toLowerCase();
    const phone = b.phone === void 0 ? cur.phone : String(b.phone).trim();
    const address = b.address === void 0 ? cur.address : String(b.address).trim();
    if (name.length < 2) throw bad("Enter your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw bad("Enter a valid email address");
    const digits = phone.replace(/\D/g, "");
    if (phone && (digits.length < 7 || digits.length > 15 || /[^\d\s()+.\-]/.test(phone))) throw bad("Enter a valid phone number");
    if (email !== String(cur.email).toLowerCase()) {
      if (!b.password) throw bad("Enter your current password to change your email");
      const u = await get("SELECT password_hash FROM users WHERE id=?", [req.user.id]);
      if (!verifyPassword(String(b.password), u.password_hash)) throw bad("Current password is incorrect");
      if (await val("SELECT id FROM users WHERE lower(email)=lower(?) AND id<>?", [email, req.user.id])) throw bad("An account with that email already exists");
    }
    await run("UPDATE users SET name=?, email=? WHERE id=?", [name, email, req.user.id]);
    await run("UPDATE customers SET name=?, email=?, phone=?, address=? WHERE id=?", [name, email, phone, address, req.user.customer_id]);
    const changed = [name !== cur.name && "name", email !== String(cur.email).toLowerCase() && "email", phone !== cur.phone && "phone", address !== cur.address && "address"].filter(Boolean);
    if (changed.length) await notify({ audience: "customer", customer_id: req.user.customer_id, kind: "account", title: "Account details updated", body: changed.map((c) => ({ name: "Name", email: "Email", phone: "Phone", address: "Address" })[c]).join(" \xB7 "), link: "#/account" }).catch(() => {
    });
    return { ...await profileOf({ ...req.user, name, email }), changed, message: "Profile updated" };
  }));
  app.get("/api/store/cards", need(["customer"]), h(async (req) => await listCards(req.user.customer_id)));
  app.post("/api/store/cards", need(["customer"]), mut("customers", async (req) => await saveCard(req.user.customer_id, req.body || {})));
  app.delete("/api/store/cards/:id", need(["customer"]), mut("customers", async (req) => {
    const n = (await run("DELETE FROM payment_cards WHERE id=? AND customer_id=?", [Number(req.params.id), req.user.customer_id])).changes;
    if (!n) throw bad("Card not found");
    return { ok: true };
  }));
  app.get("/api/notifications", anyUser, h(async (req) => await listNotifications(req.user)));
  app.post("/api/notifications/read", anyUser, h(async (req) => await markNotificationsRead(req.user, (req.body || {}).all ? "all" : (req.body || {}).ids)));
  app.post("/api/inquiries", mut("inquiries", async (req) => {
    const b = req.body || {};
    if (!b.message || !(b.email || req.user)) throw bad("Please include your email and a message");
    const cust = req.user && req.user.customer_id ? await get("SELECT * FROM customers WHERE id=?", [req.user.customer_id]) : null;
    const id = await insert("inquiries", { date: nowTs(), item_id: b.item_id || null, customer_id: cust ? cust.id : null, name: b.name || cust && cust.name || "Guest", email: b.email || cust && cust.email, message: b.message, status: "Open" });
    await log({ user: req.user || { name: b.name || "Guest" } }, "Inquiry received", b.message.slice(0, 80));
    const itemName = b.item_id ? await val("SELECT name FROM items WHERE id=?", [b.item_id]) : null;
    await notify({ audience: "staff", kind: "inquiry", title: `New inquiry from ${b.name || cust && cust.name || "a guest"}`, body: `${itemName ? itemName + " \xB7 " : ""}${b.message.slice(0, 120)}`, link: "#/staff/inquiries" });
    return { ok: true, id, message: "Inquiry received" };
  }));
  app.get("/api/store/inquiries", anyUser, h(async (req) => await all("SELECT q.*, i.name AS item_name FROM inquiries q LEFT JOIN items i ON i.id=q.item_id WHERE q.customer_id=? ORDER BY q.id DESC", [req.user.customer_id || -1])));
  app.get("/api/items", staff, h(async () => await all(`SELECT i.*, s.name AS supplier_name,
    (SELECT COALESCE(SUM(qty),0) FROM inventory v JOIN locations l ON l.id=v.location_id WHERE v.item_id=i.id AND l.sellable=1) AS on_hand,
    (SELECT COUNT(*) FROM boms b WHERE b.parent_id=i.id) AS bom_lines
  FROM items i LEFT JOIN suppliers s ON s.id=i.supplier_id ORDER BY i.category, i.sku`)));
  app.get("/api/items/lookup", anyUser, h(async (req) => {
    const code = String(req.query.code || "").trim();
    const it = await get("SELECT * FROM items WHERE barcode=? OR upper(sku)=upper(?)", [code, code]) || (code.length === 13 && code.startsWith("0") ? await get("SELECT * FROM items WHERE barcode=?", [code.slice(1)]) : null) || (code.length === 11 ? await get("SELECT * FROM items WHERE substr(barcode,1,11)=?", [code]) : null);
    if (!it) throw new HttpError(404, `No item with barcode or SKU "${code}"`);
    return { ...it, availability: await availability(it.id) };
  }));
  app.get("/api/items/:id", staff, h(async (req) => {
    const it = await get("SELECT i.*, s.name AS supplier_name FROM items i LEFT JOIN suppliers s ON s.id=i.supplier_id WHERE i.id=?", [req.params.id]);
    if (!it) throw bad("Item not found");
    it.inventory = await all("SELECT l.id AS location_id, l.code, l.name, l.sellable, COALESCE(v.qty,0) AS qty FROM locations l LEFT JOIN inventory v ON v.location_id=l.id AND v.item_id=? ORDER BY l.id", [it.id]);
    for (const r of it.inventory) r.committed = await committed(it.id, r.location_id);
    it.txns = await all(`SELECT t.*, l.code AS loc, u.name AS user_name FROM inv_txns t LEFT JOIN locations l ON l.id=t.location_id LEFT JOIN users u ON u.id=t.user_id WHERE t.item_id=? ORDER BY t.id DESC LIMIT 60`, [it.id]);
    it.bom = await bomOf(it.id);
    it.where_used = await all("SELECT b.qty_per, i.id, i.sku, i.name FROM boms b JOIN items i ON i.id=b.parent_id WHERE b.component_id=?", [it.id]);
    it.policy = (await policy({ itemId: it.id }))[0];
    it.open_pos = await all(`SELECT p.id, p.number, p.status, p.expected_date, l.qty_ordered, l.qty_received FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id WHERE l.item_id=? AND p.status IN ('Draft','Order Sent','Partially Received')`, [it.id]);
    return it;
  }));
  app.post("/api/items", staff, mut("items", async (req) => await createItem(req.body || {}, ctx(req))));
  app.put("/api/items/:id", staff, mut("items", async (req) => await updateItem(Number(req.params.id), req.body || {}, ctx(req))));
  app.get("/api/boms", staff, h(async () => {
    const parents = await all(`SELECT DISTINCT i.id, i.sku, i.name, i.price, i.avg_cost, i.lead_time_days, i.art FROM items i JOIN boms b ON b.parent_id=i.id ORDER BY i.sku`);
    for (const p of parents) {
      p.components = await bomOf(p.id);
      p.rolled_cost = r2(p.components.reduce((s, c) => s + c.qty_per * c.avg_cost, 0));
    }
    return parents;
  }));
  app.put("/api/boms/:parentId", manager, mut("items", async (req) => {
    const pid = Number(req.params.parentId);
    const comps = (req.body.components || []).filter((c) => c.component_id && Number(c.qty_per) > 0);
    if (!comps.length) throw bad("A bill of materials needs at least one component");
    await tx(async () => {
      await run("DELETE FROM boms WHERE parent_id=?", [pid]);
      for (const c of comps) {
        if (Number(c.component_id) === pid) throw bad("An item cannot contain itself");
        await insert("boms", { parent_id: pid, component_id: Number(c.component_id), qty_per: Number(c.qty_per) });
      }
    });
    await log(ctx(req), "BOM updated", (await getItem(pid)).sku);
    return { ok: true };
  }));
  app.get("/api/customers", staff, h(async () => await all(`SELECT c.*, (SELECT COUNT(*) FROM sales_orders o WHERE o.customer_id=c.id AND o.status<>'Cancelled') AS orders,
  (SELECT COALESCE(SUM(total),0) FROM sales_orders o WHERE o.customer_id=c.id AND o.status IN ('Fulfilled','Closed')) AS lifetime FROM customers c ORDER BY c.kind='Walk-in' DESC, c.name`)));
  app.post("/api/customers", staff, mut("customers", async (req) => await saveCustomer(req.body || {}, ctx(req))));
  app.put("/api/customers/:id", staff, mut("customers", async (req) => await saveCustomer({ ...req.body, id: Number(req.params.id) }, ctx(req))));
  app.get("/api/orders", staff, h(async (req) => {
    const q = req.query;
    const where = ["1=1"];
    const p = {};
    if (q.status) {
      where.push("o.status=@status");
      p.status = q.status;
    }
    if (q.channel) {
      where.push("o.channel=@channel");
      p.channel = q.channel;
    }
    if (q.q) {
      where.push("(o.number LIKE @q OR c.name LIKE @q)");
      p.q = `%${q.q}%`;
    }
    if (q.from) {
      where.push("substr(o.order_date,1,10) >= @from");
      p.from = q.from;
    }
    return await all(`SELECT o.*, c.name AS customer_name, l.code AS location_code, (SELECT SUM(backorder_qty) FROM so_lines WHERE order_id=o.id) AS backordered,
    (SELECT COUNT(*) FROM so_lines WHERE order_id=o.id) AS line_count FROM sales_orders o LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN locations l ON l.id=o.location_id
    WHERE ${where.join(" AND ")} ORDER BY o.id DESC LIMIT ${Math.min(500, Number(q.limit || 200))}`, p);
  }));
  app.get("/api/orders/:id", anyUser, h(async (req) => {
    const o = await getOrder(req.params.id);
    if (req.user.role === "customer" && o.customer_id !== req.user.customer_id) throw new HttpError(403, "Not your order");
    return o;
  }));
  async function tellCustomer(o, title, body) {
    if (o.customer_id && o.customer_kind !== "Walk-in" && o.channel !== "POS") await notify({ audience: "customer", customer_id: o.customer_id, kind: "order", title, body, link: "#/account" });
  }
  app.post("/api/orders", staff, mut("orders", async (req) => {
    const b = req.body || {};
    if (!b.fulfill && b.channel !== "POS" && b.requested_date) {
      const why = closedReason(b.requested_date);
      if (why) throw bad(`${b.requested_date} is not a working day (${why}). Pick a weekday that isn't a holiday.`);
    }
    const o = await createSalesOrder(b, ctx(req));
    if (o.status === "Closed") await checkLowStock(o.lines.map((l) => l.item_id));
    return o;
  }));
  app.post("/api/orders/:id/fulfill", staff, mut("orders", async (req) => {
    const o = await fulfillOrder(Number(req.params.id), ctx(req));
    await checkLowStock(o.lines.map((l) => l.item_id));
    await tellCustomer(o, o.fulfillment === "delivery" ? `${o.number} is out for delivery` : `${o.number} is ready for pickup`, o.fulfillment === "delivery" ? `Arriving ${fmtDay(o.requested_date)} at ${o.ship_address}.` : `Waiting for you at ${o.location_name}.${o.payment_status === "Due at pickup" ? ` Balance due at pickup: $${o.total.toFixed(2)}.` : ""}`);
    return o;
  }));
  app.post("/api/orders/:id/close", staff, mut("orders", async (req) => {
    const o = await closeOrder(Number(req.params.id), ctx(req));
    await tellCustomer(o, o.fulfillment === "delivery" ? `${o.number} was delivered` : `${o.number} was picked up`, "Thank you for shopping with Vitality Home.");
    return o;
  }));
  app.post("/api/orders/:id/cancel", staff, mut("orders", async (req) => {
    const o = await cancelOrder(Number(req.params.id), (req.body || {}).reason, ctx(req));
    await tellCustomer(o, `Order ${o.number} was cancelled`, `${o.cancel_reason || "Cancelled by Vitality Home"}.${o.payment_status === "Refunded" ? ` $${o.total.toFixed(2)} refunded to ${o.card_brand} \u2022\u2022\u2022\u2022 ${o.card_last4}.` : ""}`);
    return o;
  }));
  app.get("/api/returns", staff, h(async () => await all(`SELECT r.*, c.name AS customer_name, o.number AS order_number, x.number AS exchange_number,
  (SELECT SUM(qty) FROM return_lines WHERE return_id=r.id) AS units FROM returns r LEFT JOIN customers c ON c.id=r.customer_id
  LEFT JOIN sales_orders o ON o.id=r.order_id LEFT JOIN sales_orders x ON x.id=r.exchange_order_id ORDER BY r.id DESC LIMIT 200`)));
  app.get("/api/returns/:id", staff, h(async (req) => await getReturn(Number(req.params.id))));
  app.post("/api/returns", staff, mut("returns", async (req) => await processReturn(req.body || {}, ctx(req))));
  app.get("/api/inventory", staff, h(async () => await inventoryByLocation()));
  app.get("/api/inventory/txns", staff, h(async (req) => {
    const p = {};
    const where = ["1=1"];
    if (req.query.item_id) {
      where.push("t.item_id=@item");
      p.item = Number(req.query.item_id);
    }
    if (req.query.type) {
      where.push("t.type=@type");
      p.type = req.query.type;
    }
    if (req.query.location_id) {
      where.push("t.location_id=@loc");
      p.loc = Number(req.query.location_id);
    }
    return await all(`SELECT t.*, i.sku, i.name, l.code AS loc, u.name AS user_name FROM inv_txns t JOIN items i ON i.id=t.item_id LEFT JOIN locations l ON l.id=t.location_id
    LEFT JOIN users u ON u.id=t.user_id WHERE ${where.join(" AND ")} ORDER BY t.id DESC LIMIT ${Math.min(1e3, Number(req.query.limit || 150))}`, p);
  }));
  app.post("/api/inventory/transfer", staff, mut("inventory", async (req) => await transfer(req.body || {}, ctx(req))));
  app.post("/api/inventory/adjust", staff, mut("inventory", async (req) => await adjust(req.body || {}, ctx(req))));
  app.get("/api/backorders", staff, h(async () => await all(`SELECT o.id, o.number, o.order_date, o.requested_date, c.name AS customer, l.code AS loc, i.id AS item_id, i.sku, i.name, sl.qty, sl.backorder_qty, sl.eta_date
  FROM so_lines sl JOIN sales_orders o ON o.id=sl.order_id JOIN items i ON i.id=sl.item_id LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN locations l ON l.id=o.location_id
  WHERE o.status='Order Placed' AND sl.backorder_qty>0 ORDER BY sl.eta_date`)));
  app.get("/api/suppliers", staff, h(async () => await all(`SELECT s.*, (SELECT COUNT(*) FROM items i WHERE i.supplier_id=s.id) AS items,
  (SELECT COUNT(*) FROM purchase_orders p WHERE p.supplier_id=s.id AND p.status IN ('Order Sent','Partially Received')) AS open_pos FROM suppliers s ORDER BY s.name`)));
  app.post("/api/suppliers", staff, mut("suppliers", async (req) => await saveSupplier(req.body || {}, ctx(req))));
  app.put("/api/suppliers/:id", staff, mut("suppliers", async (req) => await saveSupplier({ ...req.body, id: Number(req.params.id) }, ctx(req))));
  app.get("/api/scorecards", staff, h(async () => await scorecards()));
  app.get("/api/pos", staff, h(async (req) => {
    const where = req.query.status ? "WHERE p.status=@s" : "";
    return (await all(`SELECT p.*, s.name AS supplier_name, l.code AS location_code, (SELECT SUM(qty_ordered) FROM po_lines WHERE po_id=p.id) AS units,
    (SELECT SUM(qty_received) FROM po_lines WHERE po_id=p.id) AS units_received, (SELECT SUM(qty_received*unit_cost) FROM po_lines WHERE po_id=p.id) AS received_value
    FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id LEFT JOIN locations l ON l.id=p.location_id ${where} ORDER BY p.id DESC LIMIT 300`, req.query.status ? { s: req.query.status } : void 0)).map((p) => ({ ...p, balance: r2((p.received_value || 0) - p.paid_amount), late: ["Order Sent", "Partially Received"].includes(p.status) && p.expected_date < today() }));
  }));
  app.get("/api/pos/:id", staff, h(async (req) => await getPO(Number(req.params.id))));
  app.post("/api/pos", staff, mut("purchasing", async (req) => await createPO(req.body || {}, ctx(req))));
  app.post("/api/pos/:id/send", staff, mut("purchasing", async (req) => await sendPO(Number(req.params.id), ctx(req))));
  app.post("/api/pos/:id/receive", staff, mut("purchasing", async (req) => await receivePO(Number(req.params.id), req.body || {}, ctx(req))));
  app.post("/api/pos/:id/pay", manager, mut("purchasing", async (req) => await payPO(Number(req.params.id), req.body || {}, ctx(req))));
  app.post("/api/pos/:id/close", staff, mut("purchasing", async (req) => await closePO(Number(req.params.id), ctx(req))));
  app.get("/api/production", staff, h(async () => await all(`SELECT w.*, i.name AS item_name, i.sku, l.code AS location_code FROM production_orders w JOIN items i ON i.id=w.item_id
  LEFT JOIN locations l ON l.id=w.location_id ORDER BY w.id DESC LIMIT 300`)));
  app.get("/api/production/report", staff, h(async (req) => await productionReport(req.query.from || addDays(today(), -90), req.query.to || today())));
  app.get("/api/production/:id", staff, h(async (req) => await getProductionOrder(Number(req.params.id))));
  app.post("/api/production", staff, mut("production", async (req) => await createProductionOrder(req.body || {}, ctx(req))));
  app.post("/api/production/:id/start", staff, mut("production", async (req) => await startProductionOrder(Number(req.params.id), req.body || {}, ctx(req))));
  app.post("/api/production/:id/complete", staff, mut("production", async (req) => await completeProductionOrder(Number(req.params.id), req.body || {}, ctx(req))));
  app.post("/api/production/:id/cancel", staff, mut("production", async (req) => await cancelProductionOrder(Number(req.params.id), ctx(req))));
  app.get("/api/mrp", staff, h(async (req) => await mrp({ weeks: req.query.weeks, netParent: req.query.net !== "0" })));
  app.get("/api/policy", staff, h(async () => await policy()));
  app.post("/api/policy/apply", manager, mut("policy", async (req) => {
    const ids = req.body.all ? null : (req.body.item_ids || []).map(Number);
    let n = 0;
    for (const p of await policy()) {
      if (ids && !ids.includes(p.id)) continue;
      await run("UPDATE items SET reorder_point=?, safety_stock=? WHERE id=?", [p.rop_recommended, p.safety_stock, p.id]);
      n++;
    }
    await log(ctx(req), "Reorder points updated", `${n} item(s) set to recommended ROP`);
    return { ok: true, updated: n, message: `${n} reorder points updated` };
  }));
  app.post("/api/policy/review", manager, mut("purchasing", async (req) => {
    const lines = (req.body.lines || []).filter((l) => Number(l.qty) > 0);
    const created = [];
    await tx(async () => {
      const bySup = {};
      for (const l of lines) {
        const it = await getItem(l.item_id);
        if ((await bomOf(it.id)).length) {
          created.push((await createProductionOrder({ item_id: it.id, qty_planned: Number(l.qty), notes: "From periodic review" }, ctx(req))).number);
          continue;
        }
        if (!it.supplier_id) throw bad(`${it.name} has no supplier`);
        (bySup[it.supplier_id] = bySup[it.supplier_id] || []).push({ item_id: it.id, qty: Number(l.qty) });
      }
      for (const [sup, ls] of Object.entries(bySup)) created.push((await createPO({ supplier_id: Number(sup), lines: ls, source: req.body.source || "Periodic review" }, ctx(req))).number);
      const reviewed = (req.body.reviewed_ids || lines.map((l) => l.item_id)).map(Number);
      for (const id of reviewed) await run("UPDATE items SET last_review_date=? WHERE id=?", [today(), id]);
      if (req.body.log_review !== false) await insert("reviews", { date: today(), user_id: req.user.id, notes: req.body.notes || "", items_reviewed: reviewed.length, pos_created: created.length, next_review: addDays(today(), await settingNum("review_period_days", 14)) });
    });
    return { ok: true, created, message: created.length ? `Created ${created.join(", ")}` : "Review logged \u2014 nothing ordered" };
  }));
  app.get("/api/policy/reviews", staff, h(async () => await all("SELECT r.*, u.name AS user_name FROM reviews r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.id DESC LIMIT 20")));
  const range = (q) => ({ from: q.from || today().slice(0, 8) + "01", to: q.to || today() });
  app.get("/api/finance/pnl", manager, h(async (req) => {
    const r = range(req.query);
    return await pnl(r.from, r.to);
  }));
  app.get("/api/finance/monthly", manager, h(async (req) => await monthlyPnl(Number(req.query.months || 6))));
  app.get("/api/finance/valuation", staff, h(async () => await valuation()));
  app.get("/api/finance/turnover", manager, h(async (req) => await turnover(req.query.from || addDays(today(), -179), req.query.to || today())));
  app.get("/api/finance/payables", manager, h(async () => (await all(`SELECT p.id, p.number, s.name AS supplier, p.terms_days, p.due_date, p.total, p.paid_amount,
  (SELECT SUM(qty_received*unit_cost) FROM po_lines WHERE po_id=p.id) AS received_value FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id
  WHERE p.status IN ('Received','Partially Received') ORDER BY p.due_date`)).map((p) => ({ ...p, balance: r2((p.received_value || 0) - p.paid_amount), overdue: p.due_date < today() })).filter((p) => p.balance > 5e-3)));
  app.get("/api/expenses", manager, h(async (req) => {
    const r = range(req.query);
    return await all("SELECT * FROM expenses WHERE date BETWEEN ? AND ? ORDER BY date DESC", [r.from, r.to]);
  }));
  app.post("/api/expenses", manager, mut("finance", async (req) => {
    const b = req.body || {};
    if (!b.category || !(Number(b.amount) > 0)) throw bad("Category and a positive amount are required");
    const id = await insert("expenses", { date: b.date || today(), category: b.category, description: b.description || "", amount: Number(b.amount), user_id: req.user.id });
    await log(ctx(req), "Expense recorded", `${b.category} $${Number(b.amount).toFixed(2)}`);
    return { ok: true, id };
  }));
  app.get("/api/reports/sales", staff, h(async (req) => {
    const r = range(req.query);
    return await salesByPeriod(r.from, r.to, req.query.group || "day");
  }));
  app.get("/api/reports/top", staff, h(async (req) => {
    const r = range(req.query);
    return await topItems(r.from, r.to, req.query.limit || 10);
  }));
  app.get("/api/reports/low-stock", staff, h(async () => await lowStock()));
  app.get("/api/reports/returns", staff, h(async (req) => {
    const r = range(req.query);
    return await returnsAnalysis(r.from, r.to);
  }));
  app.get("/api/dashboard", staff, h(async () => await dashboard()));
  app.get("/api/inquiries", staff, h(async () => await all(`SELECT q.*, i.name AS item_name, i.sku, u.name AS responder FROM inquiries q LEFT JOIN items i ON i.id=q.item_id LEFT JOIN users u ON u.id=q.responded_by ORDER BY q.status='Open' DESC, q.id DESC`)));
  app.post("/api/inquiries/:id/respond", staff, mut("inquiries", async (req) => {
    if (!req.body.response) throw bad("Write a response first");
    await update("inquiries", Number(req.params.id), { status: "Answered", response: req.body.response, responded_by: req.user.id, responded_at: nowTs() });
    const q = await get("SELECT customer_id FROM inquiries WHERE id=?", [Number(req.params.id)]);
    if (q && q.customer_id) await notify({ audience: "customer", customer_id: q.customer_id, kind: "inquiry", title: "A designer answered your question", body: String(req.body.response).slice(0, 140), link: "#/account" });
    await log(ctx(req), "Inquiry answered", `#${req.params.id}`);
    return { ok: true };
  }));
  app.get("/api/activity", staff, h(async () => await all("SELECT * FROM activity ORDER BY id DESC LIMIT 60")));
  app.get("/api/settings", manager, h(async () => await all("SELECT * FROM settings ORDER BY grp, key")));
  app.put("/api/settings", manager, mut("settings", async (req) => {
    for (const [k, v] of Object.entries(req.body || {})) {
      if (!await val("SELECT key FROM settings WHERE key=?", [k])) continue;
      if (!["company_name", "team_members", "snapshot_date"].includes(k) && isNaN(Number(v))) throw bad(`${k} must be a number`);
      await run("UPDATE settings SET value=? WHERE key=?", [String(v), k]);
    }
    await log(ctx(req), "Settings changed", Object.keys(req.body || {}).join(", "));
    return { ok: true, message: "Settings saved" };
  }));
  app.get("/api/users", manager, h(async () => await all("SELECT u.id, u.email, u.name, u.role, c.name AS customer FROM users u LEFT JOIN customers c ON c.id=u.customer_id WHERE u.role<>'former' ORDER BY u.role, u.name")));
  app.post("/api/users", manager, mut("users", async (req) => {
    const b = req.body || {};
    if (!b.email || !b.name || !b.password || !["manager", "associate"].includes(b.role)) throw bad("Name, email, password and role (manager/associate) are required");
    if (String(b.password).length < 8) throw bad("Password must be at least 8 characters");
    b.email = String(b.email).trim().toLowerCase();
    if (await val("SELECT id FROM users WHERE lower(email)=lower(?)", [b.email])) throw bad("Email already in use");
    await insert("users", { email: b.email, name: b.name, role: b.role, password_hash: hashPassword(b.password), created_at: nowTs() });
    await log(ctx(req), "User added", `${b.name} (${b.role})`);
    return { ok: true };
  }));
  app.post("/api/admin/reset", manager, async (req, res) => {
    try {
      if (!opts.reset) throw bad("Reset is not available here");
      const email = req.user.email;
      const summary = await opts.reset();
      const u = await get("SELECT * FROM users WHERE email=?", [email]);
      const token = await createSession(u.id);
      saveNow();
      res.setHeader("Set-Cookie", `vh_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
      try {
        await broadcast({ type: "reset", by: req.user.name });
      } catch (_) {
      }
      res.json({ ok: true, summary, token });
    } catch (e) {
      console.error(e);
      res.status(e.status || 500).json({ error: e.message });
    }
  });
  async function saveImage(src, base) {
    if (!src) return null;
    if (!opts.storeImage) return src;
    const m = /^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml);base64,(.+)$/i.exec(src);
    if (m) return await opts.storeImage(`${base}.${m[1].replace("jpeg", "jpg").replace("svg+xml", "svg")}`, import_node_buffer2.Buffer.from(m[2], "base64"), `image/${m[1]}`);
    if (/^https?:\/\//i.test(src)) {
      try {
        const r = await fetch(src, { headers: { "User-Agent": "Mozilla/5.0 VitalityHome" }, signal: AbortSignal.timeout(8e3) });
        if (!r.ok) return src;
        const ct = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
        const ext = ct.split("/")[1].replace("jpeg", "jpg").replace("svg+xml", "svg");
        return await opts.storeImage(`${base}.${ext}`, import_node_buffer2.Buffer.from(await r.arrayBuffer()), ct);
      } catch (_) {
        return src;
      }
    }
    return src;
  }
  app.post("/api/uploads", staff, async (req, res) => {
    try {
      const url = await saveImage(req.body.image, "img-" + import_node_crypto2.default.randomBytes(5).toString("hex"));
      res.json({ url });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
  return app;
}

// server/db-pg.js
var import_postgres = __toESM(require("postgres"), 1);
var import_node_async_hooks = require("node:async_hooks");
function compile(sql, params) {
  if (params === void 0) return { text: sql, values: [] };
  if (Array.isArray(params)) {
    let i = 0;
    return { text: sql.replace(/\?/g, () => "$" + ++i), values: params };
  }
  const names = [], values = [];
  const text = sql.replace(/@([A-Za-z_]\w*)/g, (m, n) => {
    let idx = names.indexOf(n);
    if (idx < 0) {
      names.push(n);
      values.push(params[n] === void 0 ? null : params[n]);
      idx = names.length - 1;
    }
    return "$" + (idx + 1);
  });
  return { text, values };
}
function openPg(url) {
  const pool = (0, import_postgres.default)(url, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
    onnotice: () => {
    },
    types: { num: { to: 1700, from: [20, 1700], serialize: (x) => String(x), parse: (x) => Number(x) } }
  });
  const als = new import_node_async_hooks.AsyncLocalStorage();
  const conn = () => {
    const s = als.getStore();
    return s ? s.sql : pool;
  };
  return {
    kind: "pg",
    async all(sql, p) {
      const { text, values } = compile(sql, p);
      const r = await conn().unsafe(text, values);
      return Array.from(r);
    },
    async run(sql, p) {
      const { text, values } = compile(sql, p);
      const r = await conn().unsafe(text, values);
      return { changes: r.count };
    },
    tx(fn) {
      const s = als.getStore();
      if (s) return s.sql.savepoint((sp) => als.run({ sql: sp }, fn));
      return pool.begin((t) => als.run({ sql: t }, fn));
    },
    pool
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createApp,
  db,
  openPg
});
