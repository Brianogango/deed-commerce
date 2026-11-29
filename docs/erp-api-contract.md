# ERP commerce API: what the store expects

The plan (§11) lists the endpoints and events but not their payloads. These are the shapes `lib/erp/client.ts` and `lib/erp/parse.ts` assume. **Check each against deed-erp before connecting**; where the ERP differs, change the parser, not the pages.

Base: `{ERP_BASE_URL}/api/public/v1/commerce` · Auth: `Authorization: Bearer {ERP_API_KEY}`

## GET /products

Either a bare list or `{ "data": [...], "next_cursor": "..." }`. The store follows `?cursor=` until there is none.

Each product (fields the store doesn't list are ignored):

| Field | Type | Notes |
| --- | --- | --- |
| `id`, `slug`, `name`, `brand`, `brandSlug` | string | |
| `mode` | `deed_renewed` · `new_stocked` · `new_vendor` · `vendor_refurbished` | §3 |
| `departmentSlug`, `categorySlug`, `categoryName` | string | Match the Shop menu |
| `description`, `seoTitle`, `seoDescription` | string | ERP product form |
| `keySpecs` | string[] | 2–3 facts for cards |
| `attributes` | `{ [name]: string }` | Drive listing filters, e.g. `processor`, `print type` |
| `specs` | `{ label, value }[]` | |
| `inTheBox` | `{ title, detail }[]` | |
| `price` | number, KES, VAT incl. | Must be > 0 |
| `campaign` | `{ campaignId, campaignName, dealPrice, referencePrice, startsAt, endsAt }` | Optional |
| `stock` | `{ locationId, locationName, quantity }[]` | New, stocked items |
| `unit` | see below | Required for `deed_renewed`, forbidden otherwise |
| `vendorOption` | `{ price, leadTimeDaysMin, leadTimeDaysMax, warranty, orderable }` | `orderable: false` while the offer is held |
| `warranty` | `{ months, provider: deed·manufacturer·vendor, providerName?, terms? }` | |
| `images` | `{ url, alt, width, height }[]` | Add the image host to `ERP_IMAGE_BASE_URL` if it isn't the ERP host |
| `rating` | `{ average, count }` | Verified reviews only; hidden when `count` is 0 |
| `worksWith` | product ids | Compatibility rules |
| `updatedAt` | ISO date | Used in the sitemap |

`unit` (one exact renewed laptop):

```json
{
  "unitId": "…", "locationId": "…", "locationName": "…", "available": true, "upgradeReadyDays": 1,
  "passport": { "serialMasked": "••7F2", "grade": "A", "testedAt": "…", "technician": "T. Mwangi",
                "batteryHealthPct": 91, "batteryRuntimeMinutes": 290, "storageHealthPct": 98,
                "cosmeticNotes": "…", "checks": [{ "name": "Keyboard", "passed": true }] },
  "upgrades": [{ "id": "memory", "label": "Memory",
                 "options": [{ "id": "mem-32", "label": "32 GB", "priceDelta": 6500, "included": false }] }]
}
```

The masked serial may show at most 4 characters. Exactly one option per upgrade group is `included`.

## GET /products/{id}

One product in the same shape (optionally wrapped in `{ "data": … }`). 404 means not shown on the store.

## GET /menu

`{ "departments": [{ slug, name, icon, kind: products·services, blurb, count, categories: [{ slug, name, count }], featured?: { eyebrow, title, href, cta } }] }`. `icon` is a Font Awesome 6 Free name; unknown names fall back to `store`.

## GET /locations

List of `{ id, name, kind: shop·xpress, address, town, lat, lng, hours: [{ days, hours }] }`.

## POST /leads

Body: `{ kind: it_service·business, serviceType, company?, contactName, phone (E.164), email?, sites?, devices?, details, preferredDate?, source }`. Response: `{ reference }`.

## Webhooks → POST {SITE_URL}/api/webhooks/erp

Header `X-Deed-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.rawBody" with ERP_WEBHOOK_SECRET>`, five-minute tolerance, several `v1` values allowed during secret rotation.

Body: `{ "id": "evt_…", "type": "catalog.changed", "data": { "product_ids": ["…"] } }`. Phase 1 applies `catalog.changed` and `menu.changed`; other events are acknowledged with 202 until Phase 2.
