// Vitality Home business calendar — shared by the storefront (date picker) and the server (validation).
// Nobody works on Saturdays, Sundays or company holidays, so pickups and deliveries can't be scheduled on them.
// Pure functions on 'YYYY-MM-DD' strings (no time zones involved).

const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
// nth weekday of a month (n = -1 → last)
function nthWeekday(y, m, weekday, n) {
  if (n > 0) { const first = dow(y, m, 1); return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7; }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return last - ((dow(y, m, last) - weekday + 7) % 7);
}
export function addDaysIso(s, n) { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }

const cache = {};
// Company holidays for one year: { 'YYYY-MM-DD': 'Name' }. Fixed-date holidays that land on a weekend are
// also observed on the nearest weekday (Saturday → Friday, Sunday → Monday), like federal holidays.
export function holidays(year) {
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
  add(1, nthWeekday(year, 1, 1, 3), 'Martin Luther King Jr. Day');
  add(2, nthWeekday(year, 2, 1, 3), "Presidents' Day");
  add(5, nthWeekday(year, 5, 1, -1), 'Memorial Day');
  add(6, 19, 'Juneteenth', true);
  add(7, 4, 'Independence Day', true);
  add(7, 24, 'Pioneer Day (Utah)', true);
  add(9, nthWeekday(year, 9, 1, 1), 'Labor Day');
  const tg = nthWeekday(year, 11, 4, 4);
  add(11, tg, 'Thanksgiving Day');
  add(11, tg + 1, 'Day after Thanksgiving');
  add(12, 24, 'Christmas Eve');
  add(12, 25, 'Christmas Day', true);
  add(12, 31, "New Year's Eve");
  return (cache[year] = out);
}

// Why a day is closed (null = open for pickups and deliveries)
export function closedReason(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return 'Invalid date';
  const [y, m, d] = s.split('-').map(Number);
  const w = dow(y, m, d);
  if (w === 6) return 'Saturday — closed';
  if (w === 0) return 'Sunday — closed';
  const h = holidays(y)[s];
  return h ? `${h} — closed` : null;
}
export const isBusinessDay = s => closedReason(s) === null;
// The first business day strictly after `s` (n = how many business days to skip forward)
export function nextBusinessDay(s, n = 1) { let d = s; let k = 0; while (k < n) { d = addDaysIso(d, 1); if (isBusinessDay(d)) k++; } return d; }
// First business day on or after `s`
export function onOrAfterBusinessDay(s) { let d = s; while (!isBusinessDay(d)) d = addDaysIso(d, 1); return d; }
