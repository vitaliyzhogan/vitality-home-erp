// Card entry for checkout and "My account". The full card number and security code are checked here in the
// browser and never sent anywhere: the server only receives the brand, last 4 digits, expiry, name and a token.
import { html, esc } from './core.js';

export function brandOf(num) {
  const n = String(num).replace(/\D/g, '');
  if (/^4/.test(n)) return 'Visa';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'American Express';
  if (/^(6011|65|64[4-9]|622)/.test(n)) return 'Discover';
  return null;
}
export function luhn(num) {
  const d = String(num).replace(/\D/g, '');
  let s = 0, alt = false;
  for (let i = d.length - 1; i >= 0; i--) { let x = Number(d[i]); if (alt) { x *= 2; if (x > 9) x -= 9; } s += x; alt = !alt; }
  return d.length >= 13 && s % 10 === 0;
}
const BRAND_MARK = { Visa: 'VISA', Mastercard: 'MC', 'American Express': 'AMEX', Discover: 'DISC' };
export const cardMark = b => html`<span class="card-mark cm-${String(b || '').split(' ')[0].toLowerCase()}">${BRAND_MARK[b] || 'CARD'}</span>`;
export const cardLabel = c => html`${cardMark(c.brand)} <span>${c.brand} •••• ${c.last4}</span> <span class="muted small">exp ${String(c.exp_month).padStart(2, '0')}/${String(c.exp_year).slice(-2)}</span>`;

// Demo cards (standard test numbers — they pass every check but no money moves). 4000 0000 0000 0002 is declined on purpose.
export const DEMO_CARD = { number: '4242 4242 4242 4242', cvc: '123' };
export const DECLINE_CARD = '4000000000000002';
const demoExp = () => { const d = new Date(); return `12/${String((d.getFullYear() + 3) % 100).padStart(2, '0')}`; };

export const cardFormHTML = (opts = {}) => html`<div class="card-form" data-cardform>
  <div class="demo-card"><div><b>Demo card</b> <span class="mono">${DEMO_CARD.number}</span> <span class="muted">· ${demoExp()} · CVC ${DEMO_CARD.cvc}</span></div><button type="button" class="btn ghost sm" data-democard>Use demo card</button></div>
  <label class="field"><span>Name on card</span><input data-c="holder" autocomplete="cc-name" value="${opts.holder || ''}"></label>
  <label class="field"><span>Card number</span><div class="cc-num"><input data-c="number" inputmode="numeric" autocomplete="cc-number" placeholder="1234 5678 9012 3456" maxlength="23"><span data-brand></span></div></label>
  <div class="form-grid"><label class="field"><span>Expiry (MM/YY)</span><input data-c="exp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" maxlength="5"></label>
    <label class="field"><span>Security code</span><input data-c="cvc" inputmode="numeric" autocomplete="cc-csc" placeholder="CVC" maxlength="4"></label></div>
  ${opts.saveOption ? html`<label class="inline small" style="margin-bottom:10px"><input type="checkbox" data-c="save" checked> Save this card to my account</label>` : ''}
  <p class="tiny muted secure-note">🔒 Demo checkout — no real charge is made. The full number and security code stay on this device; Vitality Home stores only the card type and last 4 digits.</p>
</div>`;

// Wire formatting + validation. read() → { card, save } or throws an Error with a friendly message.
export function wireCardForm(root) {
  const f = root.querySelector('[data-cardform]');
  if (!f) return null;
  const num = f.querySelector('[data-c=number]'), exp = f.querySelector('[data-c=exp]'), cvc = f.querySelector('[data-c=cvc]'), mark = f.querySelector('[data-brand]');
  num.addEventListener('input', () => {
    const d = num.value.replace(/\D/g, '').slice(0, 19);
    const b = brandOf(d);
    num.value = b === 'American Express' ? d.replace(/^(\d{0,4})(\d{0,6})(\d{0,5}).*/, (m, a, c, e) => [a, c, e].filter(Boolean).join(' ')) : d.replace(/(\d{4})(?=\d)/g, '$1 ');
    mark.innerHTML = b ? String(cardMark(b)) : '';
    num.classList.remove('bad');
  });
  exp.addEventListener('input', () => { let d = exp.value.replace(/\D/g, '').slice(0, 4); if (d.length >= 3) d = d.slice(0, 2) + '/' + d.slice(2); exp.value = d; exp.classList.remove('bad'); });
  cvc.addEventListener('input', () => { cvc.value = cvc.value.replace(/\D/g, '').slice(0, 4); cvc.classList.remove('bad'); });
  const demo = f.querySelector('[data-democard]');
  if (demo) demo.addEventListener('click', () => {
    const holder = f.querySelector('[data-c=holder]');
    if (!holder.value.trim()) holder.value = 'Demo Customer';
    num.value = DEMO_CARD.number; num.dispatchEvent(new Event('input'));
    exp.value = demoExp(); cvc.value = DEMO_CARD.cvc;
    [holder, num, exp, cvc].forEach(el => el.classList.remove('bad'));
  });
  return {
    read() {
      const holder = f.querySelector('[data-c=holder]').value.trim();
      const digits = num.value.replace(/\D/g, '');
      const brand = brandOf(digits);
      const bad = (el, msg) => { el.classList.add('bad'); el.focus(); throw new Error(msg); };
      if (!holder) bad(f.querySelector('[data-c=holder]'), 'Enter the name on the card');
      if (!brand) bad(num, 'We accept Visa, Mastercard, American Express and Discover');
      if (!luhn(digits)) bad(num, 'That card number is not valid — please check it');
      if (digits === DECLINE_CARD) bad(num, 'Card declined — try the demo card 4242 4242 4242 4242');
      const m = /^(\d{2})\/(\d{2})$/.exec(exp.value);
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) bad(exp, 'Enter the expiry as MM/YY');
      const em = Number(m[1]), ey = 2000 + Number(m[2]);
      const now = new Date(); if (ey < now.getFullYear() || (ey === now.getFullYear() && em < now.getMonth() + 1)) bad(exp, 'This card has expired');
      if (!new RegExp(`^\\d{${brand === 'American Express' ? 4 : 3}}$`).test(cvc.value)) bad(cvc, `Enter the ${brand === 'American Express' ? '4' : '3'}-digit security code`);
      const tok = 'tok_' + Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(16).padStart(2, '0')).join('');
      const saveEl = f.querySelector('[data-c=save]');
      return { card: { brand, last4: digits.slice(-4), exp_month: em, exp_year: ey, holder, token: tok }, save: saveEl ? saveEl.checked : false };
    },
  };
}
export { esc };
