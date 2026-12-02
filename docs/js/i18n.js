// Language toggle: English, Mandarin Chinese, Japanese, Korean, Spanish, Russian and German.
// The interface is written in English; when another language is chosen, every piece of interface text on screen
// (pages, menus, buttons, tables, dialogs, toasts, placeholders, tooltips) is swapped for its translation from
// i18n-dict.js as it appears. Product names, SKUs, people and company names stay as they are.
import { raw } from './core.js';

export const LANGS = [
  ['en', 'English', 'en-US'], ['zh', '中文 (普通话)', 'zh-CN'], ['ja', '日本語', 'ja-JP'], ['ko', '한국어', 'ko-KR'],
  ['es', 'Español', 'es-ES'], ['ru', 'Русский', 'ru-RU'], ['de', 'Deutsch', 'de-DE'],
];
const KEY = 'vh_lang';
let lang = 'en';
try { const v = localStorage.getItem(KEY); if (LANGS.some(l => l[0] === v)) lang = v; } catch (_) {}
export const getLang = () => lang;
export const localeTag = () => (LANGS.find(l => l[0] === lang) || LANGS[0])[2];
document.documentElement.lang = localeTag();

let dict = null, patterns = [], ready = null;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'NOSCRIPT']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
const LETTER = /\p{L}/u;

function load() {
  if (lang === 'en') return Promise.resolve();
  if (!ready) ready = import('./i18n-dict.js').then(m => {
    const col = m.COLS.indexOf(lang);
    dict = new Map();
    for (const line of m.STRINGS.split('\n')) {
      if (!line) continue;
      const parts = line.split('\t');
      if (parts[col]) dict.set(parts[0], parts[col]);
    }
    patterns = m.PATTERNS.filter(p => p[1][lang]).map(([re, tr]) => [new RegExp(`^(?:${re})$`, 'u'), tr[lang]]);
  }).catch(e => { console.warn('Translations unavailable', e); dict = new Map(); });
  return ready;
}

// translate one string (keeps surrounding whitespace)
export function t(s) {
  if (lang === 'en' || !dict || s == null) return s;
  const str = String(s);
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(str);
  const core = m[2];
  if (!core || !LETTER.test(core)) return str;
  const out = tcore(core, 0);
  return out === undefined ? str : m[1] + out + m[3];
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// a captured piece of a pattern: translate it if it's a known phrase (any capitalisation), else keep it
// English dates written into stored text (e.g. notifications: "Fri, Dec 4") are re-dated in the chosen language
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EN_DATE = /^(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})(?:,\s+(\d{4}))?$/;
function enDate(g) {
  const m = EN_DATE.exec(g); if (!m) return null;
  const mon = MON.indexOf(m[2]), day = Number(m[3]), now = new Date();
  let y = m[4] ? Number(m[4]) : now.getFullYear();
  if (!m[4]) { const d = new Date(Date.UTC(y, mon, day)); const diff = (d - now) / 864e5; if (diff > 183) y--; else if (diff < -183) y++; }
  const opts = { month: 'short', day: 'numeric', timeZone: 'UTC' };
  if (m[1]) opts.weekday = 'short';
  if (m[4]) opts.year = 'numeric';
  return new Date(Date.UTC(y, mon, day, 12)).toLocaleDateString(localeTag(), opts);
}
function piece(g) {
  if (g === undefined) return '';
  const ed = enDate(g); if (ed) return ed;
  if (dict.has(g)) return dict.get(g);
  if (dict.has(cap(g))) { const v = dict.get(cap(g)); return /^[a-z]/.test(g) && lang !== 'de' ? v.charAt(0).toLowerCase() + v.slice(1) : v; }
  const r = tcore(g, 1); return r === undefined ? g : r;
}
function tcore(core, depth) {
  let out = dict.get(core);
  if (out !== undefined) return out;
  for (const [re, tr] of patterns) {
    const mm = re.exec(core);
    if (mm) return typeof tr === 'function' ? tr(...mm.slice(1).map(piece)) : tr.replace(/\$(\d)/g, (_, i) => piece(mm[Number(i)]));
  }
  if (depth > 2) return undefined;
  // composite text such as "Sofas · Merchandise" or "Christmas Eve — closed": translate each part
  for (const sep of [' · ', ' — ', ': ', ' / ']) {
    if (!core.includes(sep)) continue;
    let hit = false;
    const parts = core.split(sep).map(x => { const r = x.trim() ? tcore(x.trim(), depth + 1) : undefined; if (r !== undefined) { hit = true; return r; } return x; });
    if (hit) return parts.join(sep);
  }
  return undefined;
}

const seen = new WeakMap(); // text node → the value we wrote (so our own writes aren't re-translated)
function txText(node) {
  const v = node.nodeValue;
  if (seen.get(node) === v) return;
  const p = node.parentNode;
  if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest('[data-i18n-skip]'))) return;
  const out = t(v);
  seen.set(node, out);
  if (out !== v) node.nodeValue = out;
}
function txAttrs(el) {
  if (el.closest('[data-i18n-skip]')) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const mark = `data-i18n-${a}`;
    if (el.getAttribute(mark) === v) continue;
    const out = t(v);
    el.setAttribute(mark, out);
    if (out !== v) el.setAttribute(a, out);
  }
}
function txTree(root) {
  if (!root) return;
  if (root.nodeType === 3) { txText(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) txAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = w.nextNode())) { if (n.nodeType === 3) txText(n); else if (n.hasAttributes && n.hasAttributes()) txAttrs(n); }
}
let observer = null;
export function translateNow() {
  if (lang === 'en') return;
  load().then(() => {
    txTree(document.body);
    if (document.title) { const tt = document.title.split(' · '); document.title = tt.map(x => t(x)).join(' · '); }
    if (!observer) {
      observer = new MutationObserver(muts => {
        for (const m of muts) {
          if (m.type === 'characterData') txText(m.target);
          else if (m.type === 'attributes') txAttrs(m.target);
          else m.addedNodes.forEach(txTree);
        }
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }
  });
}

export function langPickerHTML() {
  const cur = LANGS.find(l => l[0] === lang) || LANGS[0];
  return raw(`<label class="lang" title="${t("Language")}" data-i18n-skip><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><span class="lang-cur">${cur[0].toUpperCase()}</span><select data-lang aria-label="Language">${LANGS.map(l => `<option value="${l[0]}" ${l[0] === lang ? 'selected' : ''}>${l[1]}</option>`).join('')}</select></label>`);
}
export function wireLangPicker(root) {
  root.querySelectorAll('[data-lang]').forEach(sel => sel.addEventListener('change', () => {
    try { localStorage.setItem(KEY, sel.value); } catch (_) {}
    location.reload(); // re-render everything cleanly in the new language
  }));
}
// start loading the dictionary right away so the first screen is translated quickly
if (lang !== 'en') load();
