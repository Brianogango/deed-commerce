import type { DeliveryRate } from "@/lib/erp/delivery-rates";
import { formatKes } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { RENEWED_RETURN_DAYS, RETURN_WINDOW_DAYS } from "@/lib/return-rules";

/**
 * The home page's questions, answered before a shopper has to ask (reliability, paying, delivery outside
 * Nairobi, returns, trade-in, business invoices). Delivery fees come from the ERP's rates by place, so the
 * answer is never a made-up figure; without rates it gives the flat Nairobi fee checkout charges.
 */
export interface HomeFaq {
  q: string;
  a: string;
  /** A page with the detail. */
  href?: string;
}

export interface DeliverySummary {
  /** Cheapest rider fee (Nairobi and nearby). */
  rider?: number;
  /** Cheapest courier fee (upcountry). */
  courier?: number;
  /** Places the ERP delivers to by courier. */
  courierPlaces: number;
}

export function deliverySummary(rates: DeliveryRate[]): DeliverySummary {
  const min = (list: DeliveryRate[]) => (list.length ? Math.min(...list.map((r) => r.price)) : undefined);
  const riders = rates.filter((r) => r.service === "rider");
  const couriers = rates.filter((r) => r.service === "courier");
  return { rider: min(riders), courier: min(couriers), courierPlaces: couriers.length };
}

export function homeFaqs(lang: Lang, d: DeliverySummary, flatFee: number, warrantyMonths: number): HomeFaq[] {
  const kes = (n: number) => formatKes(n);
  const days = RENEWED_RETURN_DAYS;
  const newDays = RETURN_WINDOW_DAYS;
  if (lang === "sw") {
    const delivery =
      d.courier !== undefined
        ? `Ndiyo. Tunatuma kwa courier hadi maeneo ${d.courierPlaces} nchini Kenya, kuanzia ${kes(d.courier)}${d.rider !== undefined ? `; Nairobi kwa mpanda pikipiki wa Deed kuanzia ${kes(d.rider)}, siku hiyo hiyo` : ""}. Unaona gharama kamili ya eneo lako wakati wa kulipa, kabla ya kulipa. Au chukua bure dukani kwetu Nairobi.`
        : `Nairobi tunaleta kwa ${kes(d.rider ?? flatFee)}. Kwa maeneo mengine, tuandikie WhatsApp na tutakuambia gharama na muda kabla hujalipa. Au chukua bure dukani kwetu Nairobi.`;
    return [
      { q: "Nitajuaje kuwa laptop iliyofanywa upya ni imara?", a: `Kila laptop iliyofanywa upya hupimwa kwenye benchi letu kabla ya kuuzwa. Ukurasa wake unaonyesha daraja lake, afya ya betri na kila kipimo ilichopita au kushindwa, kwa kifaa hicho hasa, si modeli tu. Inakuja na dhamana ya Deed ya miezi ${warrantyMonths}.`, href: "/help/grades" },
      { q: "Ninalipaje?", a: "Kwa M-Pesa wakati wa kulipa: ujumbe unakuja kwenye simu yako na unaweka PIN yako. Unaweza pia kulipa dukani. Kwa Lipa Pole Pole unaweka akiba kidogo kidogo kwa M-Pesa, kisha unachukua ikishalipwa yote; bei ikishuka, unalipa kidogo.", href: "/lipa-pole-pole" },
      { q: "Mnatuma nje ya Nairobi?", a: delivery, href: "/help#collection" },
      { q: "Nikibadili nia je?", a: `Rudisha laptop iliyopimwa upya ndani ya siku ${days} kwa sababu yoyote, kama ulivyoipokea pamoja na vifaa vyake, urejeshewe pesa zote au upate kifaa kingine. Bidhaa mpya zilizofungwa za stoo ya Deed zinarudishwa bila kufunguliwa ndani ya siku ${newDays}; bidhaa tunazokuagizia kutoka kwa msambazaji zinarudishwa zikiwa na hitilafu au zisipolingana na maelezo. Baada ya hapo, hitilafu zinashughulikiwa na dhamana (miezi ${warrantyMonths} kwa laptop zilizopimwa upya) na Deed inazitengeneza.`, href: "/help#returns" },
      { q: "Mnachukua laptop yangu ya zamani?", a: "Ndiyo. Jibu maswali machache upate bei mtandaoni, kisha tunaikagua dukani. Unaitoa kwenye laptop yako inayofuata au tunakulipa kwa M-Pesa.", href: "/trade-in" },
      { q: "Mnauzia biashara kwa ankara?", a: "Ndiyo. Biashara zinapata nukuu, idhini na LPO, na ankara za kodi kupitia KRA eTIMS.", href: "/business" },
    ];
  }
  const delivery =
    d.courier !== undefined
      ? `Yes. We send by courier to ${d.courierPlaces} places across Kenya, from ${kes(d.courier)}${d.rider !== undefined ? `; in Nairobi a Deed rider brings it the same day, from ${kes(d.rider)}` : ""}. You see the exact fee for your area at checkout, before you pay. Or collect free at our Nairobi shop.`
      : `In Nairobi we deliver for ${kes(d.rider ?? flatFee)}. For anywhere else, message us on WhatsApp and we'll tell you the fee and how long it takes before you pay. Or collect free at our Nairobi shop.`;
  return [
    { q: "How do I know a renewed laptop is reliable?", a: `Every renewed laptop is tested on our bench before it's listed. Its page shows its grade, battery health and every check it passed or failed, for that exact machine, not just the model. It comes with a ${warrantyMonths}-month Deed warranty.`, href: "/help/grades" },
    { q: "How do I pay?", a: "By M-Pesa at checkout: a prompt comes to your phone and you enter your PIN. You can also pay at the shop. With Lipa Pole Pole you save for it in M-Pesa top-ups and collect when it's paid; if the price drops meanwhile, you pay less.", href: "/lipa-pole-pole" },
    { q: "Do you deliver outside Nairobi?", a: delivery, href: "/help#collection" },
    { q: "What if I change my mind?", a: `Return a renewed laptop within ${days} days for any reason, as you received it with its accessories, for a full refund or another unit. Sealed new items from Deed's own stock can be returned unopened within ${newDays} days; items ordered in for you from a supplier are returned if faulty or not as described. After that, faults are covered by the warranty (${warrantyMonths} months on renewed laptops) and Deed repairs them.`, href: "/help#returns" },
    { q: "Do you take trade-ins?", a: "Yes. Answer a few questions for an offer online, then we inspect it in the shop. Take it off your next laptop or get paid by M-Pesa.", href: "/trade-in" },
    { q: "Can my business buy on invoice?", a: "Yes. Businesses get quotes, approvals and LPOs, and tax invoices through KRA eTIMS.", href: "/business" },
  ];
}
