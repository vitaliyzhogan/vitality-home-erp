// Calendar date picker that blocks out closed days (Saturdays, Sundays, company holidays) so nobody can pick them.
import { closedReason, holidays, addDaysIso } from './calendar.js';
import { esc } from './core.js';

const loc = () => document.documentElement.lang || 'en-US';
const pad = n => String(n).padStart(2, '0');

// mount(el, { value, min, max, onChange }) → { get value(), set(v) }
export function dayPicker(el, { value, min, max, onChange } = {}) {
  let sel = value || null;
  let [vy, vm] = (sel || min).split('-').map(Number);
  function draw() {
    const first = `${vy}-${pad(vm)}-01`;
    const startDow = new Date(Date.UTC(vy, vm - 1, 1)).getUTCDay();
    const days = new Date(Date.UTC(vy, vm, 0)).getUTCDate();
    const title = new Date(Date.UTC(vy, vm - 1, 1)).toLocaleDateString(loc(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
    // week starts Sunday; header names from the browser in the current language
    const wd = [...Array(7)].map((_, i) => new Date(Date.UTC(2023, 0, 1 + i)).toLocaleDateString(loc(), { weekday: 'narrow', timeZone: 'UTC' }));
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push('<span class="dp-cell pad"></span>');
    const hol = holidays(vy);
    const closedHere = [];
    for (let d = 1; d <= days; d++) {
      const iso = `${vy}-${pad(vm)}-${pad(d)}`;
      const why = closedReason(iso);
      const past = (min && iso < min) || (max && iso > max);
      const isHol = !!hol[iso];
      if (isHol && !past) closedHere.push(iso);
      const cls = ['dp-cell', why ? 'closed' : '', isHol ? 'holiday' : '', past ? 'past' : '', iso === sel ? 'sel' : ''].filter(Boolean).join(' ');
      const dis = why || past;
      cells.push(`<button type="button" class="${cls}" data-d="${iso}" ${dis ? 'disabled' : ''} title="${esc(why || (past ? '' : 'Available'))}" aria-label="${iso}${why ? ' — ' + esc(why) : ''}">${d}</button>`);
    }
    const prevOk = !min || first > min.slice(0, 8) + '01';
    const nm = vm === 12 ? `${vy + 1}-01-01` : `${vy}-${pad(vm + 1)}-01`;
    const nextOk = !max || nm <= max;
    const fmt = s => new Date(s + 'T12:00:00Z').toLocaleDateString(loc(), { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    el.innerHTML = `<div class="dp"><div class="dp-head"><button type="button" class="icon-btn" data-nav="-1" ${prevOk ? '' : 'disabled'} aria-label="Previous month">‹</button><b>${esc(title)}</b><button type="button" class="icon-btn" data-nav="1" ${nextOk ? '' : 'disabled'} aria-label="Next month">›</button></div>
      <div class="dp-grid">${wd.map((w, i) => `<span class="dp-wd ${i === 0 || i === 6 ? 'we' : ''}">${esc(w)}</span>`).join('')}${cells.join('')}</div>
      <div class="dp-legend"><span><i class="k-open"></i>Open days</span><span><i class="k-closed"></i>Closed: Saturdays, Sundays &amp; holidays</span></div>
      ${closedHere.length ? `<div class="dp-hol">${closedHere.map(d => `<div><b>${esc(fmt(d))}</b> · <span>${esc(hol[d])}</span></div>`).join('')}</div>` : ''}</div>`;
  }
  el.addEventListener('click', e => {
    const n = e.target.closest('[data-nav]');
    if (n) { vm += Number(n.dataset.nav); if (vm < 1) { vm = 12; vy--; } if (vm > 12) { vm = 1; vy++; } draw(); return; }
    const b = e.target.closest('[data-d]');
    if (b && !b.disabled) { sel = b.dataset.d; draw(); onChange && onChange(sel); }
  });
  draw();
  return { get value() { return sel; }, set(v) { sel = v; if (v) [vy, vm] = v.split('-').map(Number); draw(); }, redraw: draw };
}
export { addDaysIso };
