import { getLocations } from "@/lib/erp/client";
import { site } from "@/lib/site";
import { loadStoreProfile } from "@/lib/store-profile";
import { storesLd } from "@/lib/structured-data";

/**
 * Who the customer is buying from, for the terms, the privacy policy and the order email: the Consumer
 * Protection Act expects an online seller to say so before the sale and in the copy it sends. The address is
 * the one in the ERP's Company details (or LEGAL_ADDRESS) when that says more than the town, else the shop's own from the ERP.
 */
export interface Seller {
  name: string;
  address: string;
  phone: string;
  email: string;
  /** Company registration number (COMPANY_REGISTRATION), when set. */
  registration: string;
}

export async function seller(): Promise<Seller> {
  await loadStoreProfile();
  const bare = /^nairobi,?\s*(kenya)?$/i.test(site.legal.address);
  const shop = bare ? (await getLocations().catch(() => [])).find((l) => storesLd([l]).length) : undefined;
  return {
    name: site.legal.name,
    address: shop ? `${shop.address}, ${shop.town}, Kenya` : site.legal.address,
    phone: site.phoneDisplay,
    email: site.email,
    registration: site.legal.registration,
  };
}
