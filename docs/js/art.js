// Logo + hand-drawn SVG product vignettes (self-contained, no external images needed).

export function logoMark({ bg = '#f4eee5', fg = '#2c1513', ring = false } = {}) {
  return `<svg class="mark" viewBox="0 0 100 100" aria-label="Vitality Home">
    <circle cx="50" cy="50" r="48" fill="${bg}"/>${ring ? `<circle cx="50" cy="50" r="44" fill="none" stroke="${fg}" stroke-width=".6" opacity=".4"/>` : ''}
    <g fill="none" stroke="${fg}" stroke-linecap="butt" transform="translate(7 6) scale(.86)">
      <path d="M17.5 21 L41.2 80" stroke-width="8.5"/><path d="M40.2 80.5 L66.4 17.5" stroke-width="2.4"/>
      <path d="M65.4 17.2 L92 43.5" stroke-width="2.4"/><path d="M74 25.6 V80" stroke-width="6"/>
      <path d="M75 56 C77 47.5 88.5 46.5 88.5 56.5 V80" stroke-width="2.6"/>
      <path d="M9.5 21 H27.5 M68.6 80 H79.4 M84 80 H93" stroke-width="1.7"/>
    </g></svg>`;
}
export function brandHTML(sub = 'Interiors · Furnishings') {
  return `${logoMark()}<span class="rule"></span><span class="word">Vitality Home<small>${sub}</small></span>`;
}

const C = { ink: '#3b2a24', linen: '#e8ddcc', oat: '#d6c3a5', oak: '#bf9566', oakD: '#9b7148', walnut: '#6b4732', brass: '#b48a4a', marble: '#eeebe6', terra: '#b8694c', sage: '#8e9878', cream: '#f4ede2', boucle: '#efe7da', leather: '#9a5e36', glass: '#dfe6e3', wine: '#7a2e26', charcoal: '#4a4440' };
const S = `stroke="${C.ink}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"`;

function scene(inner, { wall = '#ece4d8', floor = '#ddd0bd', shadow = 70, sx = 100 } = {}) {
  return `<svg viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${wall}"/><stop offset="1" stop-color="${shade(wall, -6)}"/></linearGradient>
    <radialGradient id="sh"><stop offset="0" stop-color="#2b1a12" stop-opacity=".22"/><stop offset="1" stop-color="#2b1a12" stop-opacity="0"/></radialGradient></defs>
    <rect width="200" height="128" fill="url(#w)"/><rect y="124" width="200" height="4" fill="${shade(wall, -12)}"/>
    <rect y="128" width="200" height="32" fill="${floor}"/><line x1="0" y1="128" x2="200" y2="128" stroke="${shade(floor, -14)}" stroke-width=".6"/>
    ${shadow ? `<ellipse cx="${sx}" cy="129" rx="${shadow}" ry="5" fill="url(#sh)"/>` : ''}
    ${inner}</svg>`;
}
function shade(hex, pct) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(v + (pct / 100) * 255)));
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
const legs = (xs, y1, y2, col = C.oakD, w = 3) => xs.map(x => `<rect x="${x}" y="${y1}" width="${w}" height="${y2 - y1}" fill="${col}" ${S}/>`).join('');
const sofaBody = (x, w, col, arm = 12) => `
  <rect x="${x}" y="70" width="${w}" height="30" rx="5" fill="${shade(col, -6)}" ${S}/>
  <rect x="${x + arm}" y="86" width="${w - 2 * arm}" height="22" rx="3" fill="${col}" ${S}/>
  <rect x="${x - 2}" y="80" width="${arm + 2}" height="34" rx="5" fill="${col}" ${S}/>
  <rect x="${x + w - arm}" y="80" width="${arm + 2}" height="34" rx="5" fill="${col}" ${S}/>
  <rect x="${x + arm}" y="106" width="${w - 2 * arm}" height="8" rx="2" fill="${shade(col, -4)}" ${S}/>
  ${legs([x + 2, x + w - 3], 114, 126)}`;

const ART = {
  sofa: () => scene(`${sofaBody(34, 132, C.oat)}<line x1="100" y1="88" x2="100" y2="106" stroke="${C.ink}" stroke-width=".8"/>
    <rect x="52" y="78" width="20" height="16" rx="4" fill="${C.cream}" ${S} transform="rotate(-8 62 86)"/><rect x="128" y="78" width="20" height="16" rx="4" fill="${C.sage}" ${S} transform="rotate(8 138 86)"/>`, { shadow: 72 }),
  sectional: () => scene(`<rect x="20" y="72" width="120" height="28" rx="5" fill="${shade(C.boucle, -6)}" ${S}/><rect x="120" y="72" width="62" height="48" rx="5" fill="${shade(C.boucle, -6)}" ${S}/>
    <rect x="30" y="88" width="100" height="20" rx="3" fill="${C.boucle}" ${S}/><rect x="128" y="88" width="46" height="26" rx="3" fill="${C.boucle}" ${S}/>
    <rect x="16" y="80" width="14" height="34" rx="5" fill="${C.boucle}" ${S}/><rect x="30" y="106" width="144" height="10" rx="2" fill="${shade(C.boucle, -4)}" ${S}/>
    <rect x="18" y="116" width="164" height="8" fill="${C.walnut}" ${S}/><line x1="80" y1="88" x2="80" y2="106" stroke="${C.ink}" stroke-width=".8"/>`, { shadow: 86 }),
  chair: () => scene(`<path d="M70 112 C64 80 70 58 100 56 C130 58 136 80 130 112 Z" fill="${C.boucle}" ${S}/>
    <path d="M78 96 C80 84 120 84 122 96 L122 110 L78 110 Z" fill="${shade(C.boucle, 4)}" ${S}/><rect x="74" y="108" width="52" height="8" rx="3" fill="${shade(C.boucle, -5)}" ${S}/>
    ${legs([80, 117], 116, 127, C.oak)}`, { shadow: 34 }),
  lounge: () => scene(`<path d="M62 70 L74 118 M138 70 L126 118 M70 104 L130 104" stroke="${C.charcoal}" stroke-width="3" fill="none"/>
    <path d="M66 64 C74 90 76 100 80 104 L124 104 C128 100 130 90 136 64 C120 70 82 70 66 64 Z" fill="${C.leather}" ${S}/>
    <path d="M78 104 L122 104 L120 112 L80 112 Z" fill="${shade(C.leather, -6)}" ${S}/><path d="M70 120 L66 127 M130 120 L134 127" stroke="${C.charcoal}" stroke-width="3"/>`, { shadow: 40 }),
  'dining-chair': () => scene(`<rect x="82" y="44" width="36" height="50" rx="4" fill="none" stroke="${C.oakD}" stroke-width="3"/>
    ${[90, 97, 104, 111].map(x => `<line x1="${x}" y1="48" x2="${x}" y2="92" stroke="${C.oak}" stroke-width="2"/>`).join('')}
    <path d="M78 92 L122 92 L126 102 L74 102 Z" fill="${C.oat}" ${S}/>${legs([77, 120], 102, 127, C.oakD)}`, { shadow: 30 }),
  'coffee-table': () => scene(`<rect x="44" y="92" width="112" height="12" rx="2" fill="${C.marble}" ${S}/><rect x="56" y="104" width="30" height="22" fill="${shade(C.marble, -5)}" ${S}/>
    <rect x="114" y="104" width="30" height="22" fill="${shade(C.marble, -5)}" ${S}/><path d="M60 110 h22 M118 116 h22" stroke="#cfc8bd" stroke-width=".8"/>
    <rect x="70" y="84" width="22" height="8" fill="${C.wine}" ${S}/><path d="M116 92 c0 -10 4 -14 6 -18 c2 4 6 8 6 18 Z" fill="${C.cream}" ${S}/>`, { shadow: 64 }),
  'dining-table': () => scene(`<ellipse cx="100" cy="80" rx="64" ry="9" fill="${C.oak}" ${S}/><path d="M36 80 L36 84 C36 89 164 89 164 84 L164 80" fill="${C.oakD}" ${S}/>
    <path d="M92 88 L88 120 L112 120 L108 88 Z" fill="${C.oakD}" ${S}/><ellipse cx="100" cy="122" rx="24" ry="4" fill="${shade(C.oakD, -6)}" ${S}/>`, { shadow: 60 }),
  'side-table': () => scene(`<ellipse cx="100" cy="86" rx="22" ry="4" fill="${C.oak}" ${S}/><path d="M78 86 L80 124 L120 124 L122 86" fill="${C.oat}" ${S}/>
    ${[84, 90, 96, 102, 108, 114].map(x => `<line x1="${x}" y1="89" x2="${x + (x < 100 ? 0.4 : -0.4)}" y2="122" stroke="${C.oakD}" stroke-width=".7"/>`).join('')}
    <path d="M94 82 c0 -8 3 -10 6 -14 c3 4 6 6 6 14 Z" fill="${C.terra}" ${S}/>`, { shadow: 28 }),
  nightstand: () => scene(`<rect x="72" y="76" width="56" height="46" rx="2" fill="${C.charcoal}" ${S}/><line x1="72" y1="99" x2="128" y2="99" stroke="#2b2724" stroke-width="1"/>
    <rect x="94" y="86" width="12" height="2.5" rx="1" fill="${C.brass}"/><rect x="94" y="109" width="12" height="2.5" rx="1" fill="${C.brass}"/>${legs([75, 122], 122, 128, C.charcoal)}
    <rect x="80" y="66" width="18" height="10" fill="${C.oat}" ${S}/><path d="M110 76 L112 60 L122 60 L124 76 Z" fill="${C.cream}" ${S}/>`, { shadow: 34 }),
  dresser: () => scene(`<rect x="34" y="70" width="132" height="52" rx="2" fill="${C.charcoal}" ${S}/>
    ${[0, 1, 2].map(r => [0, 1].map(c => `<rect x="${38 + c * 64}" y="${74 + r * 16}" width="60" height="14" fill="#55504b" ${S}/><rect x="${64 + c * 64}" y="${80 + r * 16}" width="10" height="2" rx="1" fill="${C.brass}"/>`).join('')).join('')}
    ${legs([38, 159], 122, 128, C.charcoal)}<circle cx="70" cy="56" r="10" fill="${C.cream}" ${S}/><rect x="62" y="64" width="16" height="6" fill="${C.oat}" ${S}/>`, { shadow: 70 }),
  bed: () => scene(`<path d="M40 60 C40 50 160 50 160 60 L160 104 L40 104 Z" fill="${C.oak}" ${S}/><rect x="30" y="98" width="140" height="16" rx="2" fill="${C.oakD}" ${S}/>
    <rect x="34" y="88" width="132" height="14" rx="5" fill="#fbf8f2" ${S}/><rect x="52" y="74" width="40" height="16" rx="5" fill="${C.cream}" ${S}/><rect x="108" y="74" width="40" height="16" rx="5" fill="${C.cream}" ${S}/>
    <path d="M34 96 L166 96 L168 104 L32 104 Z" fill="${C.sage}" ${S}/>${legs([36, 161], 114, 127, C.oakD, 4)}`, { shadow: 76 }),
  'bed-uph': () => scene(`<rect x="44" y="40" width="112" height="66" rx="8" fill="${C.linen}" ${S}/>${[60, 76, 92, 108, 124, 140].map(x => `<line x1="${x}" y1="44" x2="${x}" y2="100" stroke="#cbbda6" stroke-width="1"/>`).join('')}
    <rect x="30" y="98" width="140" height="16" rx="3" fill="${shade(C.linen, -5)}" ${S}/><rect x="34" y="88" width="132" height="14" rx="5" fill="#fbf8f2" ${S}/>
    <rect x="54" y="74" width="40" height="16" rx="5" fill="${C.cream}" ${S}/><rect x="106" y="74" width="40" height="16" rx="5" fill="${C.cream}" ${S}/>${legs([36, 161], 114, 127, C.oak, 4)}`, { shadow: 76 }),
  cabinet: () => scene(`<rect x="64" y="18" width="72" height="104" rx="2" fill="${C.walnut}" ${S}/><rect x="60" y="14" width="80" height="6" fill="${shade(C.walnut, -4)}" ${S}/>
    ${[0, 1].map(c => [0, 1, 2].map(r => `<rect x="${70 + c * 32}" y="${24 + r * 31}" width="28" height="27" rx="${r === 0 ? 8 : 2}" fill="${C.glass}" stroke="${shade(C.walnut, -8)}" stroke-width="1.5"/>`).join('')).join('')}
    <rect x="76" y="44" width="8" height="6" fill="${C.cream}"/><path d="M110 76 c0 -6 3 -8 4 -10 c1 2 4 4 4 10z" fill="${C.cream}"/><rect x="74" y="107" width="16" height="6" fill="${C.oat}"/><circle cx="100" cy="74" r="1.5" fill="${C.brass}"/>`, { shadow: 42 }),
  bookshelf: () => scene(`<rect x="64" y="20" width="72" height="104" fill="${C.oak}" ${S}/>${[20, 46, 72, 98, 120].map(y => `<rect x="64" y="${y}" width="72" height="4" fill="${C.oakD}"/>`).join('')}
    ${books(70, 44, 6)}${books(98, 70, 5)}<path d="M76 98 c0 -8 3 -10 5 -14 c2 4 5 6 5 14 Z" fill="${C.cream}" ${S}/>${books(104, 96, 4)}<rect x="70" y="58" width="22" height="12" rx="2" fill="${C.oat}" ${S}/>`, { shadow: 42 }),
  bench: () => scene(`<rect x="50" y="88" width="100" height="18" rx="4" fill="${C.oat}" ${S}/>${Array.from({ length: 24 }, (_, i) => `<circle cx="${53 + i * 4.1}" cy="103" r="1" fill="${C.brass}"/>`).join('')}
    ${legs([56, 141], 106, 127, C.oak, 4)}<line x1="58" y1="120" x2="144" y2="120" stroke="${C.oakD}" stroke-width="2"/>`, { shadow: 56 }),
  'table-lamp': () => scene(`<rect x="62" y="104" width="76" height="20" fill="${C.oakD}" ${S}/><ellipse cx="100" cy="100" rx="14" ry="3" fill="${C.marble}" ${S}/>
    <path d="M88 100 C84 88 92 78 100 78 C108 78 116 88 112 100 Z" fill="${C.marble}" ${S}/><path d="M90 86 c6 -2 12 2 18 0" stroke="#cfc8bd" fill="none"/>
    <rect x="98" y="62" width="4" height="16" fill="${C.brass}" ${S}/><path d="M80 62 L86 34 L114 34 L120 62 Z" fill="${C.linen}" ${S}/>`, { shadow: 0 }),
  'floor-lamp': () => scene(`<ellipse cx="80" cy="125" rx="16" ry="3" fill="${C.brass}" ${S}/><path d="M80 124 L80 50 C80 26 112 20 128 40" fill="none" stroke="${C.brass}" stroke-width="2.5"/>
    <path d="M116 40 L140 40 L146 58 L110 58 Z" fill="${C.linen}" ${S}/>${[116, 122, 128, 134, 140].map(x => `<line x1="${x}" y1="41" x2="${x - 4 + (x - 116) / 4}" y2="57" stroke="#cbbda6" stroke-width=".8"/>`).join('')}`, { shadow: 20, sx: 80 }),
  sconce: () => scene(`<rect x="94" y="46" width="12" height="28" rx="2" fill="${C.brass}" ${S}/><path d="M100 60 L100 70 C100 76 112 76 112 70" fill="none" stroke="${C.brass}" stroke-width="2.5"/>
    <circle cx="112" cy="82" r="11" fill="#fbf8f0" ${S}/><circle cx="112" cy="82" r="18" fill="#fff3d6" opacity=".35"/>`, { shadow: 0 }),
  rug: () => scene(`<path d="M30 118 L60 96 L170 96 L140 118 Z" fill="${C.terra}" ${S}/><path d="M42 115 L64 99 L162 99 L140 115 Z" fill="none" stroke="${C.cream}" stroke-width="1.4"/>
    <path d="M70 107 L100 102 L128 107 L100 112 Z" fill="${C.cream}" opacity=".8"/><path d="M56 107 L76 99 M118 115 L140 99" stroke="${shade(C.terra, -10)}" stroke-width="1"/>
    ${Array.from({ length: 10 }, (_, i) => `<line x1="${30 + i * 11}" y1="118" x2="${28 + i * 11}" y2="122" stroke="${C.cream}" stroke-width=".8"/>`).join('')}`, { shadow: 0, floor: '#d7c9b4' }),
  art: () => scene(`<rect x="46" y="22" width="108" height="80" fill="${C.brass}" ${S}/><rect x="53" y="29" width="94" height="66" fill="#c9cfae"/>
    <path d="M53 70 C70 58 82 66 98 56 C112 48 128 60 147 52 L147 95 L53 95 Z" fill="#8e9a6e"/><path d="M53 82 C80 74 110 86 147 78 L147 95 L53 95 Z" fill="#6f7c52"/>
    <path d="M86 70 L92 56 L98 70 Z" fill="#8a5a3c"/><rect x="88" y="64" width="8" height="8" fill="#c99d78"/><circle cx="128" cy="44" r="5" fill="#f2e6c4"/>`, { shadow: 0, wall: '#e4dccf' }),
  print: () => scene(`<rect x="70" y="24" width="60" height="76" fill="${C.oak}" ${S}/><rect x="75" y="29" width="50" height="66" fill="#fbf8f2"/>
    <path d="M100 86 C100 70 100 56 100 42" stroke="#6f7c52" stroke-width="1.3" fill="none"/>${[50, 58, 66, 74].map((y, i) => `<path d="M100 ${y} C${i % 2 ? 110 : 90} ${y - 6} ${i % 2 ? 116 : 84} ${y - 2} ${i % 2 ? 118 : 82} ${y + 2} C${i % 2 ? 112 : 88} ${y + 2} 104 ${y + 2} 100 ${y}" fill="#8e9a6e"/>`).join('')}`, { shadow: 0, wall: '#e6dfd3' }),
  mirror: () => scene(`<path d="M76 126 L76 50 C76 22 124 22 124 50 L124 126 Z" fill="${C.glass}" stroke="${C.brass}" stroke-width="3"/>
    <path d="M86 50 C88 38 96 32 104 31" stroke="#fff" stroke-width="2" opacity=".7" fill="none"/><path d="M80 110 L120 90" stroke="#fff" opacity=".35" stroke-width="5"/>`, { shadow: 30 }),
  basket: () => scene(`<path d="M68 82 L74 124 L126 124 L132 82 Z" fill="#cdb48a" ${S}/>${[88, 96, 104, 112, 120].map(y => `<path d="M${68 + (y - 82) / 7} ${y} L${132 - (y - 82) / 7} ${y}" stroke="#a98e62" stroke-width="1"/>`).join('')}
    <ellipse cx="100" cy="82" rx="32" ry="5" fill="#b89c6e" ${S}/><path d="M74 86 c-6 0 -6 8 0 8 M126 86 c6 0 6 8 0 8" stroke="${C.leather}" stroke-width="2.5" fill="none"/>`, { shadow: 36 }),
  'basket-small': () => scene(`<path d="M80 98 L84 124 L116 124 L120 98 Z" fill="#c8a678" ${S}/>${[104, 110, 116].map(y => `<line x1="81" y1="${y}" x2="119" y2="${y}" stroke="#a1814f" stroke-width="1"/>`).join('')}
    ${[86, 93, 100, 107, 114].map(x => `<line x1="${x}" y1="98" x2="${x}" y2="124" stroke="#a1814f" stroke-width=".7"/>`).join('')}<ellipse cx="100" cy="98" rx="20" ry="3.5" fill="#b58f5d" ${S}/>`, { shadow: 24 }),
  book: () => scene(`<rect x="62" y="104" width="76" height="12" fill="${C.cream}" ${S}/><rect x="60" y="114" width="80" height="10" fill="${C.wine}" ${S}/>
    <rect x="66" y="92" width="68" height="12" fill="${C.charcoal}" ${S}/><text x="100" y="101" font-size="5" text-anchor="middle" fill="${C.cream}" font-family="serif" letter-spacing="1">QUIET ROOMS</text>
    <path d="M100 92 c0 -10 4 -12 6 -16 c2 4 6 6 6 16 Z" fill="${C.terra}" ${S} transform="translate(8 0)"/>`, { shadow: 44 }),
  books: () => scene(`<rect x="56" y="122" width="88" height="4" fill="${C.oakD}"/>${books(64, 122, 9, true)}`, { shadow: 46 }),
  vase: () => scene(`<path d="M88 124 C76 110 80 86 92 80 L92 70 L108 70 L108 80 C120 86 124 110 112 124 Z" fill="${C.oat}" ${S}/>
    <path d="M100 70 C98 52 92 40 84 30 M100 70 C104 50 112 42 120 34 M100 70 C100 54 102 44 102 26" stroke="#7f8a62" stroke-width="1.2" fill="none"/>
    ${[[84, 30], [120, 34], [102, 26], [92, 44], [110, 46]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.5" fill="#9aa47c" transform="rotate(-30 ${x} ${y})"/>`).join('')}`, { shadow: 22 }),
  throw: () => scene(`<path d="M54 76 C80 70 120 70 146 76 L150 118 C120 124 80 124 50 118 Z" fill="${C.oat}" ${S}/>
    <path d="M58 90 C86 85 116 85 144 90 M56 104 C86 99 116 99 148 104" stroke="#bfa985" stroke-width="1.2" fill="none"/>
    ${Array.from({ length: 16 }, (_, i) => `<line x1="${52 + i * 6.2}" y1="${119 + Math.sin(i) * .6}" x2="${51 + i * 6.2}" y2="125" stroke="#bfa985" stroke-width=".8"/>`).join('')}`, { shadow: 54 }),
  pillow: () => scene(`<path d="M62 70 C80 64 120 64 138 70 C144 90 144 106 138 124 C120 128 80 128 62 124 C56 106 56 90 62 70 Z" fill="#cdbb99" ${S}/>
    <path d="M70 80 C90 86 110 86 130 80 M68 112 C90 106 110 106 132 112" stroke="#b39f7b" stroke-width="1" fill="none"/>`, { shadow: 42 }),
  frame: () => scene(`<rect x="52" y="86" width="96" height="10" fill="#e9dbc2" ${S}/>${legs([56, 141], 96, 126, '#e9dbc2', 4)}<line x1="58" y1="114" x2="144" y2="114" stroke="${C.ink}" stroke-width="1"/>
    <text x="100" y="78" text-anchor="middle" font-size="7" fill="${C.muted || '#7a6a62'}" font-family="sans-serif" letter-spacing="1.5">RAW MAPLE FRAME</text>`, { shadow: 52 }),
  fabric: () => scene(`<rect x="58" y="86" width="84" height="30" rx="15" fill="${C.oat}" ${S}/><ellipse cx="142" cy="101" rx="7" ry="15" fill="#c4ae8c" ${S}/><ellipse cx="142" cy="101" rx="2" ry="5" fill="${C.oakD}"/>
    <path d="M60 112 L40 126 L120 126 L130 116" fill="${shade(C.oat, 4)}" ${S}/>`, { shadow: 50 }),
  'fabric-lining': () => scene(`<rect x="58" y="86" width="84" height="30" rx="15" fill="#f2efe8" ${S}/><ellipse cx="142" cy="101" rx="7" ry="15" fill="#e2ddd2" ${S}/><ellipse cx="142" cy="101" rx="2" ry="5" fill="${C.oakD}"/>
    <path d="M60 112 L40 126 L120 126 L130 116" fill="#f6f3ed" ${S}/>`, { shadow: 50 }),
  foam: () => scene(`<path d="M50 98 L70 86 L156 86 L136 98 Z" fill="#f2e9b8" ${S}/><path d="M50 98 L136 98 L136 116 L50 116 Z" fill="#e8dda2" ${S}/><path d="M136 98 L156 86 L156 104 L136 116 Z" fill="#d9cd8f" ${S}/>
    ${Array.from({ length: 14 }, (_, i) => `<circle cx="${56 + i * 6}" cy="${104 + (i % 3) * 3}" r=".8" fill="#c7bb7d"/>`).join('')}`, { shadow: 50 }),
  hardware: () => scene(`<rect x="66" y="92" width="68" height="32" rx="2" fill="${C.oat}" ${S}/><rect x="66" y="92" width="68" height="8" fill="${C.wine}" ${S}/>
    ${Array.from({ length: 9 }, (_, i) => `<circle cx="${72 + i * 7}" cy="112" r="2.3" fill="${C.brass}" ${S}/>`).join('')}`, { shadow: 36 }),
  rod: () => scene(`<line x1="30" y1="50" x2="170" y2="50" stroke="${C.brass}" stroke-width="3"/><circle cx="28" cy="50" r="5" fill="${C.brass}" ${S}/><circle cx="172" cy="50" r="5" fill="${C.brass}" ${S}/>
    ${[44, 58, 72, 86].map(x => `<circle cx="${x}" cy="54" r="3.5" fill="none" stroke="${C.brass}" stroke-width="1.5"/>`).join('')}<path d="M40 56 L40 124 L92 124 L92 56" fill="${C.linen}" ${S}/>${[52, 64, 76].map(x => `<line x1="${x}" y1="58" x2="${x}" y2="122" stroke="#cbbda6"/>`).join('')}`, { shadow: 0 }),
  box: () => scene(`<rect x="62" y="92" width="76" height="32" fill="${C.wine}" ${S}/><rect x="58" y="84" width="84" height="10" fill="${shade(C.wine, 4)}" ${S}/>
    <g transform="translate(91 96) scale(.18)" stroke="${C.brass}" fill="none"><path d="M17.5 21 L41.2 80" stroke-width="8.5"/><path d="M40.2 80.5 L66.4 17.5" stroke-width="2.4"/><path d="M65.4 17.2 L92 43.5" stroke-width="2.4"/><path d="M74 25.6 V80" stroke-width="6"/></g>
    <path d="M70 84 C76 72 90 74 96 84 M104 84 C110 74 124 72 130 84" fill="#f3ead9" ${S}/>`, { shadow: 44 }),
  drapery: () => scene(`<line x1="34" y1="22" x2="166" y2="22" stroke="${C.brass}" stroke-width="3"/><circle cx="32" cy="22" r="4.5" fill="${C.brass}"/><circle cx="168" cy="22" r="4.5" fill="${C.brass}"/>
    <rect x="80" y="28" width="40" height="70" fill="#dfe6e7" stroke="${C.oakD}" stroke-width="2"/><line x1="100" y1="28" x2="100" y2="98" stroke="${C.oakD}" stroke-width="1.5"/><line x1="80" y1="63" x2="120" y2="63" stroke="${C.oakD}" stroke-width="1.5"/>
    <path d="M38 26 L74 26 L78 126 L34 126 Z" fill="${C.oat}" ${S}/><path d="M126 26 L162 26 L166 126 L122 126 Z" fill="${C.oat}" ${S}/>
    ${[46, 54, 62, 70, 134, 142, 150, 158].map(x => `<line x1="${x}" y1="28" x2="${x + (x < 100 ? -2 : 2)}" y2="124" stroke="#bfa985" stroke-width="1"/>`).join('')}`, { shadow: 0 }),
  gallery: () => scene(`${[[44, 30, 34, 44], [86, 24, 34, 44], [128, 34, 34, 44]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.oak}" ${S}/><rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" fill="#fbf8f2"/>
    <path d="M${x + w / 2} ${y + h - 8} C${x + w / 2} ${y + 22} ${x + w / 2} ${y + 14} ${x + w / 2} ${y + 10}" stroke="#6f7c52" stroke-width="1"/><ellipse cx="${x + w / 2 - 4}" cy="${y + 20}" rx="5" ry="2.5" fill="#8e9a6e"/><ellipse cx="${x + w / 2 + 4}" cy="${y + 26}" rx="5" ry="2.5" fill="#8e9a6e"/>`).join('')}
    <rect x="70" y="96" width="60" height="28" fill="${C.oakD}" ${S}/>`, { shadow: 0 }),
  kit: () => scene(`<rect x="56" y="88" width="88" height="36" fill="${C.charcoal}" ${S}/><rect x="94" y="100" width="12" height="2.5" fill="${C.brass}"/>
    <path d="M66 88 C63 80 68 74 74 74 C80 74 85 80 82 88 Z" fill="${C.marble}" ${S}/><rect x="73" y="62" width="2" height="12" fill="${C.brass}"/><path d="M62 62 L66 46 L82 46 L86 62 Z" fill="${C.linen}" ${S}/>
    <rect x="94" y="80" width="26" height="8" fill="${C.wine}" ${S}/><path d="M126 88 L128 76 L138 76 L140 88 Z" fill="#c8a678" ${S}/><path d="M104 80 c0 -8 2 -10 4 -12 c2 2 4 4 4 12z" fill="${C.oat}" ${S}/>`, { shadow: 50 }),
  nook: () => scene(`<path d="M44 114 C40 86 44 66 66 64 C88 66 92 86 88 114 Z" fill="${C.boucle}" ${S}/><path d="M52 100 C54 90 80 90 82 100 L82 112 L52 112 Z" fill="${shade(C.boucle, 4)}" ${S}/>
    <rect x="58" y="82" width="18" height="14" rx="3" fill="#cdbb99" ${S}/><path d="M44 98 C50 112 60 116 66 118" stroke="${C.oat}" stroke-width="6" fill="none"/>${legs([52, 79], 114, 127, C.oak)}
    <ellipse cx="112" cy="98" rx="14" ry="3" fill="${C.oak}" ${S}/><path d="M98 98 L100 125 L124 125 L126 98" fill="${C.oat}" ${S}/>
    <ellipse cx="150" cy="125" rx="10" ry="2" fill="${C.brass}"/><path d="M150 124 L150 54 C150 36 132 32 122 44" fill="none" stroke="${C.brass}" stroke-width="2"/><path d="M114 44 L130 44 L134 56 L110 56 Z" fill="${C.linen}" ${S}/>`, { shadow: 70 }),
  'shelf-kit': () => scene(`<rect x="40" y="56" width="120" height="4" fill="${C.oakD}"/><rect x="40" y="96" width="120" height="4" fill="${C.oakD}"/>
    ${books(48, 56, 6)}<path d="M100 56 C92 48 94 38 100 36 C106 38 108 48 100 56 Z" fill="${C.oat}" ${S}/><path d="M118 56 L120 42 L138 42 L140 56 Z" fill="#c8a678" ${S}/>
    <path d="M52 96 L54 80 L76 80 L78 96 Z" fill="#cdb48a" ${S}/>${books(88, 96, 4, true)}<path d="M132 96 C126 86 128 76 134 74 C140 76 142 86 136 96 Z" fill="${C.cream}" ${S}/>`, { shadow: 0 }),
};
function books(x, base, n, lying) {
  const cols = [C.wine, C.oat, C.sage, C.charcoal, C.cream, C.terra, C.linen, '#8a6a4e', C.oakD];
  let out = '', cx = x;
  for (let i = 0; i < n; i++) {
    const h = 16 + ((i * 7) % 9), w = 4 + (i % 3);
    if (lying) { out += `<rect x="${x - 4 + (i % 2) * 3}" y="${base - (i + 1) * 4.5}" width="${30 + (i % 3) * 4}" height="4.5" fill="${cols[i % cols.length]}" ${S}/>`; }
    else { out += `<rect x="${cx}" y="${base - h}" width="${w}" height="${h}" fill="${cols[i % cols.length]}" ${S}/>`; cx += w + 0.6; }
  }
  return out;
}

const cache = {};
export function art(key) {
  if (!cache[key]) cache[key] = (ART[key] || ART.vase)();
  return cache[key];
}
export function itemImage(it) {
  if (it && it.image) return `<img src="${String(it.image).replace(/"/g, '&quot;')}" alt="" loading="lazy">`;
  return art((it && it.art) || 'vase');
}

// large hero scene for the storefront (an evening drawing-room vignette)
export function heroScene() {
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="hw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8d8379"/><stop offset=".55" stop-color="#6e655c"/><stop offset="1" stop-color="#4a423b"/></linearGradient>
    <linearGradient id="hf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3029"/><stop offset="1" stop-color="#221a16"/></linearGradient>
    <radialGradient id="glow" cx=".62" cy=".22" r=".5"><stop offset="0" stop-color="#f6dfb2" stop-opacity=".45"/><stop offset="1" stop-color="#f6dfb2" stop-opacity="0"/></radialGradient>
    <linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9cdc7"/><stop offset="1" stop-color="#9aa39b"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8b26a"/><stop offset=".5" stop-color="#a5793a"/><stop offset="1" stop-color="#e0c07c"/></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#hw)"/>
  <rect x="0" y="0" width="300" height="760" fill="#7d746b" opacity=".55"/><rect x="1250" y="0" width="350" height="760" fill="#5e564f" opacity=".5"/>
  <rect y="740" width="1600" height="160" fill="url(#hf)"/><rect y="732" width="1600" height="10" fill="#4f463f"/>
  <!-- tall glass cabinet -->
  <g transform="translate(330 150)"><rect x="-14" y="-18" width="388" height="30" fill="#5a3b26"/><rect width="360" height="600" fill="#6d4a30"/>
    ${[0, 1, 2, 3].map(c => [0, 1, 2].map(r => `<rect x="${18 + c * 84}" y="${24 + r * 190}" width="72" height="172" rx="${r === 0 ? 30 : 6}" fill="#3e3a33" stroke="#4e3220" stroke-width="6"/><rect x="${24 + c * 84}" y="${30 + r * 190}" width="60" height="160" rx="${r === 0 ? 26 : 4}" fill="#5d5a50" opacity=".55"/>`).join('')).join('')}
    <rect x="40" y="120" width="40" height="60" fill="#a59a7d" opacity=".7"/><path d="M200 150 q20 -30 40 0 z" fill="#e9e3d6" opacity=".8"/><rect x="120" y="330" width="22" height="60" fill="#c9b78f" opacity=".5"/></g>
  <!-- gilt framed landscape -->
  <g transform="translate(1040 140)"><rect width="420" height="320" fill="url(#gold)"/><rect x="22" y="22" width="376" height="276" fill="#a9ae8a"/>
    <path d="M22 200 C110 150 180 190 250 150 C310 120 350 160 398 140 L398 298 L22 298 Z" fill="#6f7a4c"/><path d="M22 250 C130 220 260 260 398 230 L398 298 L22 298 Z" fill="#4f5a35"/>
    <path d="M150 190 L180 140 L210 190 Z" fill="#7d4b30"/><rect x="160" y="175" width="40" height="30" fill="#b98c69"/><circle cx="320" cy="80" r="18" fill="#efe1bb" opacity=".85"/>
    <path d="M60 210 c10 -40 30 -60 40 -70 c10 20 20 40 16 70 z M280 200 c8 -30 20 -46 30 -54 c8 16 14 34 12 54z" fill="#5d6b3c"/></g>
  <!-- grand piano silhouette -->
  <g transform="translate(760 430)"><path d="M0 120 L40 40 L420 -40 L460 10 L380 120 Z" fill="#1b1716"/><path d="M40 40 L420 -40 L414 -30 L46 46 Z" fill="#46403b"/>
    <rect x="-10" y="120" width="420" height="70" fill="#161312"/><rect x="0" y="182" width="400" height="12" fill="#e8e4da"/><rect x="0" y="194" width="400" height="10" fill="#0e0c0b"/>
    <rect x="30" y="200" width="22" height="120" fill="#141110"/><rect x="340" y="200" width="22" height="120" fill="#141110"/><rect x="220" y="200" width="18" height="96" fill="#141110"/></g>
  <!-- chandelier -->
  <g transform="translate(700 0)" fill="none" stroke="url(#gold)" stroke-width="5"><line x1="100" y1="0" x2="100" y2="60"/><ellipse cx="100" cy="90" rx="140" ry="36"/><ellipse cx="100" cy="96" rx="96" ry="52" transform="rotate(12 100 96)"/><ellipse cx="100" cy="92" rx="110" ry="30" transform="rotate(-14 100 92)"/></g>
  <!-- armchair -->
  <g transform="translate(-40 600)"><path d="M0 60 C10 10 140 0 230 30 L250 260 L0 260 Z" fill="#8f8a83"/><path d="M40 140 L260 130 L270 260 L30 260 Z" fill="#a39e96"/><rect x="200" y="90" width="80" height="170" rx="20" fill="#9c978f"/></g>
  <rect width="1600" height="900" fill="url(#glow)"/>
  </svg>`;
}
export function loginArt() {
  return `<svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
   <rect width="600" height="800" fill="#3b1d1a"/>
   <g opacity=".14" stroke="#e9dcc5" fill="none">${Array.from({ length: 12 }, (_, i) => `<path d="M${-100 + i * 70} 800 L${200 + i * 70} 0"/>`).join('')}</g>
   <g transform="translate(150 230) scale(3)">${logoMark().replace('class="mark"', 'width="100" height="100"')}</g>
   <text x="300" y="610" fill="#f4eee5" font-family="Cormorant, Georgia, serif" font-size="40" letter-spacing="10" text-anchor="middle">VITALITY HOME</text>
   <text x="300" y="648" fill="#c4a272" font-family="Jost, sans-serif" font-size="12" letter-spacing="6" text-anchor="middle">INTERIORS · FURNISHINGS · WORKROOM</text></svg>`;
}
