# Vitality Home: Mini-ERP & Storefront

Vitality Home is the furnishings storefront of a full-service interior design firm. It runs three Utah locations, a non-sellable quality-hold area, and an in-house workroom.

This one system covers the customer storefront and the staff ERP: point of sale, sales orders, returns and exchanges, inventory, barcodes, purchasing, supplier scorecards, production, MRP, ROP/EOQ/periodic review, finance, and reports. Its wow factor is the customer experience: a room floor-plan planner on every product, pickup or delivery checkout, saved cards, live notifications, seven languages and an installable phone app (see *Customer experience features* below).

---

## Live version (Supabase + GitHub Pages)
**Open it:** <https://vitaliyzhogan.github.io/vitality-home-erp/>. Demo associate and customer logins are on the sign-in page; managers use their own accounts.

| Piece | What it does | What we used |
|---|---|---|
| Frontend | The pages you click on (storefront, POS, inventory, MRP, reports) | Plain HTML + JavaScript, written with Claude Code |
| Database | Stores the shared data and logins, so every user sees the same thing | Supabase Postgres |
| Hosting | Puts the frontend on the internet at a shareable link | GitHub Pages (this repo's `docs/` folder) |
| Code writer | Writes the files above | Claude Code (Anthropic) |

- **Website:** GitHub Pages serves the `docs/` folder (`https://vitaliyzhogan.github.io/vitality-home-erp/`). `docs/config.js` points it at Supabase.
- **API:** Supabase Edge Function `api` (`supabase/functions/api/index.ts`). It loads `dist/api-bundle.cjs` (built from `server/` with esbuild) from a pinned commit of this repo.
- **Database:** Supabase Postgres. `dist/sql/` holds the schema (with Row Level Security on every table) and the simulated history.
- **Live updates:** Supabase Realtime (channel `vh-live`).
- **Product photos:** Supabase Storage (bucket `uploads`).
- **Rebuild after code changes:**
  - `npx esbuild server/edge-entry.js --bundle --format=cjs --platform=node --external:express --external:postgres --outfile=dist/api-bundle.cjs`
  - `node scripts/build-site.mjs <supabase-url> <publishable-key>` (writes `site/`; copy it to `docs/`)
- **Test the Postgres path locally:** `VH_TEST_DATABASE_URL=postgresql://… npm test`

## Customer experience features
- **Pickup or delivery:** pick up at any showroom, or get free delivery along the Wasatch Front from the Lindon distribution center.
- **Card payments:** pay by card at checkout, or pay at pickup. Customers can save cards under *My Account → Payment methods*.
  - The full card number and security code are validated in the browser and never sent to the server. Only the card type, last 4 digits, expiry and a token are stored.
  - Cancelling a paid order refunds the card. This is a demo; no real charge is made.
  - **Demo card:** `4242 4242 4242 4242`, any future expiry, CVC `123`. Every card form has a **Use demo card** button that fills it in. `4000 0000 0000 0002` is declined on purpose, to show the error.
- **Custom discounts (POS and sales orders):** besides the 5/10/15% buttons and per-line discounts, **Custom** takes any percentage or dollar amount off the whole sale, with a reason (price match, floor model, …) saved on the order and printed on the receipt. A dollar discount is spread across the lines, so returns refund the right amount.
- **Receipts:** printed from the POS, from any order, and by customers from *My Account → Receipt*. Receipts are in the chosen language. **PDF** saves or shares a receipt; on an iPhone/iPad home-screen app (where the browser's print command doesn't work) **Print** opens the share sheet with the PDF, which has *Print*.
- **Closed days are blocked:** Saturdays, Sundays and company holidays are greyed out in every pickup and delivery calendar.
  - Holidays: US federal holidays plus Utah's Pioneer Day, the day after Thanksgiving, Christmas Eve and New Year's Eve.
  - The server rejects closed days too (`public/js/calendar.js` is shared by both).
- **Shop filters:** sort by best sellers (from 90 days of sales), price (low→high or high→low), or name A–Z / Z–A, and filter by location.
- **See it in your room:** on product pages, enter a room type and size to get a to-scale floor plan.
  - The piece is placed automatically and checked against design clearances: walkways, bed sides, dining-chair pull-out, door swing, rug borders.
  - You can drag or rotate it, and the fit check updates.
- **Notifications:** a bell with an unread count opens a side panel.
  - Staff see new online orders, cancellations, inquiries and low stock.
  - Customers see order confirmations, ready-for-pickup / out-for-delivery updates and designer replies. Read state is per user.
- **Seven languages:** English, Mandarin Chinese, Japanese, Korean, Spanish, Russian and German, chosen with the globe icon.
  - Translations live in `i18n/*.tsv`, one row per phrase. Run `node scripts/build-i18n.mjs` after editing them.
  - Product names, SKUs and people's names stay as they are.
  - Every screen was checked in all seven languages at desktop, tablet and phone widths so that no text spills out of or gets cut off by its button, badge, card or panel; long words wrap (and hyphenate) instead.
- **Phone-friendly:** every storefront and ERP screen works at phone width. Wide tables scroll inside their own box.

## 1 · Start it locally (about 2 minutes)

1. Install **Node.js 18 or newer** (LTS) from <https://nodejs.org>. You only need to do this once.
2. Unzip this folder.
3. Start the app:
   - **Mac:** double-click **`Start Vitality Home (Mac).command`**. If macOS blocks it, right-click it and choose **Open**.
   - **Windows:** double-click **`Start Vitality Home (Windows).bat`**. If the firewall asks, click **Allow**.
   - **Any computer, from a terminal:** `npm start`
4. Open **<http://localhost:3000>**.

Dependencies are already bundled, so you don't need `npm install` or an internet connection.

**First launch:** the system creates its local database, `data/vitality.db` (SQLite). It fills that database by simulating **about 6 months of operations that end today**. This takes about 5 seconds.

### Sign in (one-click buttons are on the Sign In page)
**Managers** (everything, incl. dashboard, finance, settings) sign in with their own accounts; there is no shared demo manager login. On the live site, Bannon and Bridger are the managers. On a brand-new local copy, the Sign In page offers **Create the manager account** until the first manager exists; after that, managers add staff under **Settings → Users**. Regenerating the demo data keeps these real staff accounts.

Demo logins for trying things out:

| Role | Email | Password |
|---|---|---|
| Associate (selling, inventory, purchasing, production, planning) | associate@vitalityhome.com | vitality |
| Associate (warehouse) | warehouse@vitalityhome.com | vitality |
| Customer | emma.whitaker@example.com | welcome |

### Phones and other teammates' laptops
When the server starts, it prints addresses such as `http://192.168.1.23:3000`. Any device on the **same Wi-Fi** can open that address.

- **Phone camera scanning** needs a secure page. Open the **`https://…:3443`** address and accept the certificate warning once.
- **Campus Wi-Fi often blocks device-to-device traffic.** For the demo, turn on a phone hotspot and connect the laptop and phones to it.
- Every change shows up on everyone's screen right away. You'll see a toast such as *"Riley Chen updated orders · POS-10812"*.

### Reset the data
Use **Settings → Regenerate demo data**, or run `npm run reset`. Either one rebuilds the 6-month history so it ends today.

Item barcodes stay the same after a reset, so labels you've already printed keep working.

---

## 2 · Barcodes
- Each item has a **UPC-A barcode**.
- To add a product, go to **Inventory** or **Items & Barcodes → Add product**. Leave SKU and barcode blank to have them generated, or type your own; you can also enter opening stock. **Edit** on any item changes its name, SKU or barcode later, and its history stays attached.
- Shoppers can scan a showroom tag from **Shop → Scan** (camera, photo, or typed code) to jump to that product.
- To print labels, go to **Items & Barcodes → Print labels** (pick items, or leave all selected). `Vitality-Home-Barcode-Labels.pdf` is also included, ready to print. **Bring printed labels to the demo.**
- Ways to scan:
  - **USB or Bluetooth scanner:** just scan. Scans are captured anywhere in the app.
  - **Phone or webcam:** use the scan button (top bar, POS, receiving).
  - **Image upload:** take or choose a photo in the scanner window.
- **Scan to add:** Point of Sale.
- **Scan to receive, count or adjust:**
  - **Inventory → Scan station** (cycle count, damage, transfer, or receive against a PO)
  - **PO → Receive**

## 3 · Verify it yourself
```
npm test
```
This starts a fresh copy of the system on a temporary database and runs **142 end-to-end checks** through the real API. It covers every required capability, including the math:
- WAC
- ROP = d·L + z·σ·√L
- EOQ = √(2DS/H)
- MRP grid identities
- BOM explosion
- Lead-time offsetting
- Turnover
- P&L
- Live multi-user push

---

## 4 · Where each required capability lives (demo map)
| Capability | Screen | One-line ERP concept to say out loud |
|---|---|---|
| Point of Sale | Point of Sale | A sale posts a ledger entry (−qty at weighted-average cost), which creates revenue and COGS on the P&L |
| Inventory Mgmt | Inventory (On hand · Scan station · Quality hold · Ledger) | Perpetual inventory by location. Every change has a reason code. Inventory position = on hand + on order − committed |
| Barcodes | Items & Barcodes, POS, Scan station | Capturing data at the source prevents keying errors |
| Sales Orders | Sales Orders (+ Backorders tab) | Order Placed → Fulfilled → Closed / Cancelled. A shortfall becomes a backorder with an estimated date from open POs or lead time |
| Returns & Exchanges | Returns & Exchanges (scan the receipt barcode) | Contra-revenue. COGS goes back to inventory. QF- reason codes route items to Quality Hold |
| Production Orders | Production (+ Production & quality report) | Issue components per BOM. Receive finished goods at rolled-up cost. Scrap and rework need reason codes. Reports FPY, scrap rate, rework rate, cycle time, on-time %, and throughput |
| Purchasing & Suppliers | Purchasing; Suppliers & Scorecards; Inventory Policy | Expected date = order date + quoted lead time. Actual receipts are measured against it. Scorecards are computed from PO history. Reorder points, EOQ and periodic review use editable costs |
| MRP | MRP | Confirmed sales orders × BOM − on hand − open POs, then lot sizing, then offset by lead time. Each grid shows LT and Q in its header. Late releases are flagged so you can expedite |
| Financial Reporting | Finance | Accrual P&L, weighted-average inventory valuation (reconciles to the ledger), turnover, days on hand, GMROI |
| Reporting | Reports | Sales by day, week or month; top sellers; low stock with suggested quantity and order-by date; inventory by location; supplier performance; returns by reason |
| Customer-Facing ERP | Storefront (sign in as Emma) | Availability by location, pickup orders, order status, cancel, inquiries |
| Multi-user | Any two devices | One database, with live push to every signed-in user |
| **Wow** | Customer experience + Manager Dashboard recommendations | Room floor-plan planner on each product, pickup or delivery checkout on open business days, saved cards, live notifications, 7 languages, installable phone app. The dashboard tells managers what to reorder, expedite, re-tune, or which suppliers to replace |

**"Change an input and re-show it" ideas:**
- In **Inventory Policy**, change the ordering cost S or the service level. EOQ, ROP and order-up-to levels recalculate.
- On a supplier, change the quoted lead time. The scorecard and MRP order-by dates move.
- Ring up a POS sale. Finance (P&L, valuation, turnover) changes immediately.
- Add a sales order for a kit. The MRP grid picks it up.

**Suggested split for 4 presenters:**
1. Storefront and POS with a barcode scan, then the returns/exchange flow.
2. Inventory (transfer, cycle count, quality hold) and purchasing (receive by scan, supplier scorecards).
3. Production order, MRP grid, and the ROP/EOQ policy.
4. Finance and reports, then the wow factor: the room planner, checkout and notifications on the storefront.

---

## 5 · How it's built (also documented in-app under *System Guide*)
- **AI coding tool:** Claude Code (Anthropic). It generated the code and the data simulation. The team verified every module against the rubric (see `npm test`).
- **Database:** Supabase Postgres on the live site. The offline copy uses SQLite in `data/vitality.db` through sql.js (WebAssembly), with the same schema, so it needs no install.
- **Server:** Node.js and Express. On the live site the same code runs as a Supabase Edge Function and live updates use Supabase Realtime. Run locally, it serves HTTP on port 3000 and HTTPS on port 3443 (for phone cameras), and live updates use Server-Sent Events.
- **Front end:** a vanilla JavaScript single-page app with responsive layouts for desktop and phone.
  - Charts: Chart.js
  - Barcode scanning: html5-qrcode (ZXing) plus the browser BarcodeDetector
  - Labels: JsBarcode
  - Fonts: Cormorant Garamond and Jost (bundled)
- **Starting data:** a day-by-day simulation run through the same business logic the app uses. It includes:
  - seasonality, with Sundays closed
  - a different reliability profile for each supplier (on-time %, lateness, short-ships)
  - workroom scrap and rework
  - returns
  - weekly cycle counts
  - monthly operating expenses

```
server/      db.js (schema) · services.js (transactions) · analytics.js (policy, MRP, finance, scorecards) · seed.js (simulation) · server.js (API)
public/      index.html · css/app.css · js/ (core, store, staff/*) · vendor/ · fonts/
tests/run-tests.js   142 end-to-end checks
```
