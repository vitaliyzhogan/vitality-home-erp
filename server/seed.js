// Generates Vitality Home's starting data by SIMULATING ~6 months of operations day by day.
// Every sale, PO, receipt, transfer, work order, return and adjustment is posted through the same
// service functions the live app uses, so history, inventory, costs and reports are fully consistent.
import * as db from './db.js';
import * as U from './util.js';
import * as S from './services.js';
import * as A from './analytics.js';
import { hashPassword } from './auth.js';
import { openSqlite } from './db-sqlite.js';
import { onOrAfterBusinessDay } from '../public/js/calendar.js';

// ---------- deterministic randomness ----------
let seedState = 20260527;
async function mapSeq(arr, fn) { const out = []; for (let i = 0; i < arr.length; i++) out.push(await fn(arr[i], i)); return out; }
async function someSeq(arr, fn) { for (const x of arr) if (await fn(x)) return true; return false; }
function rnd() { seedState |= 0; seedState = (seedState + 0x6D2B79F5) | 0; let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = arr => arr[Math.floor(rnd() * arr.length)];
function poisson(l) { if (l <= 0) return 0; const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; }
function weighted(pairs) { const tot = pairs.reduce((s, p) => s + p[1], 0); let r = rnd() * tot; for (const [v, w] of pairs) { if ((r -= w) <= 0) return v; } return pairs[pairs.length - 1][0]; }

const SETTINGS = [
  ['company_name', 'Vitality Home', 'Company name', 'Company'],
  ['tax_rate', '7.45', 'Sales tax rate (%) — Provo, UT combined', 'Sales'],
  ['trade_discount_pct', '15', 'Designer trade discount (%)', 'Sales'],
  ['default_markup', '2.4', 'Default markup multiplier (cost × markup = retail)', 'Sales'],
  ['ordering_cost', '85', 'Ordering cost per purchase order ($) — S in EOQ', 'Inventory policy'],
  ['setup_cost', '40', 'Workroom setup cost per work order ($)', 'Inventory policy'],
  ['holding_cost_rate', '24', 'Annual holding cost (% of unit cost) — H = rate × cost', 'Inventory policy'],
  ['service_level', '95', 'Target cycle service level (%) — sets z for safety stock', 'Inventory policy'],
  ['review_period_days', '14', 'Periodic review interval (days) — R', 'Inventory policy'],
  ['history_days', '182', 'Sales history window used for demand (days)', 'Inventory policy'],
  ['mrp_weeks', '4', 'MRP planning horizon (weeks)', 'Planning'],
  ['transfer_days', '2', 'Days to transfer stock between locations', 'Planning'],
  ['on_time_grace_days', '1', 'Supplier on-time grace (days)', 'Suppliers'],
  ['score_keep', '88', 'Supplier score at or above = Keep', 'Suppliers'],
  ['score_watch', '75', 'Supplier score at or above = Watch (below = Replace)', 'Suppliers'],
  ['team_members', 'Team member names — edit in Settings', 'Project team', 'Company'],
];

const LOCATIONS = [
  ['SHW', 'Provo Flagship Showroom', 'Provo, UT', 'Showroom', 1],
  ['WHS', 'Lindon Distribution Center', 'Lindon, UT', 'Warehouse', 1],
  ['STU', 'Park City Design Studio', 'Park City, UT', 'Studio', 1],
  ['QCH', 'Returns & Quality Hold', 'Lindon, UT', 'Quality Hold', 0],
];

// name, contact, email, phone, address, website, LT, terms days, terms label, reliability profile
const SUPPLIERS = [
  ['Hearthwood Furniture Co.', 'Dana Whitfield', 'orders@hearthwoodfurniture.com', '(336) 555-0142', '1400 Furniture Row, High Point, NC 27260', 'hearthwoodfurniture.com', 42, 30, 'Net 30', { onTime: 0.84, late: [3, 11], partial: 0.08, short: 0.2 }],
  ['Linden & Loom Upholstery', 'Marcus Bell', 'trade@lindenloom.com', '(828) 555-0187', '88 Mill Creek Rd, Hickory, NC 28601', 'lindenloom.com', 49, 45, 'Net 45', { onTime: 0.45, late: [6, 21], partial: 0.25, short: 0.45 }],
  ['Atelier Lumière Lighting', 'Céline Moreau', 'wholesale@atelierlumiere.com', '(213) 555-0119', '2210 Arts District Ave, Los Angeles, CA 90021', 'atelierlumiere.com', 21, 30, 'Net 30', { onTime: 0.95, late: [1, 4], partial: 0.02, short: 0 }],
  ['Kasbah Rug Atelier', 'Omar Haddad', 'sales@kasbahrugs.com', '(706) 555-0164', '455 Carpet Capital Blvd, Dalton, GA 30720', 'kasbahrugs.com', 35, 60, 'Net 60', { onTime: 0.8, late: [4, 12], partial: 0.5, short: 0.8 }],
  ['Gallery Row Fine Art', 'Lucia Romero', 'framing@galleryrowart.com', '(505) 555-0133', '612 Canyon Rd, Santa Fe, NM 87501', 'galleryrowart.com', 14, 15, 'Net 15', { onTime: 0.9, late: [2, 6], partial: 0.03, short: 0 }],
  ['Wasatch Textile Mills', 'Brigham Young Jr.', 'orders@wasatchtextile.com', '(801) 555-0175', '2550 S 300 W, Salt Lake City, UT 84115', 'wasatchtextile.com', 7, 30, 'Net 30', { onTime: 0.92, late: [1, 4], partial: 0.06, short: 0.1 }],
  ['Folio & Fern Home Goods', 'Hazel Kim', 'hello@folioandfern.com', '(503) 555-0121', '1033 NW Flanders St, Portland, OR 97209', 'folioandfern.com', 10, 30, '2/10 Net 30', { onTime: 0.74, late: [2, 8], partial: 0.3, short: 0.5 }],
  ['Brass & Bolt Hardware', 'Theo Larsen', 'supply@brassandbolt.com', '(801) 555-0158', '310 Industrial Pkwy, Ogden, UT 84401', 'brassandbolt.com', 5, 15, 'Net 15', { onTime: 0.97, late: [1, 3], partial: 0.02, short: 0 }],
];
SUPPLIERS[5][1] = 'Brynn Sorensen';

// sku, name, category, kind, supplier#, cost, price, LT(days|null), monthly units, art, dims, finish, fabric, uom, lot qty dist, description
const ITEMS = [
  ['VH-SOF-101', 'Ashford Slipcovered Sofa 92"', 'Sofas', 'merchandise', 2, 1450, 3295, null, 3.2, 'sofa', '92"W × 40"D × 34"H', 'Bleached oak legs', 'Washed Belgian linen — Oat', 'ea', [1], 'Relaxed slipcovered sofa with down-wrapped cushions and removable, washable linen.'],
  ['VH-SEC-102', 'Marlowe Performance Sectional', 'Sectionals', 'merchandise', 2, 2600, 5895, null, 1.6, 'sectional', '128"W × 98"D × 33"H', 'Walnut plinth base', 'Performance bouclé — Ivory', 'ea', [1], 'L-shaped sectional in stain-resistant bouclé, built on an 8-way hand-tied base.'],
  ['VH-CHR-201', 'Thea Bouclé Accent Chair', 'Chairs', 'merchandise', 2, 520, 1195, null, 5.5, 'chair', '30"W × 32"D × 31"H', 'Natural oak', 'Bouclé — Cream', 'ea', [1, 1, 2], 'Sculptural barrel-back chair with a soft bouclé shell.'],
  ['VH-CHR-202', 'Sutton Leather Lounge Chair', 'Chairs', 'merchandise', 2, 980, 2295, null, 2.1, 'lounge', '33"W × 36"D × 30"H', 'Blackened steel frame', 'Saddle top-grain leather', 'ea', [1], 'Low-slung sling chair in vegetable-tanned leather.'],
  ['VH-CHR-203', 'Wren Oak Dining Chair', 'Chairs', 'merchandise', 1, 165, 395, null, 16, 'dining-chair', '19"W × 21"D × 31"H', 'Rubbed white oak', 'Rush seat', 'ea', [2, 4, 4, 6], 'Spindle-back dining chair with a hand-woven rush seat.'],
  ['VH-TBL-301', 'Halden Travertine Coffee Table', 'Tables', 'merchandise', 1, 720, 1695, null, 3.4, 'coffee-table', '48"W × 30"D × 15"H', 'Honed travertine', null, 'ea', [1], 'Monolithic coffee table in honed, filled travertine.'],
  ['VH-TBL-302', 'Ellis Round Pedestal Dining Table 60"', 'Tables', 'merchandise', 1, 1100, 2595, null, 2, 'dining-table', '60" dia × 30"H', 'Smoked white oak', null, 'ea', [1], 'Round pedestal table that seats six comfortably.'],
  ['VH-TBL-303', 'Juniper Drum Side Table', 'Side Tables', 'merchandise', 1, 160, 425, null, 7, 'side-table', '18" dia × 22"H', 'Cerused oak', null, 'ea', [1, 1, 2], 'Fluted drum side table with a cerused finish.'],
  ['VH-NST-401', 'Cove Two-Drawer Nightstand', 'Nightstands', 'merchandise', 1, 340, 795, null, 6.5, 'nightstand', '24"W × 18"D × 26"H', 'Ebonized ash, brass pulls', null, 'ea', [1, 2, 2], 'Two-drawer nightstand with solid brass hardware.'],
  ['VH-DRS-402', 'Harlow Six-Drawer Dresser', 'Dressers', 'merchandise', 1, 980, 2295, null, 2.2, 'dresser', '66"W × 20"D × 34"H', 'Ebonized ash, brass pulls', null, 'ea', [1], 'Six-drawer dresser with soft-close dovetail drawers.'],
  ['VH-BED-403', 'Rowan Oak Platform Bed — Twin', 'Beds', 'merchandise', 1, 420, 995, null, 1.6, 'bed', '42"W × 80"D × 40"H', 'Natural white oak', null, 'ea', [1, 2], 'Low platform bed with a gently curved headboard.'],
  ['VH-BED-404', 'Rowan Oak Platform Bed — Full', 'Beds', 'merchandise', 1, 480, 1150, null, 1.4, 'bed', '57"W × 80"D × 40"H', 'Natural white oak', null, 'ea', [1], 'Low platform bed with a gently curved headboard.'],
  ['VH-BED-405', 'Avery Upholstered Bed — Queen', 'Beds', 'merchandise', 2, 820, 1895, null, 3.2, 'bed-uph', '64"W × 88"D × 54"H', 'Oak legs', 'Linen — Fog', 'ea', [1], 'Channel-tufted upholstered bed in washed linen.'],
  ['VH-BED-406', 'Avery Upholstered Bed — King', 'Beds', 'merchandise', 2, 940, 2195, null, 2.6, 'bed-uph', '80"W × 88"D × 54"H', 'Oak legs', 'Linen — Fog', 'ea', [1], 'Channel-tufted upholstered bed in washed linen.'],
  ['VH-BED-407', 'Avery Upholstered Bed — California King', 'Beds', 'merchandise', 2, 980, 2295, null, 0.9, 'bed-uph', '76"W × 92"D × 54"H', 'Oak legs', 'Linen — Fog', 'ea', [1], 'Channel-tufted upholstered bed in washed linen.'],
  ['VH-CAB-501', 'Beaumont Glass-Front Cabinet', 'Cabinets', 'merchandise', 1, 1350, 3195, null, 1.2, 'cabinet', '44"W × 18"D × 84"H', 'Aged walnut, reeded glass', null, 'ea', [1], 'Arched-mullion display cabinet with interior lighting channel.'],
  ['VH-BKS-502', 'Larkin Oak Bookshelf', 'Bookshelves', 'merchandise', 1, 480, 1095, null, 3, 'bookshelf', '36"W × 15"D × 80"H', 'Rubbed white oak', null, 'ea', [1, 1, 2], 'Open bookshelf with adjustable solid-oak shelves.'],
  ['VH-LGT-601', 'Marbella Marble Table Lamp', 'Lighting', 'merchandise', 3, 145, 345, null, 10, 'table-lamp', '15" dia × 26"H', 'Carrara marble, aged brass', 'Linen drum shade', 'ea', [1, 2, 2], 'Turned marble base with an aged-brass neck and linen shade.'],
  ['VH-LGT-602', 'Arc Brass Floor Lamp', 'Lighting', 'merchandise', 3, 210, 495, null, 5, 'floor-lamp', '14" dia × 62"H', 'Aged brass', 'Pleated linen shade', 'ea', [1], 'Slender arched floor lamp with a pleated shade.'],
  ['VH-LGT-603', 'Halo Brass Wall Sconce', 'Lighting', 'merchandise', 3, 95, 245, null, 12, 'sconce', '6"W × 9"D × 14"H', 'Aged brass', 'Opal glass', 'ea', [1, 2, 2, 4], 'Hardwired sconce with an opal glass globe.'],
  ['VH-RUG-701', 'Anatolia Hand-Knotted Wool Rug 8×10', 'Rugs', 'merchandise', 4, 1100, 2650, null, 2.6, 'rug', "8' × 10'", null, 'Hand-knotted New Zealand wool', 'ea', [1], 'Hand-knotted rug in softened terracotta and cream.'],
  ['VH-RUG-702', 'Sienna Vintage-Wash Rug 5×8', 'Rugs', 'merchandise', 4, 340, 795, null, 5, 'rug', "5' × 8'", null, 'Wool / cotton blend', 'ea', [1], 'Low-pile vintage-wash rug for bedrooms and entries.'],
  ['VH-ART-801', 'Alpine Meadow — Framed Oil Landscape', 'Wall Art', 'merchandise', 5, 380, 950, null, 3, 'art', '40"W × 30"H', 'Carved giltwood frame', null, 'ea', [1], 'Original-style oil landscape in a carved gilt frame.'],
  ['VH-ART-802', 'Botanical Study — Framed Print', 'Wall Art', 'merchandise', 5, 48, 125, null, 9, 'print', '16"W × 20"H', 'Oak frame, archival mat', null, 'ea', [1, 2, 3], 'Archival giclée botanical study, matted and framed in oak.'],
  ['VH-MIR-803', 'Arched Brass Floor Mirror', 'Mirrors', 'merchandise', 5, 290, 695, null, 3.5, 'mirror', '30"W × 72"H', 'Antiqued brass', null, 'ea', [1], 'Full-length arched mirror with a slim brass frame.'],
  ['VH-BSK-901', 'Seagrass Storage Basket — Large', 'Baskets', 'merchandise', 7, 32, 85, null, 13, 'basket', '18" dia × 14"H', 'Natural seagrass', null, 'ea', [1, 1, 2], 'Hand-woven seagrass basket with leather handles.'],
  ['VH-BSK-902', 'Woven Rattan Basket — Small', 'Baskets', 'merchandise', 7, 18, 49, null, 18, 'basket-small', '10" dia × 8"H', 'Natural rattan', null, 'ea', [1, 2, 2, 3], 'Small rattan catch-all for nightstands and shelves.'],
  ['VH-BOK-903', '"Quiet Rooms" Interiors Coffee Table Book', 'Books', 'merchandise', 7, 28, 65, null, 16, 'book', '10"W × 12"H', 'Clothbound hardcover', null, 'ea', [1, 1, 2], 'Hardcover monograph of quiet, collected interiors.'],
  ['VH-BOK-904', 'Vintage Linen-Bound Book Set (3)', 'Books', 'merchandise', 7, 22, 58, null, 11, 'books', '6"W × 9"H each', 'Linen-bound', null, 'set', [1, 1, 2], 'Three linen-bound vintage volumes for styling shelves.'],
  ['VH-DEC-905', 'Hand-Thrown Ceramic Vase', 'Decor', 'merchandise', 7, 26, 78, null, 14, 'vase', '7" dia × 11"H', 'Matte oat glaze', null, 'ea', [1, 1, 2], 'Hand-thrown stoneware vase with a matte glaze.'],
  ['VH-TXT-906', 'Alpaca Throw Blanket', 'Textiles', 'merchandise', 7, 70, 185, null, 9, 'throw', '50" × 70"', null, 'Baby alpaca — Oatmeal', 'ea', [1], 'Featherweight baby-alpaca throw with fringed edges.'],
  ['VH-TXT-907', 'Linen Throw Pillow 22"', 'Textiles', 'merchandise', 7, 24, 68, null, 22, 'pillow', '22" × 22"', null, 'Stonewashed linen — Flax', 'ea', [1, 2, 2, 4], 'Stonewashed linen pillow with a feather-down insert.'],
  // components (purchased, consumed by workroom builds and kits)
  ['VH-CMP-001', 'Sloane Bench Frame — Kiln-Dried Maple', 'Components', 'component', 1, 165, 0, null, 0, 'frame', '48"W × 18"D × 18"H', 'Raw maple', null, 'ea', [1], 'Unfinished hardwood bench frame for in-house upholstery.'],
  ['VH-CMP-002', 'Performance Linen Fabric (per yard)', 'Components', 'component', 6, 28, 64, null, 0, 'fabric', '54" width', null, 'Performance linen — Oat', 'yd', [1], 'Stain-resistant performance linen yardage.'],
  ['VH-CMP-003', 'High-Density Foam Cushion Insert', 'Components', 'component', 6, 38, 0, null, 0, 'foam', '48" × 18" × 4"', null, 'HR foam, Dacron wrap', 'ea', [1], 'High-resilience foam insert with Dacron wrap.'],
  ['VH-CMP-004', 'Antique Brass Nailhead Trim Kit', 'Components', 'component', 8, 14, 0, null, 0, 'hardware', '50 ft strip', 'Antique brass', null, 'kit', [1], 'Nailhead strip with setting tool.'],
  ['VH-CMP-005', 'Blackout Drapery Lining (per yard)', 'Components', 'component', 6, 9, 0, null, 0, 'fabric-lining', '54" width', null, 'Poly-cotton blackout', 'yd', [1], 'Three-pass blackout lining yardage.'],
  ['VH-CMP-006', 'Brass Drapery Rod Set 120"', 'Components', 'component', 8, 75, 165, null, 0, 'rod', '66"–120" adjustable', 'Aged brass', null, 'set', [1], 'Adjustable rod with finials, brackets and rings.'],
  ['VH-CMP-007', 'Gallery Wall Hanging Kit', 'Components', 'component', 8, 8, 0, null, 0, 'hardware', 'Template + hooks', null, null, 'kit', [1], 'Paper templates, level and picture hooks.'],
  ['VH-CMP-008', 'Signature Gift Box & Tissue', 'Components', 'component', 7, 6, 0, null, 0, 'box', '24" × 16" × 10"', 'Oxblood with foil V', null, 'ea', [1], 'Branded presentation box used for styling kits.'],
  // parents built in-house (workroom) or kitted — each has a bill of materials
  ['VH-BEN-1001', 'Sloane Custom Upholstered Bench', 'Benches', 'kit', null, 0, 895, 3, 5, 'bench', '48"W × 18"D × 19"H', 'Natural maple legs', 'Performance linen — Oat', 'ea', [1, 1, 2], 'Made in our Lindon workroom: hand-upholstered bench with brass nailhead trim.'],
  ['VH-WIN-1002', 'Custom Drapery Panel Pair', 'Window', 'kit', null, 0, 795, 4, 4, 'drapery', '2 panels, 50"W × 96"L each', 'Aged brass rod', 'Performance linen, blackout lined', 'pair', [1, 1, 2], 'Workroom-sewn pinch-pleat panels with blackout lining and brass rod.'],
  ['VH-KIT-1003', 'Gallery Wall Trio', 'Styling Kits', 'kit', null, 0, 425, 1, 4, 'gallery', 'Three 16" × 20" prints', 'Oak frames', null, 'set', [1], 'Three framed botanical studies with a layout template.'],
  ['VH-KIT-1004', 'Bedside Styling Kit', 'Styling Kits', 'kit', null, 0, 525, 1, 4.5, 'kit', 'Lamp, book, basket, vase', 'Gift boxed', null, 'kit', [1, 1, 2], 'A designer-styled nightstand: marble lamp, book, rattan basket and vase.'],
  ['VH-KIT-1005', 'Reading Nook Collection', 'Styling Kits', 'kit', null, 0, 2195, 2, 2, 'nook', 'Chair, table, lamp, throw, pillow', null, null, 'set', [1], 'Bouclé chair, drum table, arc lamp, alpaca throw and linen pillow.'],
  ['VH-KIT-1006', 'Bookshelf Styling Kit', 'Styling Kits', 'kit', null, 0, 425, 1, 3, 'shelf-kit', 'Books, baskets, vases', 'Gift boxed', null, 'kit', [1], 'Everything to style one bookshelf: books, baskets and vases.'],
];
const BOMS = {
  'VH-BEN-1001': [['VH-CMP-001', 1], ['VH-CMP-002', 2.5], ['VH-CMP-003', 1], ['VH-CMP-004', 1]],
  'VH-WIN-1002': [['VH-CMP-002', 6], ['VH-CMP-005', 6], ['VH-CMP-006', 1]],
  'VH-KIT-1003': [['VH-ART-802', 3], ['VH-CMP-007', 1]],
  'VH-KIT-1004': [['VH-LGT-601', 1], ['VH-BOK-903', 1], ['VH-BSK-902', 1], ['VH-DEC-905', 1], ['VH-CMP-008', 1]],
  'VH-KIT-1005': [['VH-CHR-201', 1], ['VH-TBL-303', 1], ['VH-LGT-602', 1], ['VH-TXT-906', 1], ['VH-TXT-907', 1]],
  'VH-KIT-1006': [['VH-BOK-903', 2], ['VH-BOK-904', 1], ['VH-BSK-901', 2], ['VH-DEC-905', 2], ['VH-CMP-008', 1]],
};
const SCRAP = { 'VH-BEN-1001': [0.06, 0.16], 'VH-WIN-1002': [0.05, 0.14], 'VH-KIT-1003': [0.02, 0.06], 'VH-KIT-1004': [0.015, 0.05], 'VH-KIT-1005': [0.01, 0.05], 'VH-KIT-1006': [0.01, 0.04] };

const CUSTOMERS = [
  ['Walk-in Customer', '', '', '', 'Walk-in'],
  ['Emma Whitaker', 'emma.whitaker@example.com', '(801) 555-0101', '482 N 900 E, Provo, UT 84606', 'Retail'],
  ['Daniel & Priya Okafor', 'okafor.home@example.com', '(801) 555-0102', '1290 Canyon Rd, Provo, UT 84604', 'Retail'],
  ['Hollis Reed Interiors', 'studio@hollisreed.example.com', '(435) 555-0103', '1500 Kearns Blvd, Park City, UT 84060', 'Trade'],
  ['Margaret Lindqvist', 'mlindqvist@example.com', '(801) 555-0104', '77 Alpine Loop, Alpine, UT 84004', 'Retail'],
  ['Sage & Stone Design Co.', 'hello@sageandstone.example.com', '(801) 555-0105', '220 S Main St, Salt Lake City, UT 84101', 'Trade'],
  ['Jonah Castellano', 'jonah.c@example.com', '(801) 555-0106', '35 W Center St, Orem, UT 84057', 'Retail'],
  ['Avery Thompson', 'avery.t@example.com', '(385) 555-0107', '611 E 2000 N, Lehi, UT 84043', 'Retail'],
  ['Alder & Ash Interiors', 'projects@alderash.example.com', '(435) 555-0108', '8 Main St, Heber City, UT 84032', 'Trade'],
  ['Camille Beaumont', 'camille.b@example.com', '(801) 555-0109', '940 Sunset Dr, Springville, UT 84663', 'Retail'],
  ['Ruth & Theo Halvorsen', 'halvorsen.family@example.com', '(801) 555-0110', '2301 Highland Dr, Holladay, UT 84117', 'Retail'],
  ['Lena Marchetti', 'lena.marchetti@example.com', '(435) 555-0111', '155 Deer Valley Dr, Park City, UT 84060', 'Retail'],
  ['Parkside Builders — Model Homes', 'design@parksidebuilders.example.com', '(801) 555-0112', '5000 N Thanksgiving Way, Lehi, UT 84043', 'Trade'],
  ['Olivia Bennett', 'olivia.bennett@example.com', '(801) 555-0113', '18 Timpanogos Pkwy, American Fork, UT 84003', 'Retail'],
];
// The simulated history was worked by these four people. Morgan and Jordan are kept as former staff (role
// 'former', no password) so past transactions still show who did them — there are no demo manager logins.
// Real managers are created on first run (sign-in page) or under Settings → Users.
const STAFF = [
  ['manager@vitalityhome.com', 'Morgan Ellis', 'former'],
  ['ops@vitalityhome.com', 'Jordan Pike', 'former'],
  ['associate@vitalityhome.com', 'Riley Chen', 'associate'],
  ['warehouse@vitalityhome.com', 'Sam Ortega', 'associate'],
];

const MONTH_F = [1.05, 0.95, 1.0, 1.05, 0.95, 0.9, 0.86, 0.94, 1.0, 1.08, 1.2, 1.28];
const WEEKDAY_F = [0, 0.75, 0.8, 0.9, 1.0, 1.25, 1.6]; // Sun closed
const WD_NORM = WEEKDAY_F.reduce((s, x) => s + x, 0) / 7;

async function seed(opts = {}) {
  // regenerating the demo keeps the real staff accounts people created (managers and associates)
  let keepUsers = [];
  try {
    if (db.kind()) keepUsers = (await db.all("SELECT email, name, role, password_hash, created_at FROM users WHERE role IN ('manager','associate')"))
      .filter(u => !STAFF.some(s => s[0] === u.email));
  } catch (_) { keepUsers = []; }
  db.setBackend(await openSqlite({ fresh: true }));
  seedState = opts.seed || 20260527;
  const TODAY = U.today();
  const NOW = U.nowTs();
  const START = U.addDays(TODAY, -(opts.days || 189));

  await db.tx(async () => {
    for (const [k, v, label, grp] of SETTINGS) await db.insert('settings', { key: k, value: v, label, grp });
    await db.insert('settings', { key: 'snapshot_date', value: TODAY, label: 'Demo history ends on (regenerating moves it to today)', grp: 'System' });
    for (const [code, name, city, kind, sellable] of LOCATIONS) await db.insert('locations', { code, name, city, kind, sellable });
    const supIds = await mapSeq(SUPPLIERS, async s => await db.insert('suppliers', { name: s[0], contact_name: s[1], email: s[2], phone: s[3], address: s[4], website: s[5], lead_time_days: s[6], payment_terms_days: s[7], terms_label: s[8], active: 1 }));
    const supProfile = Object.fromEntries(SUPPLIERS.map((s, i) => [supIds[i], s[9]]));
    const custIds = await mapSeq(CUSTOMERS, async c => await db.insert('customers', { name: c[0], email: c[1], phone: c[2], address: c[3], kind: c[4], created_at: START + ' 09:00:00' }));
    const staffIds = await mapSeq(STAFF, async s => await db.insert('users', { email: s[0], name: s[1], role: s[2], password_hash: s[2] === 'former' ? null : hashPassword('vitality'), created_at: NOW }));
    for (const u of keepUsers) await db.insert('users', u);
    if (opts.manager) await db.insert('users', { email: opts.manager.email, name: opts.manager.name, role: 'manager', password_hash: hashPassword(opts.manager.password), created_at: NOW });
    await mapSeq(CUSTOMERS, async (c, i) => { if (c[1]) await db.insert('users', { email: c[1], name: c[0], role: 'customer', customer_id: custIds[i], password_hash: hashPassword('welcome'), created_at: NOW }); });

    // items
    const meta = {};
    await mapSeq(ITEMS, async (r, idx) => {
      const [sku, name, category, kind, supN, cost, price, lt, monthly, art, dims, finish, fabric, uom, qtyDist, desc] = r;
      const supId = supN ? supIds[supN - 1] : null;
      const leadTime = lt || (supN ? SUPPLIERS[supN - 1][6] : 3);
      const id = await db.insert('items', {
        sku, barcode: U.makeUpc(idx + 1), name, category, kind, sellable: kind === 'component' && !price ? 0 : 1, description: desc,
        supplier_id: supId, avg_cost: cost, price, reorder_point: 0, safety_stock: 0, lead_time_days: leadTime, uom,
        dimensions: dims, finish, fabric, art, created_via: 'seed', active: 1, created_at: START + ' 08:00:00', lot_size: 0,
      });
      meta[sku] = { id, sku, cost, monthly, qtyDist, supId, leadTime, kind, phase: rnd() * Math.PI * 2, amp: 0.15 + rnd() * 0.25 };
    });
    // components that are also sold on their own (fabric by the yard, rods) get light retail demand
    meta['VH-CMP-002'].monthly = 14; meta['VH-CMP-002'].qtyDist = [2, 3, 4, 6];
    meta['VH-CMP-006'].monthly = 2.5;
    for (const [parent, comps] of Object.entries(BOMS)) {
      for (const [c, q] of comps) await db.insert('boms', { parent_id: meta[parent].id, component_id: meta[c].id, qty_per: q });
      const rolled = comps.reduce((s, [c, q]) => s + meta[c].cost * q, 0);
      await db.run('UPDATE items SET avg_cost=? WHERE id=?', [U.r2(rolled), meta[parent].id]);
      meta[parent].cost = rolled;
    }
    const locId = async code => await db.val('SELECT id FROM locations WHERE code=?', [code]);
    const SHW = await locId('SHW'), WHS = await locId('WHS'), STU = await locId('STU'), QCH = await locId('QCH');
    const SELL = [SHW, WHS, STU];
    const all = Object.values(meta);
    const purchased = all.filter(m => m.kind !== 'kit');
    const kits = all.filter(m => m.kind === 'kit');

    // dependent demand per day from kits (used to size component stock)
    const depDaily = {};
    for (const [p, comps] of Object.entries(BOMS)) for (const [c, q] of comps) depDaily[c] = (depDaily[c] || 0) + meta[p].monthly / 30 * q;
    const dailyOf = m => m.monthly / 30 + (depDaily[m.sku] || 0);
    const simRop = m => { const d = dailyOf(m); return Math.ceil(d * m.leadTime * 1.05 + 1.65 * Math.sqrt(d * m.leadTime) + 1); };
    const simQ = m => { const D = dailyOf(m) * 365; const H = 0.24 * m.cost; return Math.max(2, Math.round(Math.sqrt(2 * D * (m.kind === 'kit' ? 40 : 85) / H))); };

    const staffCtx = (ts, who) => ({ ts, user: { id: staffIds[who ?? rint(0, 3)], name: STAFF[who ?? rint(0, 3)][1] } });
    const sysCtx = ts => ({ ts, user: { id: staffIds[3], name: STAFF[3][1] } });

    // opening balances
    const openTs = START + ' 07:00:00';
    for (const m of purchased) {
      const d = dailyOf(m);
      const target = Math.max(2, Math.ceil(d * (m.leadTime + 24) + 2));
      if (m.kind === 'component') { await S.receiveStock(m.id, WHS, target, m.cost, 'opening', { note: 'Opening balance' }, sysCtx(openTs)); continue; }
      const shw = Math.max(1, Math.round(target * 0.3)), stu = Math.max(m.monthly >= 2 ? 1 : 0, Math.round(target * 0.15));
      await S.receiveStock(m.id, WHS, Math.max(1, target - shw - stu), m.cost, 'opening', { note: 'Opening balance' }, sysCtx(openTs));
      await S.receiveStock(m.id, SHW, shw, m.cost, 'opening', { note: 'Opening balance' }, sysCtx(openTs));
      if (stu) await S.receiveStock(m.id, STU, stu, m.cost, 'opening', { note: 'Opening balance' }, sysCtx(openTs));
    }
    for (const k of kits) { await S.receiveStock(k.id, WHS, Math.ceil(k.monthly / 2) + 1, k.cost, 'opening', { note: 'Opening balance' }, sysCtx(openTs)); await S.receiveStock(k.id, SHW, 1, k.cost, 'opening', { note: 'Opening balance' }, sysCtx(openTs)); }
    for (const l of await db.all('SELECT id FROM locations')) for (const m of all) if (!await db.get('SELECT 1 FROM inventory WHERE item_id=? AND location_id=?', [m.id, l.id])) await S.setQty(m.id, l.id, 0);

    // ---------- day-by-day simulation ----------
    const events = {}; // date -> [fn]
    const on = (date, fn) => { (events[date] = events[date] || []).push(fn); };
    const pendingSO = []; // {id, fulfillOn}
    const openPOBy = {}; // item -> qty outstanding (for sim IP)
    const wipBy = {};
    const tsAt = (date, h, m) => `${date} ${String(h).padStart(2, '0')}:${String(m ?? rint(0, 59)).padStart(2, '0')}:${String(rint(0, 59)).padStart(2, '0')}`;
    const nowHour = Number(NOW.slice(11, 13));
    let expectedRevenue = 0;
    for (const m of all) expectedRevenue += m.monthly * (await db.val('SELECT price FROM items WHERE id=?', [m.id]) || 0);

    async function ensureAt(itemId, loc, qty, ts) {
      let have = await S.onHand(itemId, loc);
      if (have >= qty) return true;
      for (const src of [WHS, SHW, STU].filter(x => x !== loc)) {
        const avail = await S.onHand(itemId, src) - await S.committed(itemId, src);
        const need = qty - have;
        if (avail <= 0) continue;
        const mv = Math.min(avail, need);
        await S.transfer({ item_id: itemId, from_id: src, to_id: loc, qty: mv, note: 'Store replenishment pull' }, sysCtx(ts));
        have += mv;
        if (have >= qty) return true;
      }
      return have >= qty;
    }
    async function canFulfill(o, ts, doTransfers) {
      const need = {};
      for (const l of o.lines) need[l.item_id] = (need[l.item_id] || 0) + l.qty;
      for (const [iid, q] of Object.entries(need)) {
        const have = await S.onHand(iid, o.location_id);
        if (have >= q) continue;
        if (!doTransfers) return false;
        if (!await ensureAt(Number(iid), o.location_id, q, ts)) {
          const bom = await S.bomOf(iid);
          if (bom.length && await S.buildableAt(iid, o.location_id) >= q - await S.onHand(iid, o.location_id)) continue;
          return false;
        }
      }
      return true;
    }
    async function placePO(supId, lines, date) {
      const ctx = staffCtx(tsAt(date, 17, rint(0, 40)), rint(0, 1));
      const po = await S.createPO({ supplier_id: supId, location_id: WHS, lines: lines.map(l => ({ item_id: l.id, qty: l.qty, unit_cost: U.r2(l.cost * (0.97 + rnd() * 0.08)) })), source: 'Reorder point' }, ctx);
      const prof = supProfile[supId];
      const quoted = po.quoted_lead_days;
      const onTime = rnd() < prof.onTime;
      const actual = onTime ? quoted - rint(0, Math.min(3, Math.floor(quoted / 5))) : quoted + rint(prof.late[0], prof.late[1]);
      const arrive = U.addDays(po.order_date, actual);
      for (const l of po.lines) openPOBy[l.item_id] = (openPOBy[l.item_id] || 0) + l.qty_ordered;
      const partial = rnd() < prof.partial;
      on(arrive, async (d) => {
        const cur = await S.getPO(po.id);
        const recv = cur.lines.map(l => ({ po_line_id: l.id, qty: partial && l.qty_ordered > 1 ? Math.max(1, Math.floor(l.qty_ordered * (0.55 + rnd() * 0.3))) : l.qty_ordered }));
        await S.receivePO(po.id, { location_id: WHS, date: d, lines: recv }, sysCtx(tsAt(d, 8, rint(5, 55))));
        for (const r of recv) { const l = cur.lines.find(x => x.id === r.po_line_id); openPOBy[l.item_id] -= r.qty; }
        await schedulePayment(po.id, d);
        if (partial) {
          if (rnd() < prof.short) {
            on(U.addDays(d, rint(10, 16)), async (d2) => { const p2 = await S.getPO(po.id); for (const l of p2.lines) openPOBy[l.item_id] -= (l.qty_ordered - l.qty_received); await S.closePO(po.id, staffCtx(tsAt(d2, 16), 1)); });
          } else {
            on(U.addDays(d, rint(5, 12)), async (d2) => {
              const p2 = await S.getPO(po.id);
              const rest = p2.lines.filter(l => l.qty_ordered > l.qty_received).map(l => ({ po_line_id: l.id, qty: l.qty_ordered - l.qty_received }));
              if (!rest.length) return;
              await S.receivePO(po.id, { location_id: WHS, date: d2, lines: rest }, sysCtx(tsAt(d2, 9)));
              for (const r of rest) { const l = p2.lines.find(x => x.id === r.po_line_id); openPOBy[l.item_id] -= r.qty; }
            });
          }
        }
      });
    }
    async function schedulePayment(poId, receivedDate) {
      const po = await S.getPO(poId);
      const due = po.due_date || U.addDays(receivedDate, po.terms_days);
      const payOn = rnd() < 0.88 ? U.addDays(due, -rint(0, 4)) : U.addDays(due, rint(2, 9));
      on(payOn < receivedDate ? receivedDate : payOn, async (d) => { const p = await S.getPO(poId); if (p.balance > 0.01) await S.payPO(poId, { amount: p.balance, date: d }, staffCtx(tsAt(d, 15), 1)); });
      // second shipments add to the balance later — sweep again after full receipt
      on(U.addDays(due, 20), async (d) => { const p = await S.getPO(poId); if (p.balance > 0.01 && p.due_date <= d) await S.payPO(poId, { amount: p.balance, date: d }, staffCtx(tsAt(d, 15), 1)); });
    }
    async function startWorkOrder(k, date, qty) {
      const ctx = staffCtx(tsAt(date, 8, rint(0, 40)), 3);
      // pull components to the workroom (warehouse) if needed
      const bom = await S.bomOf(k.id);
      if (await someSeq(bom, async b => (await S.sellableOnHand(b.component_id)) - (await S.committed(b.component_id)) < b.qty_per * qty)) return false;
      for (const b of bom) await ensureAt(b.component_id, WHS, b.qty_per * qty, ctx.ts);
      if (await someSeq(bom, async b => (await S.onHand(b.component_id, WHS)) < b.qty_per * qty)) return false;
      const w = await S.createProductionOrder({ item_id: k.id, location_id: WHS, qty_planned: qty, due_date: U.addDays(date, k.leadTime) }, ctx);
      try { await S.startProductionOrder(w.id, { qty_started: qty }, ctx); } catch (e) { await S.cancelProductionOrder(w.id, ctx); return false; }
      wipBy[k.id] = (wipBy[k.id] || 0) + qty;
      const finishDay = U.addDays(date, Math.max(0, k.leadTime - (rnd() < 0.75 ? rint(0, 1) : -rint(1, 2))));
      on(finishDay, async (d) => {
        const [sp, rp] = SCRAP[k.sku];
        let scrap = 0, rework = 0;
        for (let i = 0; i < qty; i++) { if (rnd() < sp) scrap++; else if (rnd() < rp) rework++; }
        if (scrap === qty) scrap = qty - 1;
        await S.completeProductionOrder(w.id, { qty_good: qty - scrap, qty_scrapped: scrap, qty_reworked: rework, scrap_reason: scrap ? pick(['SC-CUT', 'SC-UPH', 'SC-DMG', 'SC-FIN', 'SC-MIS']) : null, rework_reason: rework ? pick(['RW-STI', 'RW-TCH', 'RW-ASM']) : null }, staffCtx(tsAt(d, rint(13, 17)), 3));
        wipBy[k.id] -= qty;
      });
      return true;
    }
    async function scheduleReturn(orderId, date) {
      on(date, async (d) => {
        const o = await S.getOrder(orderId);
        if (!['Fulfilled', 'Closed'].includes(o.status)) return;
        const line = pick(o.lines);
        if (line.qty - line.returned_qty <= 0) return;
        const quality = rnd() < 0.42;
        const reason = quality ? pick(['QF-DMG', 'QF-DEF', 'QF-FAB', 'QF-FIN', 'QF-HW']) : pick(['CR-MIND', 'CR-SIZE', 'CR-COLOR', 'CR-WRONG']);
        const qty = Math.min(line.qty - line.returned_qty, rnd() < 0.8 ? 1 : 2);
        const ctx = staffCtx(tsAt(d, rint(11, 18)), rint(0, 3));
        let exchanged = false;
        if (rnd() < 0.3) {
          const sameCat = await db.all('SELECT i.id FROM items i WHERE i.category=(SELECT category FROM items WHERE id=?) AND i.sellable=1 AND i.active=1', [line.item_id]);
          const alt = quality ? line.item_id : pick(sameCat).id;
          if (await ensureAt(alt, o.location_id, qty, ctx.ts)) {
            try { await S.processReturn({ order_id: orderId, kind: 'Exchange', location_id: o.location_id, lines: [{ so_line_id: line.id, qty, reason_code: reason }], new_lines: [{ item_id: alt, qty }] }, ctx); exchanged = true; } catch (e) { /* fall through */ }
          }
        }
        if (!exchanged) await S.processReturn({ order_id: orderId, kind: 'Return', location_id: o.location_id, lines: [{ so_line_id: line.id, qty, reason_code: reason }] }, ctx);
      });
    }
    async function afterFulfill(orderId, date) {
      const o = await S.getOrder(orderId);
      if (o.status === 'Fulfilled') { const c = U.addDays(date, rint(0, 3)); on(c, async (d) => { if ((await S.getOrder(orderId)).status === 'Fulfilled') await S.closeOrder(orderId, staffCtx(tsAt(d, rint(10, 18)))); }); }
      if (rnd() < 0.045) await scheduleReturn(orderId, U.addDays(date, rint(3, 21)));
    }

    const customerPool = custIds.slice(1).map((id, i) => [id, CUSTOMERS[i + 1][4] === 'Trade' ? 3 : 1]);
    let dayIdx = 0;
    for (let date = START; date <= TODAY; date = U.addDays(date, 1), dayIdx++) {
      const isToday = date === TODAY;
      const dt = U.parseDate(date);
      // morning events (arrivals, completions, payments, closes, returns)
      const runEvents = async () => { while (!isToday && events[date] && events[date].length) await events[date].shift()(date); };
      await runEvents();
      // expenses on the 1st and 15th
      if (dt.getDate() === 1) {
        const R = expectedRevenue;
        const add = async (cat, desc, f) => await db.insert('expenses', { date, category: cat, description: desc, amount: Math.round(R * f * (0.96 + rnd() * 0.08) / 10) * 10, user_id: staffIds[1] });
        await add('Occupancy', 'Rent — Provo showroom, Park City studio, Lindon DC', 0.105);
        await add('Marketing', 'Digital ads, design-show sponsorships, photography', 0.035);
        await add('Utilities & services', 'Utilities, internet, software subscriptions', 0.018);
        await add('Delivery & installation', 'White-glove delivery crew and fuel', 0.022);
      }
      if (dt.getDate() === 1 || dt.getDate() === 15) await db.insert('expenses', { date, category: 'Payroll', description: `Payroll — ${dt.getDate() === 1 ? 'first' : 'second'} half`, amount: Math.round(expectedRevenue * 0.082 / 10) * 10, user_id: staffIds[1] });

      // Monday: rebalance showroom & studio from the DC
      if (dt.getDay() === 1 && !isToday) {
        for (const m of purchased.filter(x => x.kind === 'merchandise')) {
          for (const [loc, share] of [[SHW, 0.55], [STU, 0.25]]) {
            const target = Math.max(m.monthly >= 1.5 ? 1 : 0, Math.round(m.monthly * share * 0.55));
            const have = await S.onHand(m.id, loc);
            const avail = await S.onHand(m.id, WHS) - await S.committed(m.id, WHS);
            if (have < target && avail > 0) await S.transfer({ item_id: m.id, from_id: WHS, to_id: loc, qty: Math.min(target - have, avail), note: 'Weekly floor replenishment' }, sysCtx(tsAt(date, 7, rint(0, 50))));
          }
        }
      }

      // customer demand
      const wf = WEEKDAY_F[dt.getDay()] / WD_NORM;
      const mf = MONTH_F[dt.getMonth()] * (1 + 0.012 * dayIdx / 30);
      const lines = [];
      if (wf > 0) {
        for (const m of all) {
          if (!m.monthly) continue;
          const meanQ = m.qtyDist.reduce((s, x) => s + x, 0) / m.qtyDist.length;
          const pop = 1 + m.amp * Math.sin(m.phase + dayIdx / 24);
          const lam = (m.monthly / 30.4) * wf * mf * pop / meanQ;
          const n = poisson(lam);
          for (let i = 0; i < n; i++) lines.push({ item_id: m.id, qty: pick(m.qtyDist), big: m.cost > 400 });
        }
      }
      // shuffle and group into orders
      lines.sort(() => rnd() - 0.5);
      const orders = [];
      for (const l of lines) {
        if (orders.length && rnd() < 0.32 && orders[orders.length - 1].lines.length < 4) orders[orders.length - 1].lines.push(l);
        else orders.push({ lines: [l] });
      }
      for (const o of orders) {
        const hour = rint(10, 19);
        if (isToday && hour >= nowHour) continue;
        const ts = tsAt(date, hour);
        const big = o.lines.some(l => l.big);
        const walkIn = rnd() < (big ? 0.35 : 0.62);
        const cust = walkIn ? custIds[0] : weighted(customerPool);
        const loc = weighted([[SHW, 0.55], [STU, 0.25], [WHS, 0.2]]);
        let channel = walkIn ? 'POS' : weighted([['POS', 0.35], ['Sales Order', 0.45], ['Online Pickup', 0.2]]);
        if (big && channel === 'POS' && rnd() < 0.5) channel = walkIn ? 'POS' : 'Sales Order';
        const ctx = staffCtx(ts, rint(0, 3));
        const merged = {};
        for (const l of o.lines) merged[l.item_id] = (merged[l.item_id] || 0) + l.qty;
        const ls = Object.entries(merged).map(([item_id, qty]) => ({ item_id: Number(item_id), qty }));
        if (channel === 'POS') {
          let ok = true;
          for (const l of ls) if (!await ensureAt(l.item_id, loc, l.qty, ts)) {
            if ((await S.bomOf(l.item_id)).length && await S.buildableAt(l.item_id, loc) >= l.qty - await S.onHand(l.item_id, loc)) continue;
            ok = false;
          }
          if (ok) {
            try { const so = await S.createSalesOrder({ customer_id: cust, location_id: loc, channel: 'POS', lines: ls, fulfill: true, payment_method: pick(['Card', 'Card', 'Card', 'Apple Pay', 'Cash']) }, ctx); await afterFulfill(so.id, date); continue; }
            catch (e) { /* fall back to a sales order */ }
          }
          channel = 'Sales Order';
          if (cust === custIds[0]) continue; // walk-in leaves without ordering
        }
        const lead = channel === 'Online Pickup' ? rint(1, 3) : rint(3, 14);
        let on = U.addDays(date, lead), extra = { payment_method: 'Card on file' }, oloc = loc;
        if (channel === 'Online Pickup') {
          // online orders: pickup or delivery on a working day, most paid by card at checkout
          on = onOrAfterBusinessDay(on);
          const [brand, last4] = pick([['Visa', '4242'], ['Visa', '1881'], ['Mastercard', '4444'], ['American Express', '0005'], ['Discover', '1117']]);
          const delivery = rnd() < 0.35, paid = delivery || rnd() < 0.7;
          if (delivery) { channel = 'Online Delivery'; oloc = WHS; }
          extra = { fulfillment: delivery ? 'delivery' : 'pickup', ship_address: delivery ? await db.val('SELECT address FROM customers WHERE id=?', [cust]) : null,
            payment_method: paid ? `${brand} •••• ${last4}` : 'Pay at pickup', payment_status: paid ? 'Paid' : 'Due at pickup', card_brand: paid ? brand : null, card_last4: paid ? last4 : null };
        }
        const so = await S.createSalesOrder({ customer_id: cust, location_id: oloc, channel, lines: ls, requested_date: on, ...extra }, ctx);
        pendingSO.push({ id: so.id, on });
      }

      if (isToday) break;
      // fulfill pending customer orders that are due
      for (let i = pendingSO.length - 1; i >= 0; i--) {
        const p = pendingSO[i];
        if (p.on > date) continue;
        const o = await S.getOrder(p.id);
        if (o.status !== 'Order Placed') { pendingSO.splice(i, 1); continue; }
        const ts = tsAt(date, rint(9, 16));
        if (await canFulfill(o, ts, true)) {
          try { await S.fulfillOrder(o.id, staffCtx(ts)); await afterFulfill(o.id, date); pendingSO.splice(i, 1); } catch (e) { /* wait for stock */ }
        } else if (rnd() < 0.01 && U.daysBetween(p.on, date) > 20) {
          await S.cancelOrder(o.id, 'Customer cancelled — wait too long', staffCtx(ts)); pendingSO.splice(i, 1);
        }
      }
      // occasional customer cancellations of placed orders
      if (pendingSO.length && rnd() < 0.08) { const i = rint(0, pendingSO.length - 1); const o = await S.getOrder(pendingSO[i].id); if (o.status === 'Order Placed') { await S.cancelOrder(o.id, pick(['Customer changed plans', 'Found alternative', 'Budget change']), staffCtx(tsAt(date, 17))); pendingSO.splice(i, 1); } }

      // Wednesday cycle counts
      if (dt.getDay() === 3) {
        const loc = pick(SELL);
        for (let k = 0; k < 6; k++) {
          const m = pick(purchased);
          const have = await S.onHand(m.id, loc);
          if (have <= 0 || rnd() > 0.22) continue;
          const reason = weighted([['CC-CNT', 3], ['DMG-WH', loc === WHS ? 2 : 0.2], ['DMG-SHW', loc === WHS ? 0.1 : 2], ['SHR', 1], ['FND', 1.2]]);
          const delta = reason === 'FND' ? 1 : reason === 'CC-CNT' ? (rnd() < 0.5 ? -1 : 1) : -1;
          await S.adjust({ item_id: m.id, location_id: loc, mode: 'count', qty: Math.max(0, have + delta), reason_code: reason, note: 'Weekly cycle count' }, staffCtx(tsAt(date, 8, rint(0, 50)), 3));
        }
      }
      // mid-month quality-hold disposition: repair & restock or write off
      if (dt.getDate() === 15) {
        for (const r of await db.all('SELECT item_id, qty FROM inventory WHERE location_id=? AND qty>0', [QCH])) {
          for (let u = 0; u < r.qty; u++) {
            const ctx = staffCtx(tsAt(date, 14), 3);
            if (rnd() < 0.5) await S.transfer({ item_id: r.item_id, from_id: QCH, to_id: WHS, qty: 1, note: 'Repaired / inspected — returned to stock' }, ctx);
            else await S.adjust({ item_id: r.item_id, location_id: QCH, mode: 'delta', qty: -1, reason_code: rnd() < 0.6 ? 'QC-WO' : 'RTV', note: 'Quality hold disposition' }, ctx);
          }
        }
      }
      // evening replenishment — continuous review (s, Q) per item, grouped per supplier
      const bySup = {};
      for (const m of purchased) {
        const ip = await S.sellableOnHand(m.id) + (openPOBy[m.id] || 0) - await S.committed(m.id);
        const rop = simRop(m);
        if (ip <= rop) { const q = simQ(m) * Math.max(1, Math.ceil((rop - ip + 1) / simQ(m))); (bySup[m.supId] = bySup[m.supId] || []).push({ id: m.id, qty: q, cost: m.cost }); }
      }
      // leave a handful of items un-ordered in the final week so the low-stock report has work to do
      for (const [sup, ls] of Object.entries(bySup)) {
        const keep = U.daysBetween(date, TODAY) <= 6 ? ls.filter(() => rnd() < 0.35) : ls;
        if (keep.length) await placePO(Number(sup), keep, date);
      }
      // workroom: build kits when finished stock is low
      if (dt.getDay() !== 0) for (const k of kits) {
        const ip = await S.sellableOnHand(k.id) + (wipBy[k.id] || 0) - await S.committed(k.id);
        const rop = Math.ceil(k.monthly / 30 * (k.leadTime + 4)) + 1;
        if (ip <= rop && U.daysBetween(date, TODAY) > 3) await startWorkOrder(k, date, Math.max(2, Math.min(6, simQ(k))));
      }
      await runEvents();
      delete events[date];
    }

    // ---------- forward-looking demo scenario (open orders that drive MRP) ----------
    const mid = (sku) => meta[sku].id;
    const cid = async name => await db.val('SELECT id FROM customers WHERE name=?', [name]);
    // size the project orders off current stock so the MRP always has real component shortages to plan
    const benchOH = await S.sellableOnHand(mid('VH-BEN-1001')), frameOH = await S.sellableOnHand(mid('VH-CMP-001'));
    const winOH = await S.sellableOnHand(mid('VH-WIN-1002')), fabricOH = await S.sellableOnHand(mid('VH-CMP-002'));
    const benchQty = Math.min(28, Math.max(10, benchOH + frameOH + 4));
    const benchNet = benchQty + 1 - benchOH;
    const winQty = Math.min(30, Math.max(8, winOH + Math.ceil(Math.max(0, fabricOH - 2.5 * benchNet) / 6) + 3));
    const futureOrders = [
      ['Emma Whitaker', SHW, [['VH-BEN-1001', 1], ['VH-TXT-907', 2]], 3, 0],
      ['Margaret Lindqvist', SHW, [['VH-KIT-1005', 2]], 6, 2],
      ['Hollis Reed Interiors', SHW, [['VH-BEN-1001', benchQty]], 9, 0],
      ['Parkside Builders — Model Homes', WHS, [['VH-KIT-1004', 14], ['VH-NST-401', 4]], 10, 1],
      ['Alder & Ash Interiors', STU, [['VH-WIN-1002', winQty]], 12, 2],
      ['Sage & Stone Design Co.', STU, [['VH-KIT-1003', 6], ['VH-KIT-1006', 4]], 20, 3],
      ['Lena Marchetti', STU, [['VH-WIN-1002', 2], ['VH-KIT-1003', 1]], 24, 2],
    ];
    for (const [cust, loc, ls, days, who] of futureOrders) {
      const t = tsAt(U.addDays(TODAY, -rint(0, 2)), 11);
      await S.createSalesOrder({ customer_id: await cid(cust), location_id: loc, channel: 'Sales Order', requested_date: onOrAfterBusinessDay(U.addDays(TODAY, days)), lines: ls.map(([s, q]) => ({ item_id: mid(s), qty: q })), payment_method: 'Deposit on file', notes: cust.includes('Hollis') ? 'Deer Valley lodge project — guest-room benches' : cust.includes('Alder') ? 'Heber Valley residence — full-home drapery' : 'Design-project order' }, staffCtx(t < NOW ? t : NOW, who));
    }

    // calibrate stored reorder points from the generated history (a few left stale on purpose for the demo)
    const stale = new Set(['VH-CHR-201', 'VH-RUG-702', 'VH-TXT-907']);
    for (const p of await A.policy()) {
      const rop = stale.has(p.sku) ? Math.max(1, Math.round(p.rop_recommended * 0.55)) : p.rop_recommended;
      await db.run('UPDATE items SET reorder_point=?, safety_stock=?, last_review_date=? WHERE id=?', [rop, p.safety_stock, U.addDays(TODAY, -14), p.id]);
    }
    await db.run("UPDATE items SET lot_size=10 WHERE sku IN ('VH-CMP-002','VH-CMP-005')"); // fabric sold by the 10-yd bolt
    await db.run("UPDATE items SET lot_size=12 WHERE sku='VH-CMP-008'");
    await db.insert('reviews', { date: U.addDays(TODAY, -14), user_id: staffIds[0], notes: 'Bi-weekly periodic review — raised lighting and textile orders ahead of holiday season.', items_reviewed: purchased.length, pos_created: 3, next_review: TODAY });

    // inquiries from the storefront
    await db.insert('inquiries', { date: tsAt(U.addDays(TODAY, -1), 20), item_id: mid('VH-SEC-102'), customer_id: await cid('Avery Thompson'), name: 'Avery Thompson', email: 'avery.t@example.com', message: 'Is the Marlowe sectional available in a left-arm-facing configuration, and could I see the bouclé in person at the Provo showroom?', status: 'Open' });
    await db.insert('inquiries', { date: tsAt(U.addDays(TODAY, -2), 14), item_id: mid('VH-CAB-501'), customer_id: null, name: 'Grace Holloway', email: 'grace.h@example.com', message: 'Does the Beaumont cabinet come with interior lighting installed? We would like two for a dining room.', status: 'Open' });
    await db.insert('inquiries', { date: tsAt(U.addDays(TODAY, -4), 10), item_id: mid('VH-RUG-701'), customer_id: await cid('Camille Beaumont'), name: 'Camille Beaumont', email: 'camille.b@example.com', message: 'Can the Anatolia rug be ordered in 9×12?', status: 'Answered', response: 'Yes — 9×12 is available by special order with a 6-week lead time. We have sent pricing to your email.', responded_by: staffIds[2], responded_at: tsAt(U.addDays(TODAY, -3), 9) });

    // a saved card for the demo customer, and the notification feed for the last few days
    const emma = await cid('Emma Whitaker');
    await db.insert('payment_cards', { customer_id: emma, brand: 'Visa', last4: '4242', exp_month: 8, exp_year: Number(TODAY.slice(0, 4)) + 3, holder: 'Emma Whitaker', token: 'tok_demo_emma_visa', created_at: tsAt(U.addDays(TODAY, -40), 12) });
    await backfillNotifications(TODAY);

    await db.run('DELETE FROM activity WHERE ts < ?', [U.addDays(TODAY, -5)]);
    await S.log({ ts: U.nowTs(), user: { id: null, name: 'System' } }, 'System initialized', `Generated ${dayIdx} days of history from ${START}`);
  });
  db.saveNow();
  return await summary();
}

// Builds the notification feed from what happened in the last few days (so the side panel isn't empty on day one)
async function backfillNotifications(TODAY) {
  const since = U.addDays(TODAY, -3);
  const add = async (ts, n) => db.insert('notifications', { ts, audience: n.audience, customer_id: n.customer_id || null, kind: n.kind, title: n.title, body: n.body || null, link: n.link || null });
  const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const orders = await db.all(`SELECT o.*, c.name AS customer_name, l.name AS location_name FROM sales_orders o JOIN customers c ON c.id=o.customer_id JOIN locations l ON l.id=o.location_id
    WHERE o.channel IN ('Online Pickup','Online Delivery') AND o.order_date >= ? ORDER BY o.order_date`, [since]);
  for (const o of orders) {
    const how = o.fulfillment === 'delivery' ? `Delivery ${day(o.requested_date)}` : `Pickup at ${o.location_name} ${day(o.requested_date)}`;
    await add(o.order_date, { audience: 'staff', kind: 'order', title: `New online order ${o.number}`, body: `${o.customer_name} · $${o.total.toFixed(2)} · ${how}`, link: `#/staff/orders?open=order:${o.id}` });
    await add(o.order_date, { audience: 'customer', customer_id: o.customer_id, kind: 'order', title: `Order ${o.number} confirmed`, body: `${how}.`, link: '#/account' });
    if (o.fulfilled_date) await add(o.fulfilled_date, { audience: 'customer', customer_id: o.customer_id, kind: 'order', title: o.fulfillment === 'delivery' ? `${o.number} is out for delivery` : `${o.number} is ready for pickup`, body: o.fulfillment === 'delivery' ? `Arriving ${day(o.requested_date)}.` : `Waiting for you at ${o.location_name}.`, link: '#/account' });
  }
  const placed = await db.all(`SELECT o.*, l.name AS location_name FROM sales_orders o JOIN customers c ON c.id=o.customer_id JOIN locations l ON l.id=o.location_id
    WHERE o.channel='Sales Order' AND c.kind<>'Walk-in' AND o.order_date >= ? ORDER BY o.order_date`, [since]);
  for (const o of placed) await add(o.order_date, { audience: 'customer', customer_id: o.customer_id, kind: 'order', title: `Order ${o.number} confirmed`, body: `Ready for pickup at ${o.location_name} ${day(o.requested_date)} · $${o.total.toFixed(2)}.`, link: '#/account' });
  for (const q of await db.all("SELECT q.*, i.name AS item_name FROM inquiries q LEFT JOIN items i ON i.id=q.item_id WHERE q.date >= ? ORDER BY q.date", [U.addDays(TODAY, -5)])) {
    await add(q.date, { audience: 'staff', kind: 'inquiry', title: `New inquiry from ${q.name}`, body: `${q.item_name ? q.item_name + ' · ' : ''}${q.message.slice(0, 120)}`, link: '#/staff/inquiries' });
    if (q.response && q.customer_id) await add(q.responded_at, { audience: 'customer', customer_id: q.customer_id, kind: 'inquiry', title: 'A designer answered your question', body: q.response.slice(0, 140), link: '#/account' });
  }
  const low = (await A.policy()).filter(p => p.reorder_now && p.kind !== 'component').slice(0, 3);
  for (const p of low) await add(U.nowTs(), { audience: 'staff', kind: 'low_stock', title: `${p.name} is at its reorder point`, body: `Inventory position ${p.inventory_position} · reorder point ${p.reorder_point}`, link: `#/staff/items?q=${p.sku}` });
}

async function summary() {
  return {
    items: await db.val('SELECT COUNT(*) FROM items'), kits: await db.val('SELECT COUNT(DISTINCT parent_id) FROM boms'),
    locations: await db.val('SELECT COUNT(*) FROM locations'), suppliers: await db.val('SELECT COUNT(*) FROM suppliers'), customers: await db.val('SELECT COUNT(*) FROM customers'),
    sales_orders: await db.val('SELECT COUNT(*) FROM sales_orders'), first_sale: await db.val('SELECT MIN(order_date) FROM sales_orders'),
    purchase_orders: await db.val('SELECT COUNT(*) FROM purchase_orders'), work_orders: await db.val('SELECT COUNT(*) FROM production_orders'),
    returns: await db.val('SELECT COUNT(*) FROM returns'), txns: await db.val('SELECT COUNT(*) FROM inv_txns'),
  };
}

export { seed, summary };
if (process.argv[1] && process.argv[1].endsWith('seed.js')) seed().then(s => { console.log('Seeded Vitality Home database:', s); process.exit(0); }).catch(e => { console.error(e); process.exit(1); });
