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
| `vendorOption` | `{ price, leadTimeDaysMin, leadTimeDaysMax, warranty, orderable }` | `orderable: false` while the offer is held. The Deed ERP sends `vendorOffer` instead: see [vendor-offers.md](vendor-offers.md) |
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

## Phase 2: holds, orders, payments

All POSTs return the object directly or wrapped in `{ "data": … }`. Implemented in `lib/erp/commerce.ts`; the mock in the same file behaves the same way.

### POST /holds

Body: `{ customerPhone, customerRef, method: "mpesa", lines: [{ productId, unitId?, quantity, upgradeOptionIds }] }`

- 200/201 → `{ holdId, expiresAt, total, lines: [{ productId, unitId?, quantity, unitPrice, referencePrice?, campaignId? }] }`. `unitPrice` is authoritative (campaign and upgrades included); the store charges this, never its own number.
- 409/422/429 → `{ reason: unavailable·price_changed·hold_limit·rate_limited, message, productIds }`.
- The ERP enforces §5: M-Pesa holds last 10 minutes; at most 3 active holds per customer and per phone; one renewed unit is held for one customer.

### DELETE /holds/{id}

Releases a hold. Releasing one that already ended is fine.

### POST /orders (header `Idempotency-Key`)

Body: `{ idempotencyKey, holdId, storeOrderNumber, customer: { phone, name, email?, kraPin?, company? }, fulfilment: { type: "collect", locationId } | { type: "delivery", address: { recipient, phone, county, town, street, landmark? }, fee }, lines, total }` → `{ erpOrderId }`. The same key always returns the same sale order. This is where the ERP creates or matches the customer contact by phone (§9).

### POST /orders/{id}/cancel

Cancels an unpaid order and releases its hold.

### POST /payments/mpesa

Body: `{ erpOrderId, orderNumber, phone, amount, resend? }` → `{ paymentRef, holdExpiresAt }`. The ERP sends the STK prompt through Daraja with the order number as the account reference. `resend: true` on a pending payment sends the prompt again and extends the hold by 5 minutes, once.

### GET /payments/{ref}

→ `{ paymentRef, status: pending·booked·failed·cancelled·expired, mpesaReceipt?, failureReason?, holdExpiresAt? }`. `booked` only after the ERP has verified with Daraja and booked the payment. The store polls this while the customer waits and also accepts the webhooks below.

### POST /returns (A3.3)

Body: `{ erpOrderId, storeOrderNumber, lines: [{ productId, unitId?, quantity, condition: good·damaged·defective }], reason: damaged·defective·unwanted, preferredResolution: refund·replace, refundPhone, refundAmount, note? }` → `{ returnId, number }`. Creates the ERP return order in state "requested" against the sale order. Refunds up to KES 10,000 are approved with the return; above that, Finance approves (§6).

## Phase 3: partner items, Lipa Pole Pole, trade-in

### Confirm-then-pay (A2.8)

`POST /orders` with `confirmThenPay: true` and no `holdId`: lines carry the vendor price. The ERP checks with the vendor and sends `order.status_changed` with `state: awaiting_payment` and `price_valid_until` (the confirmed price holds until then), or `state: unavailable`. `POST /payments/mpesa` is refused (409) until the order is confirmed. A held vendor offer (`vendorOption.orderable: false`) is never sent; the ERP re-checks price against the latest accepted cost plus minimum margin at payment (§4).

### Lipa Pole Pole (§5, A3.7)

| Call | Purpose |
| --- | --- |
| `POST /plans` (§11) | `{ customerRef, phone, referenceProductId, amount, frequency: weekly·monthly }` → plan |
| `GET /plans/{id}` (§11) | `{ planId, number, state: active·completed·cancelled, spec: { referenceProductId, label, note }, target, saved, schedule, nextDueAt, contributions: [{ at, amount, receipt }], lastPriceChange?: { from, to, at }, terms, pendingPaymentRef?, allocatedOrderNumber? }`. The balance is always read from here. |
| `POST /plans/{id}/topups` | `{ phone, amount ≥ 500 }` → `{ paymentRef }`; M-Pesa against the plan number. |
| `POST /plans/{id}/cancel` | Cancel and refund the savings to M-Pesa. |
| `plan.updated` (§11) | Nothing is stored on the store side; acknowledged. |

**To settle with Deed before launch:** §5 says plans save "at a locked price", while A1.18/A3.7 let a price rise be topped up, swapped or refunded; A1.18 says cancelling refunds "less KES 500", A3.7 says "full refund". The ERP should own the terms text and return it with the plan (`terms`).

### Trade-in (A1.15)

| Call | Purpose |
| --- | --- |
| `GET /trade-ins/lookup?serial=` | → `{ brand, model, processor?, memory?, storage?, soldByDeed? }` from Deed's sales history, or 404 |
| `POST /trade-ins/quote` | `{ device, answers: { condition: good·fair·poor, powersOn, charger } }` → `{ indicative, storeCredit }` |
| `POST /trade-ins` (§11) | `{ customerPhone, customerName, device, answers, photoUrls, settlement: store_credit·mpesa, indicative }` → `{ buyBackId, number }` (draft buy-back) |
| `GET /trade-ins/{id}` (§11) | → `{ state: booked·inspected·accepted·declined·settled, offerPrice?, storeCreditOffer?, note? }` |
| `POST /trade-ins/{id}/accept` or `/decline` | `{ settlement }` |

### Customer photos

Trade-in and return photos are stored by the store and sent to the ERP as signed links (`/api/uploads/{id}?exp=&sig=`, HMAC with `ERP_WEBHOOK_SECRET`, valid 30 days). `POST /returns` now also carries `photoUrls`.

## Phase 3: business portal (A4)

The store keeps business users, sessions, approval rules and purchase requests. Everything about money and goods comes from the ERP. Amounts are KES incl. VAT.

| Call | Used for | Returns |
| --- | --- | --- |
| `GET /companies/lookup?kraPin=` | Register, first step: is the company already a Deed client? | `{ found: false }` or `{ found: true, companyId, name, registrationNumber, address, onPortal }`. Only what a tax invoice shows; never contacts, credit or history |
| `POST /companies` `{ name, kraPin, registrationNumber?, address?, contactName, contactTitle?, contactEmail, contactPhone }` | Organisation sign-up (A1.14) | `{ companyId, contactId, matchedCompany, matchedContact }`, status `pending_review` until Deed approves. A company already in Contacts (same KRA PIN) is linked, not duplicated; the person becomes a contact under it (matched by phone, then email). 409 `already_registered` when the company already has a portal account |
| `POST /companies/{id}/contacts` `{ name, email?, phone?, jobTitle? }` | Someone accepted an invite | `{ contactId, matched }`: the ERP has them as a contact of the company |
| `GET /companies/{id}` | Dashboard, credit check, review status | `{ companyId, status: pending_review\|active\|declined, declineReason?, creditTermsDays, creditLimit, creditUsed, overdue, paidOrders, creditApplication?: { reference, status: under_review\|approved\|declined, requestedLimit, submittedAt, note? } }`. `creditLimit` is 0 until Deed grants a credit line; until then orders are paid upfront |
| `POST /companies/{id}/resubmit` `{ name, kraPin, registrationNumber? }` | After a decline: corrected details, back to review | 204; status returns to `pending_review` |
| `POST /companies/{id}/credit-applications` `{ requestedLimit, termsDays: 30\|60, contactName, contactPhone, note? }` | Credit application, offered after the third paid order | `{ reference, status: "under_review", requestedLimit, submittedAt, formUrl }`. Opens the ERP's own credit application (Sales → Credit applications) with a client link; the company completes the full form and uploads documents there. `GET /companies/{id}` keeps `formUrl` (and `formStep: to_fill\|info_requested`) while the company still has something to send, then shows Deed's decision |
| ~~`GET /companies/{id}/catalogue`~~, ~~`GET /companies/{id}/budgets`~~ | No longer read. Businesses buy at store prices (the store's own product list); a discount comes on a quotation | — |
| `GET /companies/{id}/quotations` | Quotations list (A4.4) | `[{ number, forText, validTo, total \| null, status: ready\|revised\|accepted\|expired\|rfq, portalPath }]` |
| `POST /companies/{id}/rfqs` `{ text, contactName?, contactEmail?, contactPhone?, deliverTo?, neededBy? }` | Off-catalogue request for quotation | a quotation with status `rfq`. The ERP files it in Sales → Quotations under a quotation number (never SO/…), with the request, contact, delivery address and needed-by date |
| `GET /companies/{id}/orders` | Orders and LPOs (A4.5) | `[{ orderNumber, lpo, items, total, delivery, status, evidence?: { note, signedBy, at, serials[] }, invoice? }]` |
| `POST /orders` `{ paymentMethod: "company_credit"\|"upfront", companyId, requestNumber, costCentre, lines[], total, deliverTo, lpo?, quotationNumber?, vat?: { rate: 16, amount } }` (`vat` when the company wants VAT invoices: 16% per line on the ex-VAT prices, included in `total`; the ERP works the amount out again and puts it on the order and its invoice) | Final approval of a purchase request | `{ erpOrderId, orderNumber, payment? }`. On credit the ERP re-confirms credit and may hold the order as `awaiting_credit_approval`. Upfront, it issues a proforma and returns `payment: { proforma, amount, paybill, account, bankName?, bankAccount?, payBy }`; the order shows as `awaiting_payment` (with the same `payment`) in `GET /companies/{id}/orders` until the money is matched, then `preparing`, and `paidOrders` goes up |
| `GET /companies/{id}/quotations/{number}` | Accept a quotation (A4.4) | the quotation plus `lines: [{ productId, name, quantity, unitPrice }]`. The portal raises a purchase request at those prices; the final approval sends `POST /orders` with `quotationNumber`, and the ERP makes that quotation the order |
| webhooks `business.order_changed` `{ company_id, order_number, status, previous?, previous_number?, total }`, `business.quotation_changed` `{ company_id, number, status, total, for_text }` | Portal updates and SMS | Sent by the ERP cron when a company's order or quotation moves on (payment confirmed, delivered, quotation sent). The requester (or the administrators) and whoever asked for a quotation get an SMS. `previous_number` is the quotation number an order had before Sales confirmed it under an SO/ number; the portal moves its request to the new number |
| `POST /orders/{orderNumber}/lpo` `{ companyId, lpo }` | Attach an LPO number | `{ ok, lpo }` |
| `GET /companies/{id}/invoices` | Statements (A4.6) | `[{ number, date, due, total, balance, status: open\|paid\|overdue, etims?: { invoiceNumber, controlUnit } }]` |
| `GET /companies/{id}/invoices/{number}/pdf` | Statements → Download PDF | The tax invoice as `application/pdf`; 404 when it isn't the company's |
| `POST /companies/{id}/orders/{orderNumber}/mpesa` `{ phone }` | Orders → Pay now by M-Pesa (upfront orders) | `201 { paymentRef, amount, invoiceNumber }`, the whole proforma. Paid: the ERP issues the order's invoice, books the payment and confirms the order. Poll `GET /companies/{id}/payments/{paymentRef}` |
| `POST /companies/{id}/invoices/{number}/mpesa` `{ phone, amount? }` | Statements → Pay by M-Pesa | `201 { paymentRef, amount }`. An STK prompt with the invoice number as the account; `amount` defaults to the balance, part payments from KES 10, at most KES 250,000 a prompt. 409/422 carry `{ error }` in words for the payer |
| `GET /companies/{id}/payments/{ref}` | The page asks every 3 s | `{ paymentRef, invoiceNumber, amount, status: pending\|booked\|failed\|cancelled\|expired, mpesaReceipt?, failureReason? }`. Asking settles it from Daraja; a paid prompt is booked once against the invoice (receipt, allocation, journal) |
| `POST /companies/{id}/document-emails` `{ emails: string[] }` | Company → Documents by email | `{ emails }`. Up to five; empty means the company email in the ERP. The ERP emails new invoices, quotations (ready or revised), order updates and portal payment receipts with the PDF, and last month's statement on the 1st |
| webhooks `business.invoice_issued` `{ company_id, invoice_number, total, balance, due }`, `business.invoice_paid` `{ company_id, invoice_number, payment_ref, amount, balance, mpesa_receipt? }`, `business.invoice_payment_failed` `{ company_id, invoice_number, payment_ref, status, reason }` | SMS | A new invoice texts the finance users (else the administrators); a booked portal payment texts whoever sent the prompt |
| `GET /companies/{id}/devices` | Devices (A4.7) | `[{ serialMasked, serialRef, model, user, warranty: { status: active\|expired\|manufacturer, daysLeft? }, status }]`; `serialRef` is an opaque id, full serials stay in the ERP |
| `POST /companies/{id}/repairs` `{ serials: serialRef[], note, contactName, contactPhone }` | Bulk repair: one request, one collection | `{ repairRef }` |
| `GET /companies/{id}/repairs` | Repairs page | `{ jobs: [{ repairId, number, device, serialMasked?, reported?, state, quote?, updatedAt }], requests: [{ number, subject, state: open\|answered, at }] }`. Jobs are the workshop's repairs booked under the company; quotes are approved on the ERP repair page through `POST /portal-links` |

Webhook `company.status_changed` `{ company_id, status: pending_review|active|declined, reason? }`: Deed reviewed a registration. The store opens the organisation (or shows the reason and a form to correct and resubmit) and texts its administrators. While a review is open, portal visits also re-read `GET /companies/{id}` at most every two minutes, so a missed webhook only delays the change.

Served by deed-erp on the test branch `claude/ecstatic-wright-5lnge3`: all of the above. Quotations and orders are ERP sale orders (portal orders carry `screenExtras.source = deed_business`, the cost centre and request number); devices come from the company's e-warranties (`serialRef` is the warranty id); contract prices and budgets are set by staff in E-commerce → Business accounts; a bulk repair becomes a Workshop support ticket. Upfront orders show the `MPESA_SHORTCODE` paybill with the order number as the account.

To agree: the bank and M-Pesa paybill details shown on statements and proformas.

## Phase 3: card payments, verified reviews, exchanges, agent sales

### POST /payments/card (§6)

`{ erpOrderId, orderNumber, amount, returnUrl }` → `{ paymentRef, checkoutUrl, holdExpiresAt }`. The ERP opens a session with the card provider for this order and amount; the store sends the customer to `checkoutUrl` (the provider's hosted page) and never sees card numbers. `checkoutUrl` must be https on a host listed in `CARD_PROVIDER_HOSTS`, or the store refuses it. The provider returns the customer to `returnUrl`; the order counts as paid only once `GET /payments/{ref}` says `booked` (or `payment.booked` arrives). `GET /payments/{ref}` and `payment.booked` should carry `cardSummary` / `card_summary` (e.g. "Visa ••4242") for receipts. Card refunds go back to the card through the provider.

`POST /holds` now also takes `method: "card"`, and `POST /orders` takes an optional `agentId` (A5.3).

### Verified-buyer reviews (§12)

Reviews belong to the store; staff moderate them in the ERP.

| Call | Purpose |
| --- | --- |
| `GET {SITE_URL}/api/erp/reviews?limit=` (signed like webhooks, over the path and query) | Pending reviews: `{ id, orderNumber, productId, productName, displayName, rating, title, body, createdAt }`. Never the customer's phone. |
| webhook `review.moderated` | `{ review_id, decision: publish·reject, reason? }` |

Ratings shown on the store are worked out only from published reviews. The `rating` field on `GET /products` is ignored.

### Exchanges (A3.12)

| Call | Purpose |
| --- | --- |
| `POST /exchanges` | `{ saleOrderId, storeOrderNumber, customerPhone, returnLine: { productId, unitId?, serialMasked?, name, unitPrice }, newLine: { productId, unitId?, name, unitPrice }, difference }` → `{ exchangeId, number, state: requested }`. Creates a client exchange (After-sales › Exchanges). |
| `GET /exchanges/{id}` | `{ state: requested·approved·completed·declined·cancelled, note? }` |
| webhook `exchange.status_changed` | `{ exchange_id, state, note? }` |

The store allows an exchange within 14 days of hand-over, for an in-stock Deed item in the same department; the customer confirms it's unmarked. Completing it in the ERP returns the old serial, sells the new one, invoices a positive difference (paid at collection) or books a negative one as customer credit, and reissues the warranty (source "exchange").

### Agent sales, leads and earnings (A5.3, A5.6, A5.7)

| Call | Purpose |
| --- | --- |
| `POST /orders` with `agentId` | The sale came from an agent's payment link; the ERP puts the agent on the sale order at 1.5% of the goods (delivery excluded). Built: the commission becomes due when the invoice is paid in full, as for any ERP agent sale; waiting for the return window to close is still to decide. A sale paid by the agent's own number is held for Finance. |
| `POST /leads` with `kind: "agent_referral"` | `{ serviceType: repair·business·trade_in·other, contactName, phone, details, source, agentId }` → `{ reference }`. The customer agreed to be called. |
| webhook `lead.status_changed` | `{ reference, status: new·with_sales·booked·won·lost }`. |
| `GET /agents/{id}/earnings` (built) | The ERP commission ledger (Finance → Agent commissions): lines `{ ref, kind: sale·handover·referral·other, orderNumber?, kes, status: pending·due·paid·held·cancelled, at, note? }`, payouts `{ ref, at, gross, net }` and `totals { pending, due, held, paid }`. The agent app shows these as they are (lib/erp/agents.ts); on the sample catalogue it works them out from the store's own orders. Payouts are to the agent's verified M-Pesa number, less 5% withholding tax. |

Payment links are sent by the store's SMS provider; the customer opens them, signs in with their phone and pays Deed through the normal checkout. Agents can't send a link to their own number (§9 self-dealing); a paid sale whose customer or paying number matches the agent is shown as held.

## Phase 4: repairs, support tickets, agent applications (to agree)

### Parts finder (A1.13)

Compatibility comes from the ERP's parts rules (free slots, maximum memory and speed per machine; which batteries, chargers, screens and keyboards fit). The ERP returns a verdict in data; the store words it in English or Kiswahili and lists parts that don't fit rather than hiding them.

| Call | Purpose |
| --- | --- |
| `GET /parts/models` | Machines the rules know: `[{ slug, name, brand }]`. The store matches what people type against `name`. |
| `GET /parts/fits?model={slug}` | `{ model: { slug, name, brand }, parts: [{ productId, type: battery·memory·storage·charger·screen·keyboard, fit: { status: compatible·works·incompatible, reason?, value? } }] }`. `reason`: `free_slots` (value n), `max_total` (GB), `runs_at` (MT/s), `fitted_free`, `needs` (what the machine takes, e.g. "DDR4"), `too_big` (max GB), `low_power` (W needed). `productId` is a catalogue product; price and stock come from the catalogue as everywhere else. |
| `GET /parts/lookup?pn={part number or FRU}` | `{ productId, fits: [{ slug, name, brand, status }] }`, or 404. |

### Repairs (A1.16, A3.9)

The store never stores a repair; it reads them live and opens the ERP's repair pages already signed in.

| Call | Purpose |
| --- | --- |
| `GET /repairs/services` | Common repairs for the public page: `[{ name, from, diagnosisOnly?, daysMin, daysMax }]` (KES incl. VAT; days 0 = same day). |
| `GET /repairs?customerPhone=` | The customer's repairs: `[{ repairId, number, device, serialMasked?, reported?, state: booked·diagnosing·quote_ready·approved·in_repair·ready·collected·declined·cancelled, quote?, updatedAt }]`. Only masked serials. |
| `POST /portal-links` | `{ kind: repair·repair_new·repair_track·warranty, customerPhone?, ref?, serial?, returnUrl }` → `{ url, expiresAt }`: a short-lived signed link the ERP portal accepts instead of asking for the phone number and reference. The store only redirects to the ERP's own host (`ERP_PORTAL_URL`, else `ERP_BASE_URL`). Without `customerPhone` (signed out, or a possibly recycled number) the page asks itself. The portal page carries the store's design tokens and a "Back to your Deed account" link to `returnUrl`. |
| webhook `repair.status_changed` | `{ repair_id, number, customer_phone, state }`: acknowledged; the account re-reads the list. The ERP sends its own repair SMS. |

### Support tickets (A3.10)

| Call | Purpose |
| --- | --- |
| `POST /tickets` | `{ customerPhone, customerName, topic: delivery·order·billing·product·warranty·account·other, subject, body, orderNumber? }` → `{ ticketId, number }`. The helpdesk routes it to the team authorised for the topic. `orderNumber` is only ever one of the customer's own. |
| `GET /tickets?customerPhone=` | Summaries: `[{ ticketId, number, topic, subject, orderNumber?, state: open·answered·closed, openedAt, updatedAt }]`. The store shows a ticket only if it's in this list for the signed-in number. |
| `GET /tickets/{id}` | Summary plus `messages: [{ from: customer·staff, author?, body, at }]`. `author` is a first name and team, never staff contact details. |
| `POST /tickets/{id}/messages` | `{ body }` from the customer; refused by the store when the ticket is closed. |
| webhook `ticket.replied` | `{ ticket_id }`: the store texts the customer (unless they switched "Replies to your support requests" off) with a link to the conversation. |

### Agent applications (A5.1, reviewed in A6.4)

| Call | Purpose |
| --- | --- |
| `POST /agent-applications` | `{ applicantPhone, owner: { name, idNumber, kraPin, email? }, shop: { name, location, lat?, lng?, hours, type: phones·electronics·cyber·pharmacy·general·other, photoUrl }, documents: { idFront, idBack, kraPin, permit }, payoutPhone, checks: { phoneVerifiedBy: sms_code, payoutVerifiedBy: sign_in·sms_code }, acceptedTermsAt }` → `{ applicationId, number }`. Documents and the shop photo are signed links (as for trade-in photos; KYC documents may be PDF), each a different file; the ERP copies them into its own file store when the application arrives, so they keep opening for staff. `owner.kraPin` is checked as A/P + 9 digits + letter. `payoutPhone` is the applicant's sign-in number or a number they confirmed with an SMS code (§9). **409** when the ID number is already on another applicant's open or approved application. |
| `GET /agent-applications/{id}` | `{ state: submitted·documents_checked·visit_booked·training·approved·declined, visitAt?, note? }` |
| webhook `agent_application.status_changed` | `{ application_id, state, note? }`: the store texts the applicant at each step. Approval should also make `GET /agents?phone=` return the agent. |

### Pay later (A3.8, §6, optional)

A licensed financing partner decides and lends; Deed never lends. The ERP holds the partner integration.

- `POST /financing/offers` `{ lines: [{ productId, quantity }], total }` → `[{ partnerId, partnerName, minDepositPct? }]`: the partners that accept this basket. Empty = pay later isn't shown. The store asks again at "Pay" with the held prices.
- `POST /financing/applications` `{ erpOrderId, orderNumber, partnerId, customerPhone, total, returnUrl }` → `{ applicationId, applyUrl, holdExpiresAt }`. `applyUrl` is the partner's own application page (https, on a host in `FINANCING_PARTNER_HOSTS`); the hold lasts while the partner decides (`holdExpiresAt`).
- `GET /financing/applications/{id}` → `{ state, partnerName, depositAmount?, months?, history: [{ state, at }] }`. States: `submitted`, `approved`, `declined`, `deposit_paid`, `settled`, `cancelled`, `expired`. `depositAmount` and `months` are the partner's, set on approval.
- The deposit is an ordinary M-Pesa prompt on the order (`POST /payments/mpesa` with `amount = depositAmount`). Booking it must not mark the order paid.
- The order becomes paid only on the partner's authorised settlement (`settled`, and `order.status_changed` → `paid`). On `declined`, `cancelled` or `expired` the ERP releases the hold.
- Event: `financing.status_changed` `{ application_id, state }`.
- To agree: refunds on a financed order (the partner's balance and the deposit), per the partner agreement.

## Phase 2: Deed Xpress agents (built in the ERP; the store calls them through lib/erp/agents.ts)

| Call | Purpose |
| --- | --- |
| `GET /agents?phone=` | → `{ agentId, name, firstName, pointId, pointName, pointAddress, approved, joinedAt }` for a signed-in agent number, or 404. `pointId` is null until staff give the agent a point, and `approved` is true only once the point is complete and switched on (ERP: E-commerce → Xpress agents). On the sample catalogue the agent number is 0700 000 901. |
| `GET /agents/{id}/parcels` | Parcels expected at or held by the point: `{ orderId, orderNumber, customerShortName, items, serialMasked?, stage: expected·ready, paid, collectBy? }`. Never the collection code. |
| `POST /parcels/scan` | `{ agentId, orderNumber }` → `{ ok, orderId, orderNumber, customerShortName, alreadyIn }`, or 409/422 `{ error }` to show the agent. Custody moves to the agent; the ERP issues the collection code, texts the customer and sends `order.status_changed` (ready_to_collect, with the code). |
| `POST /orders/{id}/handover` | `{ agentId, code }` → `{ ok, orderNumber }` or `{ wrong, triesLeft }` or `{ locked, until }`, or 404/409 `{ error }`. The ERP checks the code, enforces 5 tries then a 15-minute lock, logs every attempt (§9) and books the KES 100 hand-over fee once per order. Listed in §11. |
| `POST /orders/{id}/collection-code` | `{ agentId? }` → `{ sent: true }`. The ERP texts the customer a new code, cancels the old one and sends it to the store by `order.status_changed`. |

On a live site the store never texts a collection code itself and keeps no hand-over log; both are the ERP's. On the sample catalogue the store logs attempts in `HandoverAttempt` and texts the code through its own SMS provider.

## Secure sign-in: accounts don't depend on the phone number (built in the ERP test branch)

A store account is its own id; the phone is one way in, next to passkeys and a confirmed email. A customer can change their number (Sign-in and security: proof it's them, then a code to the new number; the old number gets a "Not you?" link). Agents are found by their ERP agent id after the first sign-in, so a recycled SIM never reaches a point.

| Call | Purpose |
| --- | --- |
| `GET /agents/{id}` | The agent by id: the `GET /agents?phone=` fields plus `phone` (the number the ERP has, `+2547…`), or 404. The store keeps the agent area shut while `phone` differs from the account's number. |
| `POST /customers/phone-change` | `{ oldPhone, newPhone, agentId?, by: self·staff, staffName? }` → `{ moved, agentMoved, payoutsHeldUntil? }`. The ERP moves individual contacts on the old number (phone or alternative phone) to the new one; with `agentId`, moves the agent and holds their payouts for 48 hours. Idempotent: nothing left on the old number is a success. The store sends it again on the agent's next visit if the ERP was down. |
| webhook `customer.phone_moved` | `{ old_phone, new_phone, staff_name, agent_id? }`: lost phone. Staff checked the customer's ID at a Deed shop and moved them in the ERP (E-commerce → Xpress agents, or the contact). The store moves the account, signs everyone out, unlocks it and tells the new number (and the old one, without a lock link). |

## Account data still to agree

- **In-store purchases and serials:** `GET /customers/{contactId}/orders` and `/devices` so A3.2 and A3.4 can show store and online purchases together. Today they show online orders.
- **ERP portal links (↗ items in A3):** the store asks `POST /portal-links` for a signed link on each click (see Repairs above). If that call fails, it falls back to `ERP_PORTAL_URL` + `/repair/new`, `/repair/{number}` or `/warranty/{unitId}` unsigned, and without that to WhatsApp.

## Email sign-up still to agree

- **`POST /subscribers`** `{ email, lang: "en"|"sw", source: "footer" }` → `2xx`, or `409` if the address is already on the list (treated as success). The ERP keeps the list, records consent and sends the emails with an unsubscribe link. Used by the footer form (A1.1).

## Deed Care+ and add-ons

The renewed product page sells extended cover and suggested accessories with the unit (A1.9, compact buy box).

- **Deed Care+ plans** are set in the ERP: **Settings → Online store → Deed Care+** (name, rate as a % of the item price, months added, perks, optional floor and ceiling, which products it applies to). `GET /products/{id}` lists the plans on offer for each unit as `units[].care: [{ id, name, price, extraMonths, totalMonths, perks }]`, priced on that unit's own price (rounded to KES 10). The store shows them as a pick-one list after the standard warranty (included); in the store a plan is one more group in `unit.upgrades` with `kind: "care"`.
- **At checkout** the chosen plan goes on the unit's hold line as **`careId`** (the plan's `id`). The ERP answers with the unit's line and a separate Deed Care+ line, `productId: "<listing id>#care"`, `care: { planId, extraMonths }`, priced by the ERP; the hold total includes it. The store keeps that price with the laptop's order line and sets the line's warranty to the plan's total months. A `careId` on a line without a unit is refused. When the order is paid, the ERP adds the months to the unit's e-warranty.
- **`addOnIds`** on a product: up to three in-stock accessories the ERP suggests for it. The store adds each chosen one as its own cart line; prices and stock come from those products as usual.

Sample data prices the plans at 6%, 10% and 9% of the laptop's price, as the ERP's defaults do.

## Home slides (to agree)

The home page carousel (A1.2) is set up in the ERP, so Deed can change it any time without a release: **Settings → Online store → Home slides**.

**`GET /home-slides`** returns the slides as a list (or `{ items: [...] }`):

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Stable id of the slide |
| `title` | yes | Headline, one short sentence |
| `link` | yes | Where the slide and its button go: a store path (`/deals`, `/lipa-pole-pole`, `/renewed/…`) or a full address on the store's own domain. Anything else is ignored, so a typo can't send shoppers off the site |
| `label` | no | The tab under the carousel (defaults to the title) |
| `eyebrow`, `text` | no | Small line above the headline; one or two sentences under it |
| `button` | no | Button text (defaults to "Shop now" in the shopper's language) |
| `tone` | no | `campaign` (campaign colours) or `light` (default) |
| `productId` | no | A product to show with its live price and deal; its photo is used when there is no image. The ERP product id is enough: for a renewed laptop the store shows its cheapest tested unit on sale. A product that is sold out or not on the store shows no product, and the slide stays |
| `image` | no | `{ url, width, height }`, e.g. a campaign poster; `imageAlt` describes it and is read out by screen readers. The image host must be the ERP's or `ERP_IMAGE_BASE_URL` |
| `order` | no | Lower first; slides without one come after those with one |
| `startsAt`, `endsAt` | no | ISO times; outside them the slide isn't shown. A date the store can't read hides the slide |
| `active` | no | `false` hides it without deleting it |
| `sw` | no | Kiswahili copy for `/sw`: `{ label?, eyebrow?, title?, text?, button?, imageAlt? }`. Each field missing here shows in English |

At most six slides are shown. With none (or before this exists), the store builds four from live data: the home-banner campaign, the newest tested laptop, Lipa Pole Pole and trade-in.

**Event `home.changed`** (signed, like the others, `data` may be `{}`): sent when a slide is saved; the store refreshes the home page at once. Without it the page refreshes within the hour.

**To agree:** the store only re-reads the slides when it gets `home.changed` or once an hour, so a slide can go up to an hour late or stay up to an hour after `endsAt`. The ERP should also send `home.changed` when a scheduled slide starts or ends (a job every few minutes that compares the live set with the last one sent is enough).

## Weekly sales for "Selling fast" (to agree)

`soldLast7Days` (integer) on each product in `GET /products`: units sold in the last seven days, all channels. The home page's "Selling fast" shelf ranks by it and says "Bought N times this week". Without it the shelf ranks by verified reviews and says so; nothing is estimated.

## Messages: the store sends through the ERP (built)

The store has no SMS, email or WhatsApp account. Every message it sends (sign-in codes, order and payment confirmations, security alerts, business invites, review requests) is handed to the ERP, which sends it on its own channels: the company mailbox on Deed's letterhead, its SMS provider, WhatsApp Business.

### POST /messages

`{ channel: "sms" | "email" | "whatsapp", to, text, subject? }` (one recipient; `subject` for email only; text up to 640 / 8,000 / 2,000 characters) → `200 { sent: true, channel }` or `200 { sent: false, reason, detail? }` with `reason` `test_erp` (the test ERP doesn't message this recipient: only its `TEST_MESSAGES_ALLOWED_TO` list and the company mail domain), `rate_limited` or `failed`. `422` when the message can't be sent as written.

- The email body is the store's plain text inside the ERP's branded frame; only links to the store itself are clickable.
- The ERP never logs the words (they carry sign-in codes), only the channel, a masked recipient and the result.
- When a message isn't sent, a non-production store logs it and shows the code on screen; the live store treats it as an error.
- `GET /orders/{id}/receipt` (PDF) and `POST /messages` are the only two places a customer-facing document or message is produced: both in the ERP.

## Webhooks → POST {SITE_URL}/api/webhooks/erp

Header `X-Deed-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.rawBody" with ERP_WEBHOOK_SECRET>`, five-minute tolerance, several `v1` values allowed during secret rotation.

Body: `{ "id": "evt_…", "type": "…", "data": { … } }`. Every event needs a unique `id`; payment and order events are applied once (recorded in `WebhookLog`).

| type | data |
| --- | --- |
| `catalog.changed` | `{ product_ids: [] }` |
| `menu.changed` | `{}`. Also sent when a campaign banner is saved, starts or ends (the ERP counts campaigns as part of the menu); the store refreshes the menu, campaigns and home page |
| `payment.booked` | `{ payment_ref, order_id, mpesa_receipt?, card_summary? }` |
| `payment.failed` | `{ payment_ref, order_id, status: failed·cancelled·expired, reason? }` |
| `order.status_changed` | `{ order_id, state, note?, at, collection_code?, collect_by?, invoice_number?, price_valid_until?, units? }`. `state` is one of the §7 states in snake_case (`preparing`, `ready_to_collect`, `out_for_delivery`, `collected`, `paid_needs_resolution`, …). `collection_code` is sent when the order is ready to collect. |
| `order.units_assigned` | `{ order_id, units: [{ product_id, unit_id, serial_masked? }] }`. Sent when staff validate a delivery of the order's sale order in the ERP: the serial-numbered units that went out. The store saves the unit on the order line that had none (a product bought by quantity), which is what the warranty certificate link is asked for by. `order.status_changed` carries the same `units` when the ERP already knows them. |
| `refund.completed` | `{ return_id, credit_note? }`: the return is refunded; order lines record the refunded quantity (partly refunded or refunded). |
| `return.status_changed` | **Proposed** (no return event is in §11): `{ return_id, state: requested·approved·received·refunded·replaced·declined, refund_status?: awaiting_approval·approved·sent·completed, credit_note? }`. |
| `plan.updated` | `{ plan_id }`: acknowledged; plans are read live from the ERP. |
| `review.moderated` | `{ review_id, decision: publish·reject, reason? }` |
| `exchange.status_changed` | `{ exchange_id, state: requested·approved·completed·declined·cancelled, note? }` |
| `lead.status_changed` | `{ reference, status: new·with_sales·booked·won·lost }` |
