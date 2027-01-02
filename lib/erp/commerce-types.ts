/**
 * ERP commerce endpoints from Phase 2 (§11): holds, orders, M-Pesa payments.
 * Shapes are assumptions to confirm with deed-erp; see docs/erp-api-contract.md.
 */

export interface HoldLineRequest {
  productId: string;
  unitId?: string;
  quantity: number;
  upgradeOptionIds: string[];
  /** Deed Care+ plan id (from the unit's `care` list), sold with this exact unit. The ERP prices it as its own hold line. */
  careId?: string;
}

export interface HoldRequest {
  customerPhone: string;
  /** Store customer id, so the ERP can apply the per-customer hold limit (§5). */
  customerRef: string;
  method: "mpesa" | "card";
  lines: HoldLineRequest[];
  /** A promo code the customer applied; the ERP checks it again and takes it off the held prices. */
  promoCode?: string;
}

export interface HoldLine {
  productId: string;
  unitId?: string;
  quantity: number;
  /** Authoritative price per unit, KES, excluding VAT, upgrades included. */
  unitPrice: number;
  /** Normal price when a campaign applies. */
  referencePrice?: number;
  campaignId?: string;
  /** A Deed Care+ line: productId is the unit's listing id + "#care"; the plan extends that unit's warranty. */
  care?: { planId: string; extraMonths: number };
  /**
   * Ordered in (Deed had none or not enough): ready in these working days. A cart line can come back as
   * two hold lines with the same productId, Deed's stock first, then this one.
   */
  sourced?: { leadTimeDaysMin: number; leadTimeDaysMax: number; leadTimeMinutes?: number };
}

export interface Hold {
  holdId: string;
  expiresAt: string;
  lines: HoldLine[];
  total: number;
  /** The promo code the ERP applied, and how much it took off (already in the lines and total). */
  promoCode?: string;
  discount?: number;
}

export type HoldRefusalReason = "unavailable" | "price_changed" | "hold_limit" | "rate_limited" | "promo_invalid";

export interface HoldRefusal {
  reason: HoldRefusalReason;
  message: string;
  productIds: string[];
}

export interface CreateOrderRequest {
  idempotencyKey: string;
  /** Stocked items are held first. Confirm-then-pay orders (partner items, A2.8) have no hold. */
  holdId?: string;
  /** Partner items: the vendor confirms stock and price before the customer pays. */
  confirmThenPay?: boolean;
  storeOrderNumber: string;
  customer: { phone: string; name: string; email?: string; kraPin?: string; company?: string };
  fulfilment:
    | { type: "collect"; locationId: string; /** Someone else collects: the point checks this name on their ID. */ collector?: { name: string; phone: string } }
    | { type: "delivery"; address: { recipient: string; phone: string; county: string; town: string; street: string; building?: string; landmark?: string; instructions?: string }; fee: number; /** The delivery rate chosen (ERP Settings → Online store → Delivery rates); the ERP checks its fee. */ rateId?: string };
  lines: HoldLine[];
  /**
   * Prices are without VAT. Present only when the customer asked for VAT at checkout:
   * 16% of the items (not delivery), already counted in `total`, for the ERP to put on the invoice.
   */
  vat?: { rate: number; amount: number };
  total: number;
  /** Deed Xpress agent whose payment link led to this sale (A5.3); the ERP books the commission. */
  agentId?: string;
}

export interface ErpOrderRef {
  erpOrderId: string;
}

export type ErpPaymentStatus = "pending" | "booked" | "failed" | "cancelled" | "expired";

export interface PaymentRequestResult {
  paymentRef: string;
  holdExpiresAt: string;
}

/** POST /payments/card: the ERP opens a session with the card provider and returns its hosted page. */
export interface CardPaymentResult {
  paymentRef: string;
  checkoutUrl: string;
  holdExpiresAt: string;
}

export interface PaymentStatusResult {
  paymentRef: string;
  status: ErpPaymentStatus;
  mpesaReceipt?: string;
  /** Card payments: brand and last four, e.g. "Visa ••4242". */
  cardSummary?: string;
  failureReason?: string;
  /** Set when a resend extended the hold. */
  holdExpiresAt?: string;
}

/** The order states in §7, as the ERP names them. */
export type ErpOrderState =
  | "awaiting_vendor_confirmation"
  | "unavailable"
  | "ordered_from_vendor"
  | "awaiting_payment"
  | "payment_expired"
  | "paid"
  | "paid_needs_resolution"
  | "preparing"
  | "ready_to_collect"
  | "uncollected"
  | "out_for_delivery"
  | "delivery_failed"
  | "collected"
  | "delivered"
  | "completed"
  | "cancelled"
  | "refunded"
  | "partly_refunded"
  | "return_requested";

export interface ErpOrderEvent {
  eventId: string;
  state: ErpOrderState;
  note?: string;
  at: string;
  collectionCode?: string;
  collectBy?: string;
  /** eTIMS invoice number once KRA accepts it. */
  invoiceNumber?: string;
  /** Confirm-then-pay: the confirmed price holds until this time. */
  priceValidUntil?: string;
}

// ---------------------------------------------------------------- returns (A3.3)

export interface ReturnLineRequest {
  productId: string;
  unitId?: string;
  quantity: number;
  /** good, damaged or defective (ERP RMA line condition). */
  condition: "good" | "damaged" | "defective";
}

export interface CreateReturnRequest {
  erpOrderId: string;
  storeOrderNumber: string;
  lines: ReturnLineRequest[];
  reason: string;
  preferredResolution: "refund" | "replace";
  /** Refunds go to the original M-Pesa number (§6). */
  refundPhone: string;
  refundAmount: number;
  note?: string;
  /** Store links to the customer's photos of a fault; the ERP fetches them with the store key. */
  photoUrls?: string[];
}

export interface ErpReturnRef {
  returnId: string;
  number: string;
}

export type ErpReturnState = "requested" | "approved" | "received" | "refunded" | "replaced" | "declined";

export interface ErpReturnEvent {
  returnId: string;
  state: ErpReturnState;
  creditNote?: string;
  refundStatus?: "awaiting_approval" | "approved" | "sent" | "completed";
  note?: string;
}

/** POST /promo-codes/check: what a code takes off these lines now (nothing is held or used). */
export type PromoCheck =
  | { valid: true; code: string; description?: string; discount: number; lines: { productId: string; unitId?: string; quantity: number; unitPrice: number; discount: number }[]; total: number }
  | { valid: false; code: string; reason: string; message: string };
