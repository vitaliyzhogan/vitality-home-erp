// Receipts for POS sales and orders — one layout used three ways:
//   1. on screen (HTML, inside a dialog),
//   2. printed with the browser's print dialog (desktop, Android, Safari),
//   3. as a PDF drawn on a canvas, for phone home-screen apps where window.print() is ignored
//      (iPhone/iPad web apps). The PDF opens the share sheet, which has Print, Save to Files, Mail…
// Every label goes through t(), so the receipt — including the PDF — is in the user's language.
import { html, raw, money, qty, dt, modal, icon, toast, errToast, esc } from './core.js';
import { t } from './i18n.js';
import { logoMark } from './art.js';

const pctTxt = v => `${Math.round(Number(v) * 100) / 100}%`;
const lineTotal = l => l.qty * l.unit_price * (1 - (l.discount_pct || 0) / 100);

// The receipt as a list of rows; both the HTML and the PDF are drawn from this.
export function receiptModel(o) {
  const rows = [];
  rows.push({ k: 'logo' }, { k: 'brand', text: 'VITALITY HOME' });
  if (o.location_name) rows.push({ k: 'center', text: o.location_name });
  rows.push({ k: 'center', text: dt(o.order_date) }, { k: 'center', text: `${o.number} · ${t(o.channel || '')}` }, { k: 'rule' });
  for (const l of o.lines || []) {
    rows.push({ k: 'text', text: l.name });
    rows.push({ k: 'row', left: `  ${qty(l.qty)} × ${money(l.unit_price)}${l.discount_pct ? `  −${pctTxt(l.discount_pct)}` : ''}`, right: money(lineTotal(l)) });
    if (l.sku || l.barcode) rows.push({ k: 'small', text: `  ${[l.sku, l.barcode].filter(Boolean).join(' · ')}` });
  }
  rows.push({ k: 'rule' }, { k: 'row', left: t('Subtotal'), right: money(o.subtotal) });
  if (o.discount) {
    const why = /Discount [\d.]+ — ([^·]+)/.exec(o.notes || '');
    rows.push({ k: 'row', left: why ? `${t('Discounts')} (${t(why[1].trim())})` : t('Discounts'), right: `−${money(o.discount)}` });
  }
  rows.push({ k: 'row', left: `${t('Sales tax')} ${(o.tax_rate * 100).toFixed(2)}%`, right: money(o.tax) });
  rows.push({ k: 'row', left: t('Total').toUpperCase(), right: money(o.total), bold: true });
  const paid = o.card_last4 ? `${o.card_brand || t('Card')} •••• ${o.card_last4}` : o.payment_method ? t(o.payment_method) : '—';
  rows.push({ k: 'row', left: `${o.payment_status === 'Pay at pickup' || o.payment_status === 'Not charged' ? t('Payment') : t('Paid')} · ${paid}`, right: '' });
  rows.push({ k: 'rule' });
  if (o.customer_name) rows.push({ k: 'center', text: `${t('Customer')}: ${o.customer_name}` });
  rows.push({ k: 'center', text: t('Returns accepted within 30 days with receipt.') }, { k: 'center', text: t('Scan to look up this order:') }, { k: 'barcode', value: o.number });
  return rows;
}

function barcodeSvg(value) {
  if (!window.JsBarcode) return `<span class="mono">${esc(value)}</span>`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  try { JsBarcode(svg, value, { format: 'CODE128', width: 1.2, height: 34, fontSize: 10, margin: 4, background: 'transparent' }); } catch (_) { return `<span class="mono">${esc(value)}</span>`; }
  svg.setAttribute('class', 'bc');
  return svg.outerHTML;
}

export function receiptHTML(o) {
  // data-i18n-skip: every label is already translated with t(); product and customer names stay as they are
  return html`<div class="receipt" data-i18n-skip>${receiptModel(o).map(r =>
    r.k === 'logo' ? html`<div class="rc-head">${raw(logoMark({ bg: '#fff', fg: '#2c1513' }).replace('class="mark"', 'width="46" height="46"'))}</div>`
    : r.k === 'brand' ? html`<div class="rc-head"><div class="w">${r.text}</div></div>`
    : r.k === 'center' ? html`<div class="rc-c">${r.text}</div>`
    : r.k === 'rule' ? html`<div class="rule"></div>`
    : r.k === 'text' ? html`<div class="rc-t">${r.text}</div>`
    : r.k === 'small' ? html`<div class="rc-s">${r.text}</div>`
    : r.k === 'row' ? html`<div class="rc-r ${r.bold ? 'b' : ''}"><span>${r.left}</span><span>${r.right}</span></div>`
    : r.k === 'barcode' ? html`<div class="rc-bc">${raw(barcodeSvg(r.value))}</div>` : '')}</div>`;
}

// ---------- canvas → JPEG → one-page PDF (no library needed) ----------
const W = 300, PAD = 16, SCALE = 3;
const FONT = '"SF Mono", ui-monospace, Menlo, Consolas, "Noto Sans Mono CJK SC", "Hiragino Sans", "Apple SD Gothic Neo", monospace';
function wrap(ctx, text, max) {
  const out = []; let line = '';
  // break on spaces where there are any; otherwise (Chinese, Japanese) character by character
  const tokens = /\s/.test(text) ? text.split(/(\s+)/) : [...text];
  for (const tok of tokens) {
    const tryLine = line + tok;
    if (ctx.measureText(tryLine).width <= max || !line.trim()) line = tryLine;
    else { out.push(line.trimEnd()); line = tok.trimStart(); }
  }
  if (line.trim()) out.push(line.trimEnd());
  return out.length ? out : [''];
}
function drawLogo(ctx, x, y, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, size / 100);
  ctx.translate(7, 6); ctx.scale(0.86, 0.86);
  ctx.strokeStyle = '#2c1513'; ctx.lineCap = 'butt';
  for (const [d, w] of [['M17.5 21 L41.2 80', 8.5], ['M40.2 80.5 L66.4 17.5', 2.4], ['M65.4 17.2 L92 43.5', 2.4], ['M74 25.6 V80', 6], ['M75 56 C77 47.5 88.5 46.5 88.5 56.5 V80', 2.6]]) { ctx.lineWidth = w; ctx.stroke(new Path2D(d)); }
  ctx.restore();
}
export function receiptCanvas(o) {
  const rows = receiptModel(o);
  const meas = document.createElement('canvas').getContext('2d');
  const font = (px, weight = 400) => `${weight} ${px}px ${FONT}`;
  // layout pass
  const ops = []; let y = PAD; const inner = W - PAD * 2;
  for (const r of rows) {
    if (r.k === 'logo') { ops.push({ k: 'logo', y }); y += 46; }
    else if (r.k === 'brand') { y += 6; ops.push({ k: 'c', y: y + 15, text: r.text.split('').join(' '), f: font(15) }); y += 24; }
    else if (r.k === 'center') { meas.font = font(11); for (const s of wrap(meas, r.text, inner)) { ops.push({ k: 'c', y: y + 12, text: s, f: font(11) }); y += 15; } }
    else if (r.k === 'rule') { y += 6; ops.push({ k: 'rule', y }); y += 8; }
    else if (r.k === 'text') { meas.font = font(11.5); for (const s of wrap(meas, r.text, inner)) { ops.push({ k: 'l', y: y + 12, text: s, f: font(11.5) }); y += 15; } }
    else if (r.k === 'small') { meas.font = font(9.5); for (const s of wrap(meas, r.text, inner)) { ops.push({ k: 'l', y: y + 10, text: s, f: font(9.5), color: '#666' }); y += 13; } }
    else if (r.k === 'row') {
      const f = font(11.5, r.bold ? 700 : 400); meas.font = f;
      const rw = meas.measureText(r.right).width;
      const lines = wrap(meas, r.left, inner - rw - 10);
      lines.forEach((s, i) => { ops.push({ k: 'l', y: y + 13, text: s, f }); if (i === 0 && r.right) ops.push({ k: 'r', y: y + 13, text: r.right, f }); y += 16; });
      y += 1;
    } else if (r.k === 'barcode') { y += 4; ops.push({ k: 'bc', y, value: r.value }); y += 52; }
  }
  y += PAD;
  const c = document.createElement('canvas'); c.width = W * SCALE; c.height = Math.ceil(y * SCALE);
  const ctx = c.getContext('2d'); ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, y); ctx.textBaseline = 'alphabetic';
  for (const op of ops) {
    ctx.fillStyle = op.color || '#111';
    if (op.k === 'logo') drawLogo(ctx, W / 2 - 23, op.y, 46);
    else if (op.k === 'c') { ctx.font = op.f; ctx.textAlign = 'center'; ctx.fillText(op.text, W / 2, op.y); }
    else if (op.k === 'l') { ctx.font = op.f; ctx.textAlign = 'left'; ctx.fillText(op.text, PAD, op.y); }
    else if (op.k === 'r') { ctx.font = op.f; ctx.textAlign = 'right'; ctx.fillText(op.text, W - PAD, op.y); }
    else if (op.k === 'rule') { ctx.save(); ctx.strokeStyle = '#999'; ctx.setLineDash([3, 3]); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(PAD, op.y); ctx.lineTo(W - PAD, op.y); ctx.stroke(); ctx.restore(); }
    else if (op.k === 'bc' && window.JsBarcode) {
      const bc = document.createElement('canvas');
      try { JsBarcode(bc, op.value, { format: 'CODE128', width: 2, height: 60, fontSize: 18, margin: 6, background: '#ffffff' }); const h = 50, w = Math.min(W - PAD * 2, bc.width * h / bc.height); ctx.drawImage(bc, (W - w) / 2, op.y, w, h); } catch (_) {}
    }
  }
  return c;
}
function pdfFromJpeg(jpeg, pxW, pxH) {
  const ptW = 226.77; // 80 mm receipt paper
  const ptH = Math.round(ptW * pxH / pxW * 100) / 100;
  const enc = new TextEncoder();
  const parts = []; const offsets = []; let len = 0;
  const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length; };
  const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n${body}\nendobj\n`); };
  push('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offsets[4] = len; push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); push('\nendstream\nendobj\n');
  const content = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q`;
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(offsets[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let p = 0; for (const u of parts) { out.set(u, p); p += u.length; }
  return out;
}
export async function receiptPDF(o) {
  const c = receiptCanvas(o);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  return new File([pdfFromJpeg(jpeg, c.width, c.height)], `${t('Receipt')}-${o.number}.pdf`, { type: 'application/pdf' });
}

// iPhone / iPad home-screen apps ignore window.print(); those get the PDF + share sheet instead
export const printUnsupported = () => {
  const standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return standalone && ios;
};
export async function shareReceipt(o) {
  const file = await receiptPDF(o);
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `${t('Receipt')} ${o.number}` }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}

export function printReceipt(o) {
  const m = modal({
    title: `${t('Receipt')} ${o.number}`, size: 'wide', body: receiptHTML(o),
    foot: html`<button class="btn ghost" data-close>Close</button><button class="btn ghost" data-rpdf>${icon('download')} PDF</button><button class="btn" data-rprint>${icon('print')} Print</button>`,
  });
  const pdf = async () => { try { const r = await shareReceipt(o); if (r === 'downloaded') toast(t('Receipt saved as PDF'), 'ok'); } catch (e) { errToast(e); } };
  m.el.querySelector('[data-rpdf]').addEventListener('click', pdf);
  m.el.querySelector('[data-rprint]').addEventListener('click', () => {
    if (printUnsupported()) return pdf();
    document.body.classList.add('printing-modal'); window.print(); setTimeout(() => document.body.classList.remove('printing-modal'), 500);
  });
  return m;
}
