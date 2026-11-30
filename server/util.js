// Shared helpers: dates (local time, ISO-like strings), rounding, statistics.
const pad = n => String(n).padStart(2, '0');

function fmtDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function fmtTs(d) { return `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
function parseDate(s) {
  if (!s) return null;
  if (s instanceof Date) return new Date(s.getTime());
  const [datePart, timePart] = String(s).replace('T', ' ').split(' ');
  const [y, m, d] = datePart.split('-').map(Number);
  let hh = 0, mm = 0, ss = 0;
  if (timePart) [hh, mm, ss] = timePart.split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, ss || 0);
}
// "now" in the business's time zone (the cloud runtime is UTC; the store is in Utah)
const TZ = (typeof process !== 'undefined' && process.env && process.env.VH_TZ) || 'America/Denver';
let tzFmt = null;
function nowLocal() {
  try {
    tzFmt = tzFmt || new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    const p = Object.fromEntries(tzFmt.formatToParts(new Date()).map(x => [x.type, x.value]));
    return new Date(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  } catch (_) { return new Date(); }
}
function today() { return fmtDate(nowLocal()); }
function nowTs() { return fmtTs(nowLocal()); }
function dateOf(ts) { return String(ts).slice(0, 10); }
function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + Math.round(n)); return fmtDate(d); }
function addDaysTs(s, n) { const d = parseDate(s); d.setTime(d.getTime() + n * 86400000); return fmtTs(d); }
function daysBetween(a, b) { // b - a in whole days
  const da = parseDate(dateOf(a)), db = parseDate(dateOf(b));
  return Math.round((db - da) / 86400000);
}
function hoursBetween(a, b) { return (parseDate(b) - parseDate(a)) / 3600000; }
function mondayOf(s) { const d = parseDate(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return fmtDate(d); }
function monthKey(s) { return String(s).slice(0, 7); }

const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const r4 = n => Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;

function mean(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0; }
function stdev(a) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}
// Inverse standard normal CDF (Acklam's approximation) — converts a service level into a z-score.
function zFromServiceLevel(p) {
  p = Math.min(Math.max(Number(p), 0.5), 0.9999);
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p <= 1 - pl) { q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

// UPC-A check digit
function upcCheck(eleven) {
  const ds = String(eleven).split('').map(Number);
  let odd = 0, even = 0;
  ds.forEach((d, i) => (i % 2 === 0 ? (odd += d) : (even += d)));
  return String((10 - ((odd * 3 + even) % 10)) % 10);
}
function makeUpc(seq) { const base = '86' + '0426' + String(seq).padStart(5, '0'); return base + upcCheck(base); }

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = msg => new HttpError(400, msg);

export {
  fmtDate, fmtTs, parseDate, today, nowTs, dateOf, addDays, addDaysTs, daysBetween, hoursBetween, mondayOf, monthKey,
  r2, r4, mean, stdev, zFromServiceLevel, makeUpc, upcCheck, HttpError, bad,
};
