# Linking the store to the Deed ERP

The store reads the ERP's commerce API (`/api/public/v1/commerce/*`) with the
store's Partner API key. Start with the **test ERP** (`test-erp.deed.co.ke`,
see the ERP's `docs/TEST_ERP.md`); move to the live ERP only when ordering
online works end to end on test.

## What the link covers today

| | ERP today | Store |
|---|---|---|
| Shop menu (departments, groups, header bar) | `GET /menu` | Reads it |
| Products and product pages | `GET /products` (paged), `GET /products/{id}` with each tested unit | Reads them: one listing per **tested** refurbished unit (grade, battery and storage health, checks, cosmetic notes); new products with stock at the shop and the warehouse |
| Collection points | not served yet | Uses the ERP's two points (shop, warehouse); address, map pin and hours from `STORE_LOCATIONS` |
| Holds, orders, M-Pesa, payment status | not served yet | Keep `STORE_PHASE=1`: customers order on WhatsApp, as in Phase 1 |
| Webhooks (price, stock, order changes) | not sent yet | Pages refresh from the ERP at most hourly; a page refresh on a local store fetches the latest |
| Returns, trade-ins, Lipa Pole Pole, repairs, support, business portal, pay later | not served yet | Pages that need them say the service isn't available |

Refurbished units **without a finished bench test** (no grade, battery or storage
health) are not listed: the store only sells renewed laptops with their evidence.
Finish the unit's test in the ERP (Inventory → unit tests) and it appears.
Refurbished products that aren't serial-tracked are not listed either (there is no
unit to show).

On 9 December 2026 the test ERP sent 387 in-stock refurbished units, every one
with `grade`, `batteryHealth`, `storageHealth`, `checks` and `testedAt` empty,
so no renewed laptop is listed yet. If a unit has a finished test in the ERP
but comes through empty, the ERP's `GET /products/{id}` isn't reading the test.

Vendor offers (partner items, vendor-refurbished) are set up in
[vendor-offers.md](vendor-offers.md).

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
# Catalogue only until the ERP serves holds, orders and payments: customers order on WhatsApp.
STORE_PHASE=1
# Optional: the collection points' details until the ERP serves /locations.
STORE_LOCATIONS={"shop":{"address":"…","town":"Nairobi","lat":-1.28,"lng":36.82,"hours":[{"days":"Mon–Sat","hours":"8:30–18:30"}]}}
```

Then rebuild and start the store (`npm run build && npm start`, or restart `npm run dev`).
The "Sample catalogue" strip disappears and the menu, departments and product
pages show the test ERP's catalogue. Never paste the key into chat or Git.

## Going back to the sample catalogue

Empty `ERP_BASE_URL` and restart.

## Moving the shop to the live ERP

On the server, `bash scripts/use-live-erp.sh` checks everything and changes nothing; `--go` switches,
`--payments-on` opens the cart and checkout once the live ERP has live M-Pesa keys, `--back` returns to
the settings, database and build from before the last change. The shop gets a new empty database, because
its accounts and orders point at records of the test ERP.
