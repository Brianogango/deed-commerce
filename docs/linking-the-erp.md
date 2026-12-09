# Linking the store to the Deed ERP

The store reads the ERP's commerce API (`/api/public/v1/commerce/*`) with the
store's Partner API key. Start with the **test ERP** (`test-erp.deed.co.ke`,
see the ERP's `docs/TEST_ERP.md`); move to the live ERP only when ordering
online works end to end on test.

## What the link covers today

| | ERP today | Store |
|---|---|---|
| Shop menu (departments, groups, header bar) | `GET /menu` | Reads it |
| Products and product pages | `GET /products` (paged), `GET /products/{id}` with each tested unit | One listing per **tested** refurbished unit (grade, battery and storage health, battery cycles, checks, cosmetic notes, the technician's first name); new products with stock per collection point |
| Campaign deal prices | Each product's `dealPrice` and `campaign`; each unit's own `dealPrice` | Shows the deal against the normal price; holds charge the deal |
| Campaign posters | `GET /campaigns` (made in E-commerce → Promotions → Posters): a poster per product on offer, and the banner posters | Product posters (like the shop's Facebook posts) each fill a slide of the home page hero, which moves on by itself every 6 seconds, and show in a row on the deals page; each opens that product's offer; the banner poster on the home slideshow (phone picture on narrow screens), or the text banner when there is none |
| Promo codes | `POST /promo-codes/check`; `promoCode` on `POST /holds` | Client in `lib/erp/promotions.ts`; the hold sends the code. Cart "Apply" box still to build |
| Deed Care+ | Plans per unit on `GET /products/{id}`; `careId` on hold lines; `GET /warranties`, `POST /warranties/{id}/extensions` after the sale | Plans show as the "Deed Care+" choice on the unit; the hold sends `careId` and folds the ERP's Care+ line into the laptop's line. Buying an extension later: client ready, account page still to build |
| Supplier (vendor) offers | `sourcing: "vendor"` and `vendorOption` on a product; confirm-then-pay `POST /orders` | Listed as ordered from a supplier; the customer pays once Deed confirms |
| Collection points | `GET /locations` | Reads them; `STORE_LOCATIONS` is only a fallback for an older ERP |
| Holds, orders, M-Pesa, payment status | `POST/DELETE /holds`, `POST /orders`, `POST /payments/mpesa`, `GET /payments/{ref}` | Set `STORE_PHASE=2` once the test ERP's M-Pesa works (`3` also turns on supplier items, Lipa Pole Pole and trade-in) |
| Webhooks | Signed events to `{SITE_URL}/api/webhooks/erp`: `catalog.changed`, `menu.changed` (menu, collection points, campaign banners), payments, orders, returns, exchanges, repairs, tickets, agent applications | Expire cached pages within seconds and apply order and payment changes |
| Returns, exchanges, trade-ins, Lipa Pole Pole, repairs, support, Deed Xpress agents | Served | Use them |
| Business portal, pay later, parts finder, `review.moderated` | not served yet | Pages that need them say the service isn't available |

Refurbished units **without a finished bench test** (no grade, battery or storage
health) are not listed: the store only sells renewed laptops with their evidence.
Finish the unit's test in the ERP (Inventory → unit tests) and it appears.
Refurbished products that aren't serial-tracked are not listed either (there is no
unit to show).

## 1. On the server: finish the test ERP (once)

From the ERP's `docs/TEST_ERP.md`: step 8 (web address and site password) and
step 9 (copy the catalogue). The store reaches `/api/public/` without the site
password; it uses its own key.

## 2. In the test ERP: the store's key and menu

1. Settings → Partner API → new key, name it after where the store runs
   (for example `Store on my laptop`), tick **Online store**. Copy the key: it's shown once.
2. Settings → Online store: departments, their short header names, how many show
   in the bar. Save.

Check the key from a terminal (paste the key in place of `PASTE-KEY`):

```bash
curl -sS https://test-erp.deed.co.ke/api/public/v1/commerce/menu -H "Authorization: Bearer PASTE-KEY" | head -c 300
```

`{"departments":[…` means it works. `401`: key wrong or revoked. `403`: Online store not ticked.

## 3. The store's settings

In `.env.local` (on your computer) or the host's environment settings:

```
SITE_ENV=staging
ERP_BASE_URL=https://test-erp.deed.co.ke
ERP_API_KEY=PASTE-KEY
# 1: catalogue only, customers order on WhatsApp. 2: online ordering and M-Pesa through the ERP.
# 3: also supplier items, Lipa Pole Pole and trade-in.
STORE_PHASE=1
# Optional: only for an ERP too old to serve /locations.
STORE_LOCATIONS={"shop":{"address":"…","town":"Nairobi","lat":-1.28,"lng":36.82,"hours":[{"days":"Mon–Sat","hours":"8:30–18:30"}]}}
```

Then rebuild and start the store (`npm run build && npm start`, or restart `npm run dev`).
The "Sample catalogue" strip disappears and the menu, departments and product
pages show the test ERP's catalogue. Never paste the key into chat or Git.

## Going back to the sample catalogue

Empty `ERP_BASE_URL` and restart.
