# Vendor offers: what the ERP sends the store

Vendors (suppliers and refurbishing partners) are kept in the ERP. The store
never stores a vendor: it shows what the ERP sends with each product and asks
the ERP to confirm before the customer pays (plan §3, §4, A2.8).

## What the store does with an offer

| ERP product | Deed stock | Vendor offer | On the store |
| --- | --- | --- | --- |
| new | some | yes | Deed's listing, "In stock at Deed" first; the vendor's price and lead time as the second choice |
| new | none | yes | Vendor listing (`new_vendor`): "From a partner, 3–5 days", the offer's price |
| new | none | none | Deed's listing, out of stock (as today) |
| refurbished | tested units | any | One listing per Deed-tested unit; the offer is not shown |
| refurbished | no tested unit | yes | Vendor-refurbished listing: the vendor's description and warranty, no Deed grade or passport |
| refurbished | no tested unit | none | Not listed (as today) |

A vendor's name is never shown to customers: the store says "partner". A
vendor-refurbished item is never shown as Deed-tested.

## 1. In the ERP: vendors and their offers

Each offer belongs to one vendor and one ERP product, and has:

- the vendor's cost, and the selling price the ERP works out (cost plus Deed's minimum margin, VAT included);
- the lead time in working days, from and to (e.g. 3 to 5);
- the warranty: months, and whether the manufacturer or the vendor gives it (with the vendor's terms);
- for refurbished items, the vendor's description of the condition;
- whether it can be ordered now. An offer whose price is being re-checked is "held": shown, never orderable.

Staff keep offers up to date in the ERP, or vendors do through a portal or a
price-list upload. Where several vendors offer one product, the ERP picks the
one to show (the cheapest orderable one, for example) and sends only that.

## 2. On GET /products and GET /products/{id}

Add `vendorOffer` to each product (leave it out, or `null`, when there is none):

```json
"vendorOffer": {
  "price": 46800,
  "leadTimeDaysMin": 3,
  "leadTimeDaysMax": 5,
  "warrantyMonths": 12,
  "warrantyProvider": "manufacturer",
  "warrantyTerms": null,
  "conditionNotes": null,
  "orderable": true
}
```

| Field | Notes |
| --- | --- |
| `price` | KES, VAT included, what the customer pays. Must be above 0. |
| `leadTimeDaysMin`, `leadTimeDaysMax` | Working days; min ≤ max. |
| `warrantyMonths` | |
| `warrantyProvider` | `manufacturer` or `vendor` |
| `warrantyTerms` | The vendor's warranty terms, when `warrantyProvider` is `vendor` |
| `conditionNotes` | Refurbished items only: the vendor's own description, up to 200 characters |
| `orderable` | `false` while the offer is held |

An offer with no price, or with min above max, is ignored by the store rather
than guessed. Never send the vendor's cost or name.

## 3. Ordering: confirm, then pay

Already in [erp-api-contract.md](erp-api-contract.md#confirm-then-pay-a28):
the store sends `POST /orders` with `confirmThenPay: true` and the offer's
price. The ERP checks with the vendor, then sends `order.status_changed` with
`awaiting_payment` and `price_valid_until`, or `unavailable`. It re-checks the
price against the latest cost at payment.

## 4. Keeping the store up to date

Whenever an offer is added, changed, held, released or withdrawn (and whenever
Deed's own stock or prices change), the ERP sends:

```
POST {SITE_URL}/api/webhooks/erp
{ "id": "evt_…", "type": "catalog.changed", "data": { "product_ids": ["…"] } }
```

signed as in [erp-api-contract.md](erp-api-contract.md#webhooks--post-site_urlapiwebhookserp).
The store refreshes those products within seconds and sends any price-drop
alerts. Without webhooks, the store re-reads the ERP at most once an hour.

For this, the ERP and the store share `ERP_WEBHOOK_SECRET`, and the ERP must
be able to reach the store: the deployed site, or a tunnel to a local copy.
A store on `localhost` can't receive webhooks.

## Store side

`lib/erp/from-erp.ts` turns `vendorOffer` into the listings above;
`tests/erp-vendor.test.ts` covers each row of the table.

## Local delivery in Nairobi CBD

The store accepts an optional integer `leadTimeMinutes` on a vendor offer, catalogue
option and sourced hold line. Keep the working-day fields as the fallback. A value of
30 to 480 means the supplier has confirmed that express service is possible for this
offer during business hours. Use 90 for an hour and a half. Zero disables express,
including on a 2–4 working day special order. Shorter positive windows are advertised
at 30 minutes minimum. Values above 480 or invalid values fall back to standard timing.

The ERP sets it in E-commerce → Settings → Express delivery (suppliers, less the categories and items left out).
Without the field, or at 0, an item keeps its working days and the home page says nothing about express.
Search engines keep supplier offers on backorder while stock needs checking.
For an orderable express offer, send `readyToShip: true` and a positive `maxQty`
on the same vendorOption or vendorOffer only when the quantity is available
for immediate dispatch without a further stock check. Clear the flag as soon
as that confirmation expires. Omission, a quantity alone, or express timing
alone never confirms availability. This does not imply immediate shop pickup.
