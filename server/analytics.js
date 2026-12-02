// Planning & reporting engine. Nothing here is stored — every number is computed live from the ledger tables.
import * as db from './db.js';
import * as U from './util.js';
import * as S from './services.js';

// ---------- demand history ----------
// Usage = units sold + units consumed by production − units returned, bucketed by week (most recent week = bucket 0).
async function demandHistory(days, end) {
  end = end || U.today();
  const start = U.addDays(end, -days);
  const weeks = Math.round(days / 7);
  const rows = await db.all(`SELECT item_id, substr(ts,1,10) AS d, SUM(-qty) AS usage
    FROM inv_txns WHERE type IN ('sale','production_issue','return') AND substr(ts,1,10) > @start AND substr(ts,1,10) <= @end
    GROUP BY item_id, substr(ts,1,10)`, { start, end });
  const map = {};
  for (const r of rows) {
    const wk = Math.floor(U.daysBetween(r.d, end) / 7);
    if (!map[r.item_id]) map[r.item_id] = new Array(weeks).fill(0);
    if (wk >= 0 && wk < weeks) map[r.item_id][wk] += r.usage;
  }
  return { map, weeks, days: weeks * 7, start, end };
}
// bulk lookups (one query each instead of one per item)
async function sumMap(sql, params) { const m = {}; for (const r of await db.all(sql, params)) m[r.k] = r.v; return m; }
async function stockMaps() {
  const [onHand, onOrder, inProd, committed, made] = await Promise.all([
    sumMap(`SELECT i.item_id AS k, SUM(i.qty) AS v FROM inventory i JOIN locations l ON l.id=i.location_id WHERE l.sellable=1 GROUP BY i.item_id`),
    sumMap(`SELECT l.item_id AS k, SUM(l.qty_ordered-l.qty_received) AS v FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id WHERE p.status IN ('Order Sent','Partially Received') GROUP BY l.item_id`),
    sumMap(`SELECT item_id AS k, SUM(CASE WHEN status='Planned' THEN qty_planned ELSE qty_started END) AS v FROM production_orders WHERE status IN ('Planned','In Progress') GROUP BY item_id`),
    sumMap(`SELECT l.item_id AS k, SUM(l.qty) AS v FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.status='Order Placed' GROUP BY l.item_id`),
    sumMap(`SELECT parent_id AS k, COUNT(*) AS v FROM boms GROUP BY parent_id`),
  ]);
  return { onHand, onOrder, inProd, committed, made };
}

async function policy(opts = {}) {
  const days = await S.settingNum('history_days', 182);
  const hist = await demandHistory(days);
  const z = U.zFromServiceLevel(await S.settingNum('service_level', 95) / 100);
  const orderCost = await S.settingNum('ordering_cost', 85);
  const setupCost = await S.settingNum('setup_cost', 40);
  const holdRate = await S.settingNum('holding_cost_rate', 24) / 100;
  const R = await S.settingNum('review_period_days', 14);
  const items = await db.all(`SELECT i.*, s.name AS supplier_name FROM items i LEFT JOIN suppliers s ON s.id=i.supplier_id WHERE i.active=1 ${opts.itemId ? 'AND i.id=' + Number(opts.itemId) : ''} ORDER BY i.sku`);
  const today = U.today();
  const sm = await stockMaps();
  return items.map(it => {
    const weekly = (hist.map[it.id] || new Array(hist.weeks).fill(0)).slice().reverse(); // oldest → newest
    const total = weekly.reduce((s, x) => s + x, 0);
    const d = total / hist.days;                    // avg daily usage
    const sdW = U.stdev(weekly);
    const sdD = sdW / Math.sqrt(7);                 // daily σ from weekly σ
    const L = it.lead_time_days || 1;
    const isMade = !!sm.made[it.id];
    const ss = z * sdD * Math.sqrt(L);
    const rop = Math.ceil(d * L + ss);
    const D = d * 365;
    const H = holdRate * (it.avg_cost || 0);
    const K = isMade ? setupCost : orderCost;
    const eoq = D > 0 && H > 0 ? Math.max(1, Math.round(Math.sqrt((2 * D * K) / H))) : 0;
    const T = R + L;
    const orderUpTo = Math.ceil(d * T + z * sdD * Math.sqrt(T));
    const onHand = sm.onHand[it.id] || 0;
    const onOrd = (isMade ? sm.inProd[it.id] : sm.onOrder[it.id]) || 0;
    const comm = sm.committed[it.id] || 0;
    const ip = onHand + onOrd - comm;
    const storedRop = it.reorder_point;
    const trigger = ip <= storedRop;
    const qtyCont = trigger ? (eoq > 0 ? eoq * Math.ceil((storedRop - ip + 1) / eoq) : Math.max(1, storedRop - ip + 1)) : 0;
    const qtyPeriodic = Math.max(0, orderUpTo - ip);
    const daysToRop = d > 0 ? Math.floor((ip - storedRop) / d) : null;
    const orderBy = trigger ? today : (daysToRop !== null ? U.addDays(today, daysToRop) : null);
    const daysSupply = d > 0 ? onHand / d : null;
    const annualOrdering = eoq ? (D / eoq) * K : 0;
    const annualHolding = eoq ? (eoq / 2) * H : 0;
    return {
      id: it.id, sku: it.sku, name: it.name, category: it.category, kind: it.kind, art: it.art, image: it.image, supplier: it.supplier_name,
      made_in_house: isMade, uom: it.uom, avg_cost: it.avg_cost, price: it.price, lead_time_days: L,
      history_weeks: hist.weeks, weekly_usage: weekly, total_usage: total, avg_daily: U.r4(d), avg_weekly: U.r2(d * 7),
      sd_weekly: U.r2(sdW), sd_daily: U.r4(sdD), z: U.r2(z), annual_demand: Math.round(D),
      lead_time_demand: U.r2(d * L), safety_stock: Math.ceil(ss), rop_recommended: rop, reorder_point: storedRop,
      ordering_cost: K, holding_cost_unit: U.r2(H), eoq, annual_ordering_cost: U.r2(annualOrdering), annual_holding_cost: U.r2(annualHolding),
      review_period: R, order_up_to: orderUpTo, on_hand: onHand, on_order: onOrd, committed: comm, inventory_position: ip,
      reorder_now: trigger, suggested_qty: qtyCont, periodic_qty: qtyPeriodic, order_by: orderBy,
      stockout_date: d > 0 ? U.addDays(today, Math.floor(onHand / d)) : null, days_of_supply: daysSupply === null ? null : U.r2(daysSupply),
      last_review_date: it.last_review_date, supplier_id: it.supplier_id,
    };
  });
}

// ---------- MRP ----------
async function mrp(opts = {}) {
  const weeks = Number(opts.weeks || await S.settingNum('mrp_weeks', 4));
  const netParent = opts.netParent !== false;
  const today = U.today();
  const w1 = U.mondayOf(today);
  const buckets = [{ label: 'Past due', start: null, end: U.addDays(w1, -1) }];
  for (let k = 0; k < weeks; k++) buckets.push({ label: `Wk ${k + 1}`, start: U.addDays(w1, 7 * k), end: U.addDays(w1, 7 * k + 6) });
  const idxOf = date => {
    if (!date) return 1;
    if (date < w1) return 0;
    const i = Math.floor(U.daysBetween(w1, date) / 7) + 1;
    return i <= weeks ? i : null;
  };
  const n = weeks + 1;
  const zero = () => new Array(n).fill(0);
  const ltWeeks = days => Math.ceil((days || 0) / 7);
  const lotSize = (net, q) => (q > 0 ? Math.ceil(net / q) * q : net);
  const sm = await stockMaps();
  const itemsById = Object.fromEntries((await db.all('SELECT * FROM items')).map(i => [i.id, i]));
  const supName = Object.fromEntries((await db.all('SELECT id, name FROM suppliers')).map(x => [x.id, x.name]));

  function runGrid(rec) {
    const poh = zero(), net = zero(), por = zero(), rel = zero(), relDates = new Array(n).fill(null);
    // An order already placed (PO or work order) covers a shortage even when it is due later than the need
    // or beyond the horizon: instead of suggesting a second order, MRP pulls that receipt in and flags it to expedite.
    const beyond = (rec.beyond || []).map(b => ({ ...b }));
    rec.expedite = []; for (const pg of rec.pegging) delete pg.left;
    let prev = rec.on_hand;
    for (let t = 0; t < n; t++) {
      let avail = prev + rec.scheduled[t] - rec.gross[t];
      if (avail < 0) {
        let short = -avail;
        const needBy = t === 0 ? today : (rec.need_dates[t] || buckets[t].start || today);
        // one line per order: pulling the same order in for several weeks adds to its quantity
        const flag = (ref, qty, from) => {
          const e = rec.expedite.find(x => x.ref === ref);
          if (e) { e.qty = U.r4(e.qty + qty); if (needBy < e.need_date) e.need_date = needBy; }
          else rec.expedite.push({ ref, qty: U.r4(qty), from, to: buckets[t].label, need_date: needBy });
          const pg = rec.pegging.find(x => x.ref === ref && x.receipt); if (pg) pg.expedite = true;
        };
        for (let u = t + 1; u < n && short > 1e-9; u++) {
          if (rec.scheduled[u] <= 0) continue;
          // split what is pulled in across the actual orders due in week u
          for (const pg of rec.pegging) {
            if (short <= 1e-9) break;
            if (!pg.receipt || pg.bucket !== u) continue;
            pg.left = pg.left === undefined ? pg.qty : pg.left;
            const take = Math.min(pg.left, short, rec.scheduled[u]);
            if (take <= 0) continue;
            pg.left -= take; rec.scheduled[u] -= take; rec.scheduled[t] += take; short -= take;
            flag(pg.ref, take, buckets[u].label);
          }
        }
        for (const b of beyond) {
          if (short <= 1e-9) break;
          const take = Math.min(b.qty, short);
          if (take <= 0) continue;
          b.qty -= take; rec.scheduled[t] += take; short -= take;
          flag(b.ref, take, 'after horizon');
        }
        avail = prev + rec.scheduled[t] - rec.gross[t];
      }
      if (avail < 0) {
        net[t] = -avail;
        por[t] = lotSize(-avail, rec.lot_size);
        const r = t - rec.lt_weeks;
        const ri = r < 0 ? 0 : r;
        rel[ri] += por[t];
        const needDate = rec.need_dates[t] || (buckets[t].start || today);
        const orderBy = U.addDays(needDate, -rec.lead_time_days);
        relDates[ri] = relDates[ri] && relDates[ri] < orderBy ? relDates[ri] : orderBy;
        rec.planned.push({ bucket: t, release_bucket: ri, qty: por[t], need_date: needDate, order_by: orderBy, late: orderBy < today });
      }
      poh[t] = avail + por[t];
      prev = poh[t];
    }
    for (const pg of rec.pegging) delete pg.left;
    Object.assign(rec, { projected: poh, net, planned_receipts: por, planned_releases: rel, release_dates: relDates });
    return rec;
  }

  const parents = await db.all(`SELECT DISTINCT i.* FROM items i JOIN boms b ON b.parent_id=i.id WHERE i.active=1 ORDER BY i.sku`);
  const parentRecs = [];
  for (const p of parents) {
    const rec = {
      id: p.id, sku: p.sku, name: p.name, level: 0, uom: p.uom, lead_time_days: p.lead_time_days, lt_weeks: ltWeeks(p.lead_time_days),
      lot_size: p.lot_size || 0, on_hand: netParent ? (sm.onHand[p.id] || 0) : 0, gross: zero(), scheduled: zero(),
      need_dates: new Array(n).fill(null), pegging: [], planned: [], source: 'Make (work order)', art: p.art,
    };
    const sos = await db.all(`SELECT o.number, o.requested_date, o.order_date, c.name AS customer, l.qty FROM so_lines l JOIN sales_orders o ON o.id=l.order_id
      LEFT JOIN customers c ON c.id=o.customer_id WHERE o.status='Order Placed' AND l.item_id=? ORDER BY o.requested_date`, [p.id]);
    for (const s of sos) {
      const date = s.requested_date || U.dateOf(s.order_date);
      const i = idxOf(date);
      if (i === null) continue;
      rec.gross[i] += s.qty;
      rec.need_dates[i] = rec.need_dates[i] && rec.need_dates[i] < date ? rec.need_dates[i] : date;
      rec.pegging.push({ ref: s.number, customer: s.customer, qty: s.qty, date, bucket: i });
    }
    if (netParent) {
      const wos = await db.all(`SELECT number, status, due_date, qty_planned, qty_started FROM production_orders WHERE item_id=? AND status IN ('Planned','In Progress')`, [p.id]);
      rec.beyond = [];
      for (const w of wos) {
        const i = idxOf(w.due_date);
        if (i === null) { const q = w.status === 'Planned' ? w.qty_planned : w.qty_started; rec.beyond.push({ ref: w.number, qty: q }); rec.pegging.push({ ref: w.number, customer: `Scheduled receipt (${w.status}) — due after the horizon`, qty: q, date: w.due_date, bucket: null, receipt: true }); continue; }
        rec.scheduled[Math.max(1, i)] += w.status === 'Planned' ? w.qty_planned : w.qty_started;
        rec.pegging.push({ ref: w.number, customer: `Scheduled receipt (${w.status})`, qty: w.status === 'Planned' ? w.qty_planned : w.qty_started, date: w.due_date, bucket: Math.max(1, i), receipt: true });
      }
    }
    parentRecs.push(runGrid(rec));
  }

  // explode parent planned releases (and firm planned work orders not yet started) into component gross requirements
  const compMap = {};
  const comp = (id) => {
    if (!compMap[id]) {
      const c = itemsById[id];
      compMap[id] = {
        id: c.id, sku: c.sku, name: c.name, level: 1, uom: c.uom, lead_time_days: c.lead_time_days, lt_weeks: ltWeeks(c.lead_time_days),
        lot_size: c.lot_size || 0, on_hand: sm.onHand[c.id] || 0, gross: zero(), scheduled: zero(), need_dates: new Array(n).fill(null),
        pegging: [], planned: [], source: 'Buy (purchase order)', supplier_id: c.supplier_id,
        supplier: supName[c.supplier_id] || null, art: c.art, avg_cost: c.avg_cost, parents: new Set(),
      };
    }
    return compMap[id];
  };
  for (const pr of parentRecs) {
    const bom = await S.bomOf(pr.id);
    for (const pl of pr.planned) {
      for (const b of bom) {
        const c = comp(b.component_id);
        const q = pl.qty * b.qty_per;
        const date = pl.order_by < today ? today : pl.order_by;
        c.gross[pl.release_bucket] += q;
        c.need_dates[pl.release_bucket] = c.need_dates[pl.release_bucket] && c.need_dates[pl.release_bucket] < date ? c.need_dates[pl.release_bucket] : date;
        c.pegging.push({ ref: `${pr.sku} planned order`, customer: `${pl.qty} × ${pr.name} × ${b.qty_per} per`, qty: U.r4(q), date, bucket: pl.release_bucket });
        c.parents.add(pr.sku);
      }
    }
  }
  const firm = await db.all(`SELECT w.*, i.lead_time_days, i.sku AS psku, i.name AS pname FROM production_orders w JOIN items i ON i.id=w.item_id WHERE w.status='Planned'`);
  for (const w of firm) {
    const start = U.addDays(w.due_date, -(w.lead_time_days || 0));
    const i = idxOf(start);
    if (i === null) continue;
    for (const b of await S.bomOf(w.item_id)) {
      const c = comp(b.component_id);
      const q = w.qty_planned * b.qty_per;
      c.gross[i] += q;
      const date = start < today ? today : start;
      c.need_dates[i] = c.need_dates[i] && c.need_dates[i] < date ? c.need_dates[i] : date;
      c.pegging.push({ ref: w.number, customer: `Firm work order: ${w.qty_planned} × ${w.pname}`, qty: U.r4(q), date, bucket: i });
      c.parents.add(w.psku);
    }
  }
  // make sure every BOM component appears, even with zero demand
  for (const b of await db.all('SELECT DISTINCT component_id FROM boms')) comp(b.component_id);
  const openLines = await db.all(`SELECT l.item_id, p.number, p.status, p.expected_date, p.order_date, s.lead_time_days, l.qty_ordered-l.qty_received AS rem FROM po_lines l JOIN purchase_orders p ON p.id=l.po_id
      LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE p.status IN ('Draft','Order Sent','Partially Received') AND l.qty_ordered>l.qty_received`);
  const compRecs = Object.values(compMap).map(c => {
    const pos = openLines.filter(x => x.item_id === c.id);
    c.beyond = [];
    for (const p of pos) {
      // a draft PO isn't sent yet: expect it one lead time from today
      const exp = p.status === 'Draft' ? U.addDays(today, p.lead_time_days || c.lead_time_days || 14) : p.expected_date;
      const label = p.status === 'Draft' ? 'Draft PO (not sent yet)' : 'Open PO (scheduled receipt)';
      let i = idxOf(exp);
      if (i === null) { c.beyond.push({ ref: p.number, qty: p.rem }); c.pegging.push({ ref: p.number, customer: `${label} — due after the horizon`, qty: p.rem, date: exp, bucket: null, receipt: true }); continue; }
      const late = i === 0;
      if (late) i = 1; // overdue receipts are assumed to arrive this week
      c.scheduled[i] += p.rem;
      c.pegging.push({ ref: p.number, customer: late ? 'Open PO — overdue, expected this week' : label, qty: p.rem, date: exp, bucket: i, receipt: true });
    }
    c.parents = [...c.parents];
    return runGrid(c);
  });
  compRecs.sort((a, b) => a.sku.localeCompare(b.sku));

  const suggestions = [];
  for (const r of [...parentRecs, ...compRecs]) {
    for (const pl of r.planned) {
      suggestions.push({
        item_id: r.id, sku: r.sku, name: r.name, level: r.level, action: r.level === 0 ? 'Work order' : 'Purchase order',
        supplier_id: r.supplier_id || null, supplier: r.supplier || null, qty: U.r4(pl.qty), need_date: pl.need_date,
        order_by: pl.order_by, late: pl.late, release_bucket: buckets[pl.release_bucket].label, uom: r.uom,
        est_cost: r.avg_cost ? U.r2(r.avg_cost * pl.qty) : null,
      });
    }
  }
  suggestions.sort((a, b) => a.order_by.localeCompare(b.order_by));
  return { today, week1: w1, weeks, net_parent: netParent, buckets, parents: parentRecs, components: compRecs, suggestions };
}

// ---------- finance ----------
async function pnl(from, to) {
  const sales = await db.get(`SELECT COALESCE(SUM(l.qty*l.unit_price),0) AS gross, COALESCE(SUM(l.qty*l.unit_price*l.discount_pct/100.0),0) AS disc,
      COALESCE(SUM(l.qty*l.unit_cost),0) AS cogs, COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(l.qty),0) AS units
    FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to`, { from, to });
  const tax = await db.val(`SELECT COALESCE(SUM(tax),0) FROM sales_orders WHERE fulfilled_date IS NOT NULL AND substr(fulfilled_date,1,10) BETWEEN @from AND @to`, { from, to });
  const ret = await db.get(`SELECT COALESCE(SUM(refund),0) AS refund, COALESCE(SUM(tax_refund),0) AS tax_refund, COALESCE(SUM(cogs_reversed),0) AS cogs_rev, COUNT(*) AS n
    FROM returns WHERE substr(date,1,10) BETWEEN @from AND @to`, { from, to });
  const shrink = -(await db.val(`SELECT COALESCE(SUM(value),0) FROM inv_txns WHERE type='adjust' AND substr(ts,1,10) BETWEEN @from AND @to`, { from, to }) || 0);
  const scrap = await db.val(`SELECT COALESCE(SUM(scrap_cost),0) FROM production_orders WHERE status='Completed' AND substr(finish_time,1,10) BETWEEN @from AND @to`, { from, to }) || 0;
  const expenses = await db.all(`SELECT category, SUM(amount) AS amount FROM expenses WHERE date BETWEEN @from AND @to GROUP BY category ORDER BY amount DESC`, { from, to });
  const grossSales = U.r2(sales.gross), discounts = U.r2(sales.disc), returns = U.r2(ret.refund);
  const netSales = U.r2(grossSales - discounts - returns);
  const cogs = U.r2(sales.cogs - ret.cogs_rev);
  const grossProfit = U.r2(netSales - cogs);
  const opex = [...expenses.map(e => ({ label: e.category, amount: U.r2(e.amount) })),
    { label: 'Inventory shrink, damage & write-offs', amount: U.r2(shrink), computed: true },
    { label: 'Production scrap', amount: U.r2(scrap), computed: true }];
  const totalOpex = U.r2(opex.reduce((s, e) => s + e.amount, 0));
  return {
    from, to, gross_sales: grossSales, discounts, returns, net_sales: netSales, cogs, cogs_sales: U.r2(sales.cogs), cogs_reversed: U.r2(ret.cogs_rev),
    gross_profit: grossProfit, gross_margin: netSales ? U.r4(grossProfit / netSales) : 0, opex, total_opex: totalOpex,
    operating_income: U.r2(grossProfit - totalOpex), net_margin: netSales ? U.r4((grossProfit - totalOpex) / netSales) : 0,
    sales_tax_collected: U.r2(tax - ret.tax_refund), orders: sales.orders, units: sales.units, return_count: ret.n,
  };
}
async function monthlyPnl(months = 6) {
  const out = [];
  const t = U.parseDate(U.today());
  for (let k = months - 1; k >= 0; k--) {
    const d = new Date(t.getFullYear(), t.getMonth() - k, 1);
    const from = U.fmtDate(d);
    const to = U.fmtDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    const p = await pnl(from, to > U.today() ? U.today() : to);
    out.push({ month: from.slice(0, 7), label: d.toLocaleString('en-US', { month: 'short', year: '2-digit' }), ...p });
  }
  return out;
}
async function inventoryValueAt(date, category) {
  return await db.val(`SELECT COALESCE(SUM(t.value),0) FROM inv_txns t ${category ? 'JOIN items i ON i.id=t.item_id' : ''} WHERE substr(t.ts,1,10) <= @d ${category ? 'AND i.category=@c' : ''}`, { d: date, c: category || null }) || 0;
}
async function valuation() {
  const rows = await db.all(`SELECT i.id, i.sku, i.name, i.category, i.kind, i.avg_cost, i.price, l.id AS loc_id, l.code AS loc_code, l.name AS loc_name, l.sellable, inv.qty
    FROM inventory inv JOIN items i ON i.id=inv.item_id JOIN locations l ON l.id=inv.location_id WHERE inv.qty<>0 ORDER BY i.sku, l.id`);
  const byItem = {}, byLoc = {}, byCat = {};
  let total = 0, retail = 0;
  for (const r of rows) {
    const v = r.qty * r.avg_cost;
    total += v; if (r.sellable) retail += r.qty * r.price;
    byItem[r.id] = byItem[r.id] || { id: r.id, sku: r.sku, name: r.name, category: r.category, avg_cost: r.avg_cost, price: r.price, qty: 0, value: 0, locs: {} };
    byItem[r.id].qty += r.qty; byItem[r.id].value += v; byItem[r.id].locs[r.loc_code] = r.qty;
    byLoc[r.loc_code] = byLoc[r.loc_code] || { code: r.loc_code, name: r.loc_name, qty: 0, value: 0 };
    byLoc[r.loc_code].qty += r.qty; byLoc[r.loc_code].value += v;
    byCat[r.category] = byCat[r.category] || { category: r.category, qty: 0, value: 0 };
    byCat[r.category].qty += r.qty; byCat[r.category].value += v;
  }
  const fix = o => Object.values(o).map(x => ({ ...x, value: U.r2(x.value) })).sort((a, b) => b.value - a.value);
  return { method: 'Weighted average cost', total: U.r2(total), retail_value: U.r2(retail), ledger_total: U.r2(await inventoryValueAt(U.today())),
    items: fix(byItem), locations: fix(byLoc), categories: fix(byCat) };
}
async function turnover(from, to) {
  const p = await pnl(from, to);
  const days = U.daysBetween(from, to) + 1;
  const points = [U.addDays(from, -1)];
  let d = U.parseDate(from);
  while (true) { const eom = U.fmtDate(new Date(d.getFullYear(), d.getMonth() + 1, 0)); if (eom >= to) break; points.push(eom); d = new Date(d.getFullYear(), d.getMonth() + 1, 1); }
  points.push(to);
  // one query: daily value change by category → cumulative value at any date
  const deltas = await db.all(`SELECT substr(t.ts,1,10) AS d, i.category AS c, SUM(t.value) AS v FROM inv_txns t JOIN items i ON i.id=t.item_id GROUP BY substr(t.ts,1,10), i.category`);
  const valueAt = (date, cat) => deltas.reduce((acc, r) => acc + (r.d <= date && (!cat || r.c === cat) ? r.v : 0), 0);
  const snaps = points.map(x => ({ date: x, value: U.r2(valueAt(x)) }));
  const avgInv = U.mean(snaps.map(s => s.value));
  const turns = avgInv ? p.cogs / avgInv : 0;
  const annual = turns * 365 / days;
  const cats = await db.all(`SELECT i.category, -SUM(CASE WHEN t.type='sale' THEN t.value WHEN t.type='return' THEN t.value ELSE 0 END) AS cogs
    FROM inv_txns t JOIN items i ON i.id=t.item_id WHERE t.type IN ('sale','return') AND substr(t.ts,1,10) BETWEEN @from AND @to GROUP BY i.category`, { from, to });
  const byCat = cats.map(c => {
    const avg = U.mean(points.map(x => valueAt(x, c.category)));
    const t2 = avg ? c.cogs / avg * 365 / days : 0;
    return { category: c.category, cogs: U.r2(c.cogs), avg_inventory: U.r2(avg), annual_turns: U.r2(t2), days_on_hand: t2 ? Math.round(365 / t2) : null };
  }).sort((a, b) => b.annual_turns - a.annual_turns);
  return { from, to, days, cogs: p.cogs, gross_profit: p.gross_profit, snapshots: snaps, avg_inventory: U.r2(avgInv), period_turns: U.r2(turns),
    annual_turns: U.r2(annual), days_on_hand: annual ? Math.round(365 / annual) : null, gmroi: avgInv ? U.r2(p.gross_profit / avgInv * 365 / days) : 0, categories: byCat };
}

// ---------- supplier scorecards ----------
async function scorecards() {
  const grace = await S.settingNum('on_time_grace_days', 1);
  const today = U.today();
  const tKeep = await S.settingNum('score_keep', 88), tWatch = await S.settingNum('score_watch', 75);
  const [allPos, allLines, lastRecs, allPays] = await Promise.all([
    db.all(`SELECT * FROM purchase_orders WHERE status NOT IN ('Draft','Cancelled') ORDER BY order_date, id`),
    db.all('SELECT po_id, qty_ordered, qty_received, unit_cost FROM po_lines'),
    db.all('SELECT po_id, MAX(date) AS d FROM po_receipts GROUP BY po_id'),
    db.all('SELECT po_id, date FROM supplier_payments'),
  ]);
  const group = (rows, k) => { const m = {}; for (const r of rows) (m[r[k]] = m[r[k]] || []).push(r); return m; };
  const linesBy = group(allLines, 'po_id'), paysBy = group(allPays, 'po_id'), posBy = group(allPos, 'supplier_id');
  const lastBy = Object.fromEntries(lastRecs.map(r => [r.po_id, r.d]));
  return (await db.all('SELECT * FROM suppliers ORDER BY name')).map(s => {
    const pos = posBy[s.id] || [];
    let onTime = 0, evaluated = 0, ordered = 0, received = 0, ltSum = 0, ltN = 0, owed = 0, overdue = 0, spend = 0, paidOnTime = 0, paidN = 0;
    let nextDue = null; const history = [];
    for (const p of pos) {
      const lines = linesBy[p.id] || [];
      const lastRec = lastBy[p.id] || null;
      const recVal = lines.reduce((x, l) => x + l.qty_received * l.unit_cost, 0);
      spend += recVal;
      const done = ['Received', 'Closed'].includes(p.status) && lastRec;
      const overdueOpen = ['Order Sent', 'Partially Received'].includes(p.status) && p.expected_date < U.addDays(today, -grace);
      if (done || overdueOpen) {
        evaluated++;
        const delivered = done ? (p.received_date || lastRec) : null;
        const ok = delivered && U.daysBetween(p.expected_date, delivered) <= grace;
        if (ok) onTime++;
        ordered += lines.reduce((x, l) => x + l.qty_ordered, 0);
        received += lines.reduce((x, l) => x + l.qty_received, 0);
        if (delivered) { ltSum += U.daysBetween(p.order_date, delivered); ltN++; }
        history.push({ number: p.number, order_date: p.order_date, expected: p.expected_date, delivered, on_time: !!ok, actual_lt: delivered ? U.daysBetween(p.order_date, delivered) : null });
      }
      const bal = recVal - p.paid_amount;
      if (bal > 0.005) { owed += bal; if (p.due_date && p.due_date < today) overdue += bal; if (p.due_date && (!nextDue || p.due_date < nextDue.date)) nextDue = { date: p.due_date, po: p.number, amount: U.r2(bal) }; }
      for (const pay of paysBy[p.id] || []) { paidN++; if (!p.due_date || pay.date <= p.due_date) paidOnTime++; }
    }
    const onTimeRate = evaluated ? onTime / evaluated : null;
    const fillRate = ordered ? received / ordered : null;
    const avgLt = ltN ? ltSum / ltN : null;
    const ltAccuracy = avgLt ? Math.min(1, s.lead_time_days / avgLt) : null;
    const score = evaluated ? Math.round(100 * (0.4 * (onTimeRate ?? 0) + 0.3 * (fillRate ?? 0) + 0.3 * (ltAccuracy ?? 0))) : null;
    const verdict = score === null ? 'Not enough history' : score >= tKeep ? 'Keep' : score >= tWatch ? 'Watch' : 'Replace';
    return {
      id: s.id, name: s.name, website: s.website, contact_name: s.contact_name, email: s.email, phone: s.phone, terms_label: s.terms_label, payment_terms_days: s.payment_terms_days,
      quoted_lead_days: s.lead_time_days, po_count: pos.length, evaluated, on_time_rate: onTimeRate === null ? null : U.r4(onTimeRate),
      avg_actual_lead_days: avgLt === null ? null : Math.round(avgLt * 10) / 10, lead_time_variance: avgLt === null ? null : Math.round((avgLt - s.lead_time_days) * 10) / 10,
      fill_rate: fillRate === null ? null : U.r4(fillRate), units_ordered: ordered, units_received: received, spend: U.r2(spend),
      owed: U.r2(owed), overdue: U.r2(overdue), next_due: nextDue, paid_on_time_rate: paidN ? U.r4(paidOnTime / paidN) : null,
      score, verdict, history: history.slice(-12),
    };
  });
}

// ---------- production metrics ----------
async function productionReport(from, to) {
  const orders = await db.all(`SELECT w.*, i.name AS item_name, i.sku, l.name AS location_name FROM production_orders w JOIN items i ON i.id=w.item_id LEFT JOIN locations l ON l.id=w.location_id
    WHERE w.status='Completed' AND substr(w.finish_time,1,10) BETWEEN @from AND @to ORDER BY w.finish_time DESC`, { from, to });
  const started = orders.reduce((s, o) => s + o.qty_started, 0);
  const good = orders.reduce((s, o) => s + o.qty_good, 0);
  const scrap = orders.reduce((s, o) => s + o.qty_scrapped, 0);
  const rework = orders.reduce((s, o) => s + o.qty_reworked, 0);
  const cycle = orders.filter(o => o.start_time && o.finish_time).map(o => U.hoursBetween(o.start_time, o.finish_time));
  const onTime = orders.filter(o => U.dateOf(o.finish_time) <= o.due_date).length;
  const days = U.daysBetween(from, to) + 1;
  const reasons = {};
  for (const o of orders) {
    if (o.qty_scrapped) { const k = o.scrap_reason; reasons[k] = reasons[k] || { code: k, label: S.reasonLabel('scrap', k), type: 'Scrap', qty: 0, cost: 0 }; reasons[k].qty += o.qty_scrapped; reasons[k].cost += o.scrap_cost; }
    if (o.qty_reworked) { const k = o.rework_reason; reasons[k] = reasons[k] || { code: k, label: S.reasonLabel('rework', k), type: 'Rework', qty: 0, cost: 0 }; reasons[k].qty += o.qty_reworked; }
  }
  const byItem = {};
  for (const o of orders) {
    const b = byItem[o.item_id] = byItem[o.item_id] || { sku: o.sku, name: o.item_name, orders: 0, started: 0, good: 0, scrapped: 0, reworked: 0, cost: 0 };
    b.orders++; b.started += o.qty_started; b.good += o.qty_good; b.scrapped += o.qty_scrapped; b.reworked += o.qty_reworked; b.cost += o.component_cost;
  }
  return {
    from, to, orders, metrics: {
      orders_completed: orders.length, units_started: started, units_good: good, units_scrapped: scrap, units_reworked: rework,
      yield: started ? U.r4(good / started) : null, first_pass_yield: started ? U.r4((good - rework) / started) : null,
      scrap_rate: started ? U.r4(scrap / started) : null, rework_rate: started ? U.r4(rework / started) : null,
      avg_cycle_hours: cycle.length ? Math.round(U.mean(cycle) * 10) / 10 : null, on_time_rate: orders.length ? U.r4(onTime / orders.length) : null,
      throughput_per_week: U.r2(good / days * 7), scrap_cost: U.r2(orders.reduce((s, o) => s + o.scrap_cost, 0)),
      avg_unit_cost: good ? U.r2(orders.reduce((s, o) => s + o.unit_cost * o.qty_good, 0) / good) : null,
    },
    reasons: Object.values(reasons).map(r => ({ ...r, cost: U.r2(r.cost) })).sort((a, b) => b.qty - a.qty),
    by_item: Object.values(byItem).map(b => ({ ...b, cost: U.r2(b.cost), yield: b.started ? U.r4(b.good / b.started) : null })),
  };
}

// ---------- reports ----------
async function salesByPeriod(from, to, group = 'day') {
  const keyOf = d => (group === 'month' ? d.slice(0, 7) : group === 'week' ? U.mondayOf(d) : d);
  const sales = await db.all(`SELECT substr(o.fulfilled_date,1,10) AS d, COUNT(DISTINCT o.id) AS orders, SUM(l.qty) AS units, SUM(l.qty*l.unit_price*(1-l.discount_pct/100.0)) AS sales, SUM(l.qty*l.unit_cost) AS cogs
    FROM sales_orders o JOIN so_lines l ON l.order_id=o.id WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to GROUP BY substr(o.fulfilled_date,1,10)`, { from, to });
  const rets = await db.all(`SELECT substr(date,1,10) AS d, SUM(refund) AS refund, SUM(cogs_reversed) AS cogs FROM returns WHERE substr(date,1,10) BETWEEN @from AND @to GROUP BY substr(date,1,10)`, { from, to });
  const agg = {};
  const slot = k => (agg[k] = agg[k] || { orders: 0, units: 0, sales: 0, cogs: 0, refund: 0, rcogs: 0 });
  for (const r of sales) { const a = slot(keyOf(r.d)); a.orders += r.orders; a.units += r.units; a.sales += r.sales; a.cogs += r.cogs; }
  for (const r of rets) { const a = slot(keyOf(r.d)); a.refund += r.refund; a.rcogs += r.cogs; }
  return Object.keys(agg).sort().map(k => {
    const a = agg[k]; const net = a.sales - a.refund, cogs = a.cogs - a.rcogs;
    return { period: k, orders: a.orders, units: a.units, gross_sales: U.r2(a.sales), returns: U.r2(a.refund), net_sales: U.r2(net), cogs: U.r2(cogs), gross_profit: U.r2(net - cogs), margin: net ? U.r4((net - cogs) / net) : 0 };
  });
}
async function topItems(from, to, limit = 10) {
  return (await db.all(`SELECT i.id, i.sku, i.name, i.category, i.art, i.image, SUM(l.qty - l.returned_qty) AS units,
      SUM((l.qty - l.returned_qty)*l.unit_price*(1-l.discount_pct/100.0)) AS revenue, SUM((l.qty - l.returned_qty)*l.unit_cost) AS cogs
    FROM so_lines l JOIN sales_orders o ON o.id=l.order_id JOIN items i ON i.id=l.item_id
    WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to GROUP BY i.id ORDER BY revenue DESC LIMIT @lim`, { from, to, lim: Number(limit) }))
    .map(r => ({ ...r, revenue: U.r2(r.revenue), cogs: U.r2(r.cogs), gross_profit: U.r2(r.revenue - r.cogs), margin: r.revenue ? U.r4((r.revenue - r.cogs) / r.revenue) : 0 }));
}
async function lowStock() {
  return (await policy()).filter(p => p.reorder_now || p.on_hand <= p.reorder_point).sort((a, b) => (a.order_by || '').localeCompare(b.order_by || ''));
}
async function inventoryByLocation() {
  const locs = await db.all('SELECT * FROM locations ORDER BY id');
  const items = await db.all('SELECT id, sku, name, category, avg_cost, reorder_point, uom, art, image FROM items WHERE active=1 ORDER BY category, sku');
  const inv = await db.all('SELECT * FROM inventory');
  const sm = await stockMaps();
  const m = {};
  for (const r of inv) m[`${r.item_id}:${r.location_id}`] = r.qty;
  return { locations: locs, rows: items.map(i => {
    const q = Object.fromEntries(locs.map(l => [l.id, m[`${i.id}:${l.id}`] || 0]));
    const total = Object.values(q).reduce((s, x) => s + x, 0);
    return { ...i, qty: q, total, committed: sm.committed[i.id] || 0, on_order: sm.onOrder[i.id] || 0, value: U.r2(total * i.avg_cost) };
  }) };
}
async function returnsAnalysis(from, to) {
  const rows = await db.all(`SELECT rl.reason_code, SUM(rl.qty) AS units, SUM(rl.qty*rl.unit_price) AS value, COUNT(DISTINCT rl.return_id) AS returns
    FROM return_lines rl JOIN returns r ON r.id=rl.return_id WHERE substr(r.date,1,10) BETWEEN @from AND @to GROUP BY rl.reason_code ORDER BY units DESC`, { from, to });
  const sold = await db.val(`SELECT COALESCE(SUM(l.qty),0) FROM so_lines l JOIN sales_orders o ON o.id=l.order_id WHERE o.fulfilled_date IS NOT NULL AND substr(o.fulfilled_date,1,10) BETWEEN @from AND @to`, { from, to }) || 0;
  const units = rows.reduce((s, r) => s + r.units, 0), qual = rows.filter(r => S.isQualityReason(r.reason_code)).reduce((s, r) => s + r.units, 0);
  return { reasons: rows.map(r => ({ ...r, value: U.r2(r.value), label: S.reasonLabel('return', r.reason_code), quality: S.isQualityReason(r.reason_code) })),
    units_returned: units, quality_units: qual, units_sold: sold, return_rate: sold ? U.r4(units / sold) : 0, quality_rate: sold ? U.r4(qual / sold) : 0 };
}

async function dashboard() {
  const today = U.today();
  const mStart = today.slice(0, 8) + '01';
  const pToday = await pnl(today, today), pMonth = await pnl(mStart, today);
  // everything sold today (POS + online + sales orders, before tax, net of discounts) — a sale counts the moment it is
  // placed. Revenue in the P&L is still recognised when the order is fulfilled (picked up / delivered).
  const booked = await db.get(`SELECT COALESCE(SUM(subtotal - discount),0) AS amount, COUNT(*) AS n FROM sales_orders
    WHERE status <> 'Cancelled' AND channel <> 'Exchange' AND substr(order_date,1,10) = @t`, { t: today });
  const last30 = await pnl(U.addDays(today, -29), today), prev30 = await pnl(U.addDays(today, -59), U.addDays(today, -30));
  const pol = await policy();
  const reorder = pol.filter(p => p.reorder_now).sort((a, b) => a.inventory_position / Math.max(1, a.reorder_point) - b.inventory_position / Math.max(1, b.reorder_point));
  const val = await valuation();
  const turn = await turnover(U.addDays(today, -179), today);
  const openOrders = await db.val("SELECT COUNT(*) FROM sales_orders WHERE status='Order Placed'");
  const backorders = await db.all(`SELECT o.number, o.id, c.name AS customer, i.name, l.backorder_qty, l.eta_date FROM so_lines l JOIN sales_orders o ON o.id=l.order_id JOIN items i ON i.id=l.item_id
    LEFT JOIN customers c ON c.id=o.customer_id WHERE o.status='Order Placed' AND l.backorder_qty>0 ORDER BY l.eta_date`);
  const latePOs = await db.all(`SELECT p.id, p.number, s.name AS supplier, p.expected_date FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id
    WHERE p.status IN ('Order Sent','Partially Received') AND p.expected_date < @t ORDER BY p.expected_date`, { t: today });
  const openPOs = await db.val("SELECT COUNT(*) FROM purchase_orders WHERE status IN ('Order Sent','Partially Received')");
  const due7 = await db.all(`SELECT p.number, s.name AS supplier, p.due_date, p.total, p.paid_amount FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id WHERE p.due_date IS NOT NULL AND p.due_date <= @d AND p.status IN ('Received','Partially Received')`, { d: U.addDays(today, 7) });
  const trend = await salesByPeriod(U.addDays(U.mondayOf(today), -7 * 25), today, 'week');
  const mrpRes = await mrp();
  const cards = await scorecards();
  const recs = [];
  for (const r of reorder.slice(0, 6)) recs.push({ type: 'reorder', text: `Reorder ${r.suggested_qty} × ${r.name} (EOQ ${r.eoq}) — position ${r.inventory_position} ≤ ROP ${r.reorder_point}`, item_id: r.id, order_by: r.order_by });
  for (const s of mrpRes.suggestions.filter(x => x.late).slice(0, 4)) recs.push({ type: 'mrp', text: `MRP: ${s.action} for ${s.qty} ${s.uom} ${s.name} was due ${s.order_by} — expedite`, item_id: s.item_id, order_by: s.order_by });
  for (const p of pol.filter(p => Math.abs(p.rop_recommended - p.reorder_point) >= Math.max(2, p.reorder_point * 0.25)).slice(0, 4)) recs.push({ type: 'policy', text: `Update ${p.name} reorder point ${p.reorder_point} → ${p.rop_recommended} (demand changed)`, item_id: p.id });
  for (const c of cards.filter(c => c.verdict === 'Replace' || c.verdict === 'Watch')) recs.push({ type: 'supplier', text: `${c.name}: score ${c.score} (${c.verdict}) — on-time ${Math.round(c.on_time_rate * 100)}%, fill ${Math.round(c.fill_rate * 100)}%`, supplier_id: c.id });
  return {
    today, sales_today: pToday.net_sales, orders_today: pToday.orders, booked_today: U.r2(booked.amount), booked_orders_today: booked.n, mtd: pMonth, last30, prev30,
    inventory_value: val.total, retail_value: val.retail_value, turnover: turn, open_orders: openOrders, backorders,
    reorder_count: reorder.length, reorder: reorder.slice(0, 8), late_pos: latePOs, open_pos: openPOs, payables_due: due7,
    trend, recommendations: recs, mrp_late: mrpRes.suggestions.filter(s => s.late).length, mrp_actions: mrpRes.suggestions.length,
    pending_inquiries: await db.val("SELECT COUNT(*) FROM inquiries WHERE status='Open'"),
    activity: await db.all('SELECT * FROM activity ORDER BY id DESC LIMIT 12'),
    top: await topItems(U.addDays(today, -29), today, 5),
  };
}

export { demandHistory, policy, mrp, pnl, monthlyPnl, valuation, inventoryValueAt, turnover, scorecards, productionReport, salesByPeriod, topItems, lowStock, inventoryByLocation, returnsAnalysis, dashboard };
