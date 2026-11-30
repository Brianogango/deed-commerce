import type { ReturnState } from "@prisma/client";

import type { Lang } from "./i18n/config";

/** Return states as the customer sees them, in both languages. */
export const RETURN_LABEL: Record<Lang, Record<ReturnState, string>> = {
  en: { REQUESTED: "Requested", APPROVED: "Approved", RECEIVED: "Received", REFUNDED: "Refunded", REPLACED: "Replaced", PARTLY_REFUNDED: "Partly refunded", DECLINED: "Declined", CLOSED: "Closed" },
  sw: { REQUESTED: "Imeombwa", APPROVED: "Imeidhinishwa", RECEIVED: "Imepokelewa", REFUNDED: "Pesa zimerejeshwa", REPLACED: "Imebadilishwa", PARTLY_REFUNDED: "Sehemu ya pesa imerejeshwa", DECLINED: "Imekataliwa", CLOSED: "Imefungwa" },
};
