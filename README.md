# deed-commerce

The online store for Deed Technologies: tested renewed laptops with their test records shown, new office IT, and IT-service quotes.

It follows **Deed Commerce · Plan and designs v2.1** (29 Nov 2026). The one rule from the plan: **the ERP is the system of record; the store is a shop window with a till.** The store never invents a price, a stock level or a grade. It shows what the ERP says.

```
Shopper ──► deed-commerce (Next.js on Vercel, own Postgres) ◄──► deed-erp (products, stock, money)
            server-to-server HTTPS with a store API key; signed webhooks back
```

## What's here (Phase 1: catalogue live)

| Area | Where | Plan |
| --- | --- | --- |
| Design system: colour, Deed Sans, spacing, buttons, chips, badges, cards, floating nav, motion, reduced-motion/transparency/contrast | `app/globals.css` | §14 |
| Two-row header (logo, search, For business, account, saved, cart; then All categories, the bar departments from the ERP with group panels, and offers), phone menu with departments → groups, `/` search shortcut, footer | `components/SiteChrome.tsx`, `components/HeaderNav.tsx` | A1.1, H1–H4 |
| Homepage: welcome with live deal or in-stock picks, quick picks, category tiles, deal / new / renewed shelves, ways to buy, unit passport | `app/[lang]/page.tsx` | A1.2, A1.3 |
| Department and brand listings with URL filters built from product attributes; no JS needed | `app/[lang]/c/[department]`, `app/[lang]/brands/[brand]`, `components/Listing.tsx` | A1.4, A1.5, A1.11 |
| Renewed unit page: the exact unit, unit passport, upgrades with ready date | `app/[lang]/renewed/[slug]`, `components/Configurator.tsx`, `components/UnitPassport.tsx` | §3, A1.9 |
| New product page: in stock at Deed first, partner option second | `app/[lang]/p/[slug]`, `components/BuyOptions.tsx` | §3, A1.8, A1.8b |
| Deals, search with removable interpretation chips | `app/[lang]/deals`, `app/[lang]/search` | A1.6, A1.12 |
| IT services and business quote requests → ERP CRM (`POST /leads`) | `app/[lang]/services`, `app/[lang]/business`, `app/actions.ts` | §11, §13, A1.14 |
| Help centre, grade guide, not found, ERP-unreachable state | `app/[lang]/help`, `app/not-found.tsx`, `app/[lang]/error.tsx` | A1.19, A1.20 |
| Structured data (Organization, WebSite, Product with delivery rate and returns, shops as local businesses with hours and map pin, breadcrumbs, lists), link previews on every page (product photo when it has one), sitemap with product photos, robots, `/llms.txt` | `lib/structured-data.ts`, `lib/i18n/index.ts` (`pageMeta`), `app/sitemap.ts`, `app/robots.ts`, `app/llms.txt` | §17 |
| Icons drawn once in a cached sprite (`/icons.svg`), so pages carry no icon drawings | `components/Icon.tsx`, `app/icons.svg/route.ts` | §14.4, §17 |
| ERP client, whitelist parsers, signed revalidation webhook | `lib/erp/*`, `app/api/webhooks/erp` | §2, §10, §11 |
| Store database schema (used from Phase 2) | `prisma/schema.prisma` | §12 |

In Phase 1, customers order on **WhatsApp** (with the exact unit and build written out), at the shop, or by quote request. The cart and M-Pesa checkout arrive in Phase 2. Menu items for later phases (Lipa Pole Pole, Trade-in) stay hidden until their pages exist (`STORE_PHASE`, `lib/site.ts`).

## Phase 4: grow (in progress)

| Area | Where | Plan |
| --- | --- | --- |
| Saved items (heart in the header, on cards and product pages) with price-drop alerts by SMS: one SMS per drop, sent on the ERP's `catalog.changed` event and by the daily job | `lib/saved.ts`, `app/[lang]/account/saved`, `components/SaveButton.tsx` | A3.11 |
| Message preferences by topic and channel; order and collection messages locked on; offers only with recorded consent | `lib/messages.ts`, `app/[lang]/account/messages` | A3.11, §20 |
| Compare up to four products, differing rows shaded, "Show differences only"; recently viewed on the empty cart and home (kept in the browser only) | `app/[lang]/compare`, `components/compare/*` | A1.10 |
| Review requests by SMS three days after collection, once per order, respecting preferences | `lib/reviews.ts`, `app/api/cron/daily` | §18.5 |
| Answer pages and buying guides: the answer first, then detail, today's stock and an FAQ; prices, stock and test results read live from the catalogue; Article and FAQPage structured data; in the sitemap and llms.txt. First five: students, business, ThinkPad vs EliteBook, how we test, CCTV cost | `lib/guides/*`, `app/[lang]/guides` | §17, §18.3, §18.5 |
| Google Merchant Center feed: selling and deal prices with dates, availability, condition, brand, delivery; held partner offers and sold units left out; no cost or supplier data | `lib/feeds.ts`, `app/feeds/google-merchant.xml` | §17, §18.4 |
| IndexNow: changed product pages are submitted after each ERP catalogue change (live site only, with `INDEXNOW_KEY`) | `lib/indexnow.ts`, `app/indexnow-key.txt` | §17 |
| Pay later through a licensed partner: offered at checkout only when a partner accepts the basket (the ERP asks the partner); the customer applies on the partner's own page and sees the partner's terms there; the items are held while the partner decides; the deposit the partner sets is paid by M-Pesa from the account's Pay later page and doesn't pay the order; the order is paid, and the goods released, only when the partner's settlement reaches the ERP. Deed never lends and states no credit terms of its own; product pages never show a monthly price | `app/[lang]/account/financing`, `lib/financing.ts`, `lib/erp/financing.ts` | A3.8 |
| Shopping assistant (Ask Deed): describe the need and budget, get real catalogue products with today's prices and stock, compare two side by side, add to the same cart, or hand the conversation to a person as a support request. Claude calls only three read-only tools (catalogue search, product details with price and stock, parts compatibility); the cards on screen are built from the catalogue, not from the model's words; the conversation is signed and kept in the browser; per-visitor message limits; search hands plain-language queries over ("Ask the assistant to refine"). Without `ANTHROPIC_API_KEY`, test sites use a simple sample stand-in | `app/[lang]/ai`, `lib/ai/`, `components/ai/`, `app/api/ai` | A1.7 |
| Parts finder: by machine model (typed or picked) or by part number / FRU; every part in the rules is listed for the model with what the ERP's parts rules say (compatible · 1 free slot, max 48 GB total, works at a lower speed, needs DDR4…), including the ones that don't fit; compatible parts go straight in the cart; the account's devices link to it set to that laptop | `app/[lang]/parts`, `lib/erp/parts.ts` | A1.13 |
| Repairs: a public page with common repairs, prices from and typical times; the account's repairs read live from the ERP, with a quote to approve leading the overview; every ↗ (book, approve, track, warranty certificate) opens the ERP's own page through a short-lived signed link, so the customer isn't asked for their details again. The store never stores a repair | `app/[lang]/repairs`, `app/[lang]/account/repairs`, `app/api/portal`, `lib/erp/repairs.ts` | A1.16, A3.9 |
| Warranty check and repair tracking, public: a serial number shows only the cover (covered, ended or void), the product and the dates, never the buyer, invoice or certificate (`GET /warranties/check`); a job number plus the phone it was booked with shows that repair's steps with dates, the quote and the expected-ready date, and a wrong phone reads like an unknown job (`POST /repairs/track`). Both are rate-limited per visitor (and tracking per job), in English and Kiswahili, and the footer's "Warranty check" and the repairs page's "Track a repair" lead to them | `app/[lang]/warranty`, `app/[lang]/repairs/track`, `components/lookup/*`, `lib/erp/warranty-check.ts`, `lib/rate-limit.ts` | A1.16, A3.5 |
| Support requests: raise one by topic (with an order if it's about one), follow the conversation, reply; the ERP helpdesk routes and answers it, and replies are texted per the customer's preferences | `app/[lang]/account/support`, `lib/support.ts`, `lib/erp/support.ts` | A3.10 |
| Deed Xpress agent application: shop (with an optional location pin and shopfront photo), owner, documents (ID both sides, KRA PIN certificate, business permit; photo or PDF), and a payout number that must be the sign-in number or confirmed by SMS code (§9); the ERP reviews it and the applicant follows each step by SMS and on the page | `app/[lang]/xpress/apply`, `lib/agent-apply.ts`, `lib/erp/agent-applications.ts` | A5.1, A6.4 |
| Kiswahili: the buying journey (home, listings, search, deals, brands, product pages, cart, sign-in, checkout and payment, order and collection pass, help centre, grade guide), the whole account area, Lipa Pole Pole, trade-in, IT services, business, Deed Xpress points, compare, partner reservations and the privacy notice. Plain addresses are English; `/sw/...` is Kiswahili, with `hreflang` both ways and both versions in the sitemap. The header and footer switch remembers the choice (cookie), so plain links then stay in Kiswahili. Error messages from the server are translated too | `app/[lang]`, `proxy.ts`, `lib/i18n/*`, `app/api/lang` | §17, Phase 4 |

The daily job is `GET /api/cron/daily` with `Authorization: Bearer $CRON_SECRET`; schedule it once a day on the host. Register `/feeds/google-merchant.xml` as a scheduled fetch in Merchant Center. New guides are added in `lib/guides/content.tsx` as part of the monthly content calendar; the first five should be reviewed by Deed. On test sites, `/erp-portal/...` stands in for the ERP's repair pages (book, quote, approve and pay), and test-site buttons play the workshop, Deed Support and the Xpress manager; on the live site those pages are the ERP's own and the folder answers 404. Still to come in Phase 4: Kiswahili for the agent app and the buying guides, the AI shopping assistant, and optional pay-later once a licensed partner is chosen.

**Kiswahili.** Interface text lives in `lib/i18n/en.ts` (the source) and `lib/i18n/sw.ts`; the type checker refuses a Kiswahili dictionary with a missing string, and a test checks nothing is left untranslated by accident. Help-centre text is in `lib/i18n/help.ts`; server messages in `lib/i18n/messages.ts` (an unknown message falls back to English). Store pages live under `app/[lang]`; `proxy.ts` serves plain addresses from `/en` (or `/sw` when the shopper chose it), and `/en/...` redirects to the plain address. Page-local text uses `texts({ en, sw })` from `lib/i18n/texts.ts`, which the type checker holds to the same shape in both languages; server actions return their messages through `localize()` in `lib/i18n/messages.ts`. Not yet translated, and kept out of search under `/sw` until they are: the agent app and the buying guides. The business portal (`/b`) stays English. Account pages are translated but never indexed in either language. Test-site controls ("Test site: play the ERP…") stay English. Product names, specs, department names and descriptions come from the ERP and stay English until the ERP sends Kiswahili fields. All Kiswahili text needs a native speaker's review before launch.

## Phase 3: more ways to buy

| Area | Where | Plan |
| --- | --- | --- |
| Partner and vendor-refurbished listings; reserve without paying; partner confirms or declines; pay by the deadline; held offers never orderable | `app/[lang]/reserve`, `app/[lang]/orders/[number]/pay`, `lib/vendor-orders.ts` | §3, §4, A1.8, A2.8 |
| Lipa Pole Pole: landing with planner, new plan (product → amount → terms), plan page read from the ERP, M-Pesa top-ups, price drop lowers the target, rise waits for the customer's choice | `app/[lang]/lipa-pole-pole`, `app/[lang]/account/lipa-pole-pole`, `lib/erp/plans.ts` | §5, A1.18, A3.7 |
| Trade-in: serial lookup or brand and model, condition, 2–4 photos, indicative offer, store credit (+10%) or M-Pesa, inspected offer to accept | `app/[lang]/trade-in`, `app/[lang]/account/trade-ins`, `lib/erp/tradeins.ts` | A1.15 |
| Private photo uploads (trade-ins and fault returns), signed links for ERP staff | `app/api/uploads`, `components/PhotoPicker.tsx`, `lib/uploads.ts` | §13 |
| Business portal at `business.deed.africa` (rewritten to `/b` by `proxy.ts`): organisation sign-up reviewed by Deed, email and password sign-in, authenticator app (TOTP) required for approvers, finance and administrators | `app/b/(auth)`, `app/b/auth-actions.ts`, `lib/business/*` | A1.14, A4.8, §9 |
| Business accounts: sign-up confirmed by an SMS code before anything is created, one account per company KRA PIN (others are told to ask for an invite), Deed's review from the ERP (`company.status_changed`, plus a re-check on portal visits) with a declined screen to correct and resubmit, forgot password by SMS code or an administrator's one-time reset link, My profile and Company pages, and a getting-started list for administrators | `lib/business/signup.ts`, `lib/business/organisation.ts`, `lib/business/passwords.ts`, `app/b/(auth)/register`, `app/b/(auth)/forgot`, `app/b/(auth)/reset`, `app/b/(portal)/profile`, `app/b/(portal)/company` | A1.14, §9 |
| Paying upfront until credit: without a credit line, the final approval places an upfront order and the ERP returns a proforma to pay by M-Pesa paybill or bank (shown on Orders); after the third paid order, finance or an administrator applies for credit from the portal | `lib/business/requests.ts`, `app/b/(portal)/orders`, `app/b/(portal)/credit` | A4.6, /business |
| Purchase requests from the company catalogue at contract prices, with the approval route and credit check shown before submitting; approvals by amount, position and delegate; the final approval places a company-credit order in the ERP | `app/b/(portal)/requests`, `app/b/(portal)/approvals`, `lib/business/requests.ts`, `lib/business/routing.ts` | A4.2, A4.3 |
| Dashboard, quotations and RFQs, orders with LPOs and delivery evidence, statements with pay details, devices with bulk repair, contract catalogue (Deed doesn't see or show company budgets), users and approval rules | `app/b/(portal)/*`, `lib/erp/business.ts` | A4.1, A4.4–A4.9 |

Business portal rules: nobody approves their own request; an approver must have passed the authenticator step in the current session (a password alone can't approve, pay or change users); a deactivated user's pending approvals move to their delegate; five wrong passwords lock the account for 15 minutes; authenticator secrets are encrypted at rest (`BUSINESS_MFA_KEY`). Invites are links the administrator shares until an email provider is chosen.

| Area | Where | Plan |
| --- | --- | --- |
| Card payments through the provider's hosted page; card again or M-Pesa after a decline; refunds worded "back to your card" | `lib/orders.ts`, `components/checkout/*`, `app/[lang]/checkout/card-test` (test sites only) | §6, A2.4 |
| Verified-buyer reviews: only after hand-over, one per line, moderated in the ERP, ratings worked out only from published reviews (renewed units pooled per model) | `lib/reviews.ts`, `app/[lang]/account/reviews`, `components/reviews`, `app/api/erp/reviews` | §12, §17 |
| Exchange a device within 14 days: swap this, for this, difference shown first; states mirror the ERP client exchange | `lib/exchanges.ts`, `lib/erp/exchanges.ts`, `app/[lang]/account/exchange` | A3.12 |
| Agent app: Sell (catalogue with commission, cart, payment link by SMS), leads, earnings (pending → due → paid), Academy with required courses that unlock Sell, More | `app/[lang]/xpress/app/*`, `app/[lang]/xpress/pay/[token]`, `lib/agent-app.ts`, `lib/academy.ts` | A5.3, A5.6–A5.9 |

Agent rules: the customer always pays Deed (link → normal checkout); an agent can't send a link to their own number; commission is pending until hand-over and the 7-day return window, a return cancels it, and payouts are weekly less 5% withholding tax. Academy course text restates only rules already in the plan and the grade guide; Deed should review it. Merchandise orders (A5.9) are not built yet.

## Phase 2: buy online

Customers sign in with their phone, pay by M-Pesa and collect or get delivery (§18.3). Built so far:

| Area | Where | Plan |
| --- | --- | --- |
| Sign in with a phone code: hashed 6-digit codes, 10-minute expiry, 5 tries, limits per phone and IP; sessions; recycled-number check | `app/[lang]/sign-in`, `lib/auth/*`, `app/[lang]/account/verify` | A2.1, §9, §12 |
| Cart: guest cart by cookie merged on sign-in, quick add with the travel motion, upgrades, quantities, cart count in the nav | `app/[lang]/cart`, `lib/cart.ts`, `components/QuickAdd.tsx` | A2.2, A2.3, §14.5 |
| Cart summary: pick up (free) or delivery (fee from `DELIVERY_FEE_NAIROBI`) with the total following the choice, and how to pay (M-Pesa, card, Financing); both carry into checkout as `?get=&pay=`, through sign-in, with no client code. Card shows "Coming soon" on the real ERP until `CARD_PROVIDER_HOSTS` is set; Financing until `FINANCING_PARTNER_HOSTS` lists a signed-up partner | `app/[lang]/cart/page.tsx`, `lib/erp/commerce.ts` (`cardSwitchedOn`), `lib/erp/financing.ts` (`financingSwitchedOn`) | A2.2, A2.4 |
| Checkout: your details; a Deed shop, a Deed Xpress point picked from a list (searchable past four points) or Nairobi delivery (rider contact, building, landmark, instructions); someone else collecting (name as on their ID and phone, texted the code); personal or business (KRA PIN) receipt; M-Pesa | `app/[lang]/checkout`, `components/checkout/CheckoutForm.tsx` | A2.4, A2.5 |
| Guest checkout: pay by M-Pesa without signing in. The prompt goes to the number typed, which proves it; the order is kept under the customer with that phone (found or created, never changed) and opened only from the browser that placed it (signed cookie) or the signed link texted after payment. Card and financing need a sign-in; two waiting guest payments per number at most | `lib/guest-checkout.ts`, `app/[lang]/checkout/actions.ts` | A2.4 |
| Payment: ERP hold re-prices, ERP order with idempotency key, STK prompt, 10-minute hold timer, one resend (+5 min), declined / expired / booked outcomes | `lib/orders.ts`, `lib/erp/commerce.ts`, `components/checkout/PaymentStatus.tsx` | §4, §5, §6, A2.6 |
| Order tracking and collection pass with code and QR | `app/[lang]/orders/[number]` | A2.7 |
| Account overview and orders | `app/[lang]/account` | A3.1, A3.2 |
| Payment, order, refund and return webhooks, applied once | `app/api/webhooks/erp` | §11, §12 |
| Per-line returns with the §8 rules, refund approval threshold, return status | `app/[lang]/account/returns`, `lib/return-rules.ts`, `lib/returns.ts` | A3.3, §6, §8 |
| Devices, warranty centre (cover starts on collection), billing with invoices and credit notes | `app/[lang]/account/devices`, `app/[lang]/account/warranty`, `app/[lang]/account/billing` | A3.4–A3.6 |
| Deed Xpress points with open-now filters, map and agent recruitment | `app/[lang]/xpress` | A1.17 |
| Agent app: home, scan parcels in (camera or typed), hand-over with the customer's code, 5 tries then a 15-minute lock, every attempt logged; customer can request a new code | `app/[lang]/xpress/app`, `lib/agents.ts` | A5.2, A5.4, A5.5, §9 |

Phase 2 is feature-complete on the sample catalogue. Before it can go live it needs the ERP endpoints in `docs/erp-api-contract.md`, an SMS provider (`lib/sms.ts`), the M-Pesa B2C shortcode for refunds (§19), and delivery zones confirmed.

On the sample catalogue the agent number is 0700 000 901.

On the sample catalogue the payment, order and return screens have test-only buttons that play the customer's phone (enter PIN, cancel, let it time out), and the order page has one that moves the order to its next step, as the ERP's events would. They never appear in production.

## Running it

```bash
npm install
cp .env.example .env.local
npx prisma migrate dev   # needs Postgres at DATABASE_URL
npm run dev
```

On the sample catalogue, sign-in codes are shown on the code screen because no SMS provider is set.

With no `ERP_BASE_URL` the store runs on a **sample catalogue** (`lib/erp/mock-data.ts`) and shows a "Sample catalogue" strip on every page. The sample is refused when `SITE_ENV=production`.

To use the real ERP, set `ERP_BASE_URL`, `ERP_API_KEY` (ERP → Settings → Partner API, with Online store ticked) and `ERP_WEBHOOK_SECRET`. Start with the test ERP: [docs/linking-the-erp.md](docs/linking-the-erp.md) says what the link covers today and the steps.

The shopping assistant (`/ai`) answers with Claude when `ANTHROPIC_API_KEY` is set (model `claude-opus-5-5` unless `AI_MODEL` says otherwise, low effort for quick replies, server-side fallback on a declined request). Without a key, test sites use a sample stand-in that runs the same catalogue search, and the live site offers search and a person instead.

| Command | What it does |
| --- | --- |
| `npm run dev` | Local development |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | Route types + TypeScript |
| `npm test` | Unit tests (parsers, webhook signatures, phone numbers, availability, search, lead validation) |
| `npm run db:validate` | Check the Prisma schema (needs `DATABASE_URL`) |

## Rules the code enforces

- **No Internal or Restricted data (§10).** Every ERP response goes through `lib/erp/parse.ts`, which copies only named public fields. Cost, margin, supplier and full serials can't reach a page, `llms.txt` or structured data even if the ERP sent them. A serial that isn't masked is rejected. Tests cover this.
- **Prices and stock come from the ERP (§1, §4).** Campaign prices apply only between their dates; a held vendor offer shows "Unavailable to order"; supplier stock is never called "In stock".
- **Fresh prices.** Pages are pre-built and cached; the ERP isn't called per visit. A signed `catalog.changed` or `menu.changed` webhook expires the cache immediately (`revalidateTag(..., { expire: 0 })`), with an hourly safety net.
- **Staging stays out of search engines (§19).** Anything but `SITE_ENV=production` sends `noindex` and a blocking `robots.txt`.
- **Speed budget (§17).** JavaScript on first load stays at or under 120 KB (brotli) on every page; `npm run budget` checks a running build (`BASE=… npm run budget` for staging) and fails above it. Today the worst page is 118 KB, of which the Next.js and React runtime is 108 KB, so new interactive features need care: render on the server, keep client components small, and prefer native HTML (the header's menus are `<details>` and a popover; only the session, tab bar and a few effects are client code, in `components/header/islands.tsx`). Production builds use webpack (`next build --webpack`), which puts `next/link` in the shared runtime; Turbopack builds are about 5 KB larger. Images go through `getImageProps` (`lib/image.ts`), not `<Image>`, which would add ~5 KB of client code. On a throttled phone (4G, 4× CPU) pages paint in under 0.9 s with layout shift under 0.01; a metric-matched fallback font keeps text still while Source Sans 3 downloads.
- **Design values (§14).** Sizes, weights, corners, icons and buttons come from the tokens at the top of `app/globals.css`: text `--text-xs` to `--text-4xl` (12/14/16/18/22/28/36/48 px, in rem so a larger-text setting applies, nothing under 12 px), weights 400/600/700, corners `--radius-sm/btn/card/pill` (8/12/16/pill), icons `--icon-sm/md/lg` (16/20/24), buttons `--btn-sm/md/lg` (36/44/52). One navy for text and buttons; the logo cyan for fills, `--cyan-text` (#006E9C, 5.7:1) for cyan text. Use the tokens, not new values. Nothing moves by itself: the home banner and shelves change only when swiped or tapped. Styles only the business portal, the agent app or the shopping assistant use live in their own CSS file beside those pages.
- **Fonts and icons (§14).** Deed Sans is the self-hosted Source Sans 3 Latin subset (29 KB) on every device. Font Awesome 6 Free icons are rendered as inline SVG on the server, so no icon script reaches the browser.

## Before this can go live

See `docs/erp-api-contract.md` for the API shapes this store assumes; they need checking against deed-erp. Also:

- **Content to supply:** product photos (the ERP has none in the sample; an icon stands in rather than borrowing another listing's photo), the Grade C definition for the grade guide, IT-services copy, the full privacy policy after ODPC registration, and the lawyer's review of the return policy (§8).
- **Kiswahili review:** a native speaker checks `lib/i18n/sw.ts`, `lib/i18n/help.ts`, `lib/i18n/messages.ts` and the `sw` half of each `texts({ en, sw })` block, alongside the lawyer's review of the return terms and the privacy notice (`app/[lang]/privacy`), which now describes accounts, orders, payments and uploads.
- **Real contact details:** `STORE_WHATSAPP`, `STORE_PHONE_DISPLAY`, `STORE_EMAIL`; the sample locations are placeholders.

### Contact sync operations

Apply the Prisma migrations before starting this release. The PostgreSQL trigger queues profile edits even if the response hook never runs. A schema push alone omits the trigger. Keep the daily cron enabled for retries. Existing IDs start as linked, which means a historical link exists without a new acknowledgement. Pending counts include incomplete profiles. The queue lists up to 100 eligible profiles and history shows the latest 30 attempts. Review identity conflicts in the ERP before changing any links.

Set a separate random CONTACT_OPS_SECRET (at least 32 characters) in the server and operator environments. Set STORE_ORIGIN to the trusted HTTPS storefront origin on the operator machine. Run `node scripts/contact-ops.mjs` to inspect results or `node scripts/contact-ops.mjs retry CUSTOMER_ID` for one failed or pending account. Never put the key in the URL. The endpoint is disabled without a key.

The test ERP may require a separate web login even when commerce API calls succeed. For test-erp.deed.co.ke the store checks the unsigned origin before redirecting. Set ERP_PORTAL_CHECK=1 for other gated hosts. A blocked new booking offers verified customers a support request. An appointment still needs staff confirmation. Confirm the deployed ERP revision and look up both test records in Contacts and Business accounts before release.
