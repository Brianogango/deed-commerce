"use client";

import Link from "@/components/StoreLink";
import { announceDeliveryFee } from "@/components/checkout/ChosenDelivery";
import { type FormEvent, type ReactNode, startTransition, useActionState, useEffect, useRef, useState } from "react";

import { type CheckoutState, placeOrderAction } from "@/app/[lang]/checkout/actions";
import { type DeliveryRate, matchesRate, nearRate } from "@/lib/erp/delivery-rates";
import { useLang } from "@/components/LangProvider";
import { nationalPhone, normaliseKenyanPhone } from "@/lib/phone";

import { fill } from "./fill";
import { Kes } from "./Kes";

interface LocationOption {
  id: string;
  name: string;
  address: string;
  town: string;
  hours: string;
  kind: "shop" | "xpress";
  /** "Open today 08:30–18:30 · Ready today", "Closed today · Ready Monday from 09:00" (lib/hours.ts). */
  status: string;
}

interface Props {
  phoneMasked: string;
  defaultMpesaPhone: string;
  defaultName: string;
  /** The customer's default saved address (A3.11), to start the delivery form with. */
  savedAddress?: { recipient: string; phone: string; town: string; street: string; landmark: string | null };
  email?: string;
  subtotal: number;
  /** VAT if the customer ticks "Add VAT": 16% per line, as the ERP rounds it (lib/business/vat.ts). */
  vat: number;
  deliveryFee: number;
  /** Delivery areas with their own fees (from the ERP). Empty: the flat `deliveryFee`. */
  deliveryRates?: DeliveryRate[];
  /** Something is ordered in: working days until it is all ready ("2–3"). */
  readyIn?: string | null;
  locations: LocationOption[];
  /** A Deed Xpress point picked on the map (?point=): Xpress is chosen with it. */
  initialPointId?: string;
  icons: { check: ReactNode; shield: ReactNode; alert: ReactNode; shop: ReactNode; point: ReactNode; truck: ReactNode };
  /** Lipa Pole Pole is offered when the cart is a single laptop it can save for. */
  lppHref?: string;
  /** Pay later (A3.8): offered only when a licensed partner accepts this basket. */
  payLater?: { partnerId: string; partnerName: string };
  /** Without a partner for this basket: why Financing can't be picked ("Coming soon"). */
  financingNote?: string;
  /** Signed in by email or Google with no phone on the account: ask one for SMS updates. */
  needsPhone?: boolean;
  /** Google sign-in is set up (else guests are told to sign in with email). */
  googleOn?: boolean;
  /** Connected to a test ERP: M-Pesa prompts still reach real phones, so say so. */
  testSite?: boolean;
  /** Not signed in: the guest gives a name and M-Pesa number here; card and financing need a sign-in. */
  guestSignInHref?: string;
  /** False until a card provider is set up: Card shows "Coming soon". */
  cardOn?: boolean;
  /** Chosen on the cart. */
  initialFulfilment?: "collect" | "delivery";
  initialMethod?: "mpesa" | "card" | "paylater";
  /** False while the ERP sends no M-Pesa prompts: the provider's page takes M-Pesa too. */
  mpesaOn?: boolean;
  t: Record<keyof (typeof import("@/lib/i18n/en"))["en"]["checkout"], string>;
}

/** "ready in 1 working days" → "ready in 1 working day". */
const oneDay = (s: string) => s.replace(/\b1 working days\b/, "1 working day").replace(/\bsiku 1 za kazi\b/, "siku 1 ya kazi");

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const kes = (n: number) => `KES ${KES.format(n)}`;

/**
 * One-page checkout (A2.4, A2.5): phone, how you get it, receipt, pay.
 * "Pay" creates the ERP order and the stock hold, then requests the M-Pesa
 * prompt through the ERP, or opens the card provider's hosted page. Payment
 * methods are shown by eligibility: Lipa Pole Pole only for a single laptop.
 */
export function CheckoutForm({ phoneMasked, defaultMpesaPhone, defaultName, savedAddress, email, subtotal, vat, deliveryFee, deliveryRates = [], readyIn, locations, icons, lppHref, payLater, financingNote, guestSignInHref, needsPhone = false, googleOn = true, testSite = false, cardOn = true, mpesaOn = true, initialPointId, initialFulfilment = "collect", initialMethod = "mpesa", t }: Props) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrderAction, { errors: {} });
  const shops = locations.filter((l) => l.kind === "shop");
  const points = locations.filter((l) => l.kind === "xpress");
  const startPoint = points.find((p) => p.id === initialPointId);
  // Collection stays on offer on a closed day (ready the next open day); only no points at all leaves delivery.
  const [mode, setMode] = useState<"shop" | "xpress" | "delivery">(initialFulfilment === "delivery" || !locations.length ? "delivery" : startPoint || !shops.length ? "xpress" : "shop");
  const fulfilment = mode === "delivery" ? "delivery" : "collect";
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [pointId, setPointId] = useState(startPoint?.id ?? (points.length === 1 ? points[0]!.id : ""));
  const [pointQuery, setPointQuery] = useState("");
  const [collectorWho, setCollectorWho] = useState<"me" | "other">("me");
  const locationId = mode === "shop" ? shopId : mode === "xpress" ? pointId : "";
  const q = pointQuery.trim().toLowerCase();
  const shownPoints = q ? points.filter((p) => `${p.name} ${p.address} ${p.town}`.toLowerCase().includes(q)) : points;
  const [receipt, setReceipt] = useState<"personal" | "business">("personal");
  // Prices are without VAT; the customer adds 16% on the items only if they want it.
  const [addVat, setAddVat] = useState(false);
  const [method, setMethod] = useState<"mpesa" | "card" | "paylater">(initialMethod);
  const guest = Boolean(guestSignInHref);
  const partner = (s: string) => s.replaceAll("{partner}", payLater?.partnerName ?? "");
  const sw = useLang() === "sw";
  const [phoneIssue, setPhoneIssue] = useState(false);
  const [receiptName, setReceiptName] = useState(defaultName);
  const [guestNumber, setGuestNumber] = useState("");
  // A separate recipient can override the guest contact without losing it on pickup.
  const [recipient, setRecipient] = useState<string | undefined>(savedAddress?.recipient);
  const [recipientPhone, setRecipientPhone] = useState<string | undefined>(savedAddress ? nationalPhone(savedAddress.phone) : undefined);
  const e = state.errors;
  const byArea = deliveryRates.length > 0;
  const [rateId, setRateId] = useState("");
  const [areaQuery, setAreaQuery] = useState("");
  const rate = deliveryRates.find((r) => r.id === rateId);
  const aq = areaQuery.trim().toLowerCase();
  // Places that start with what's typed come first; at most 8, and the chosen one stays in view.
  // Nothing matches exactly? Show places a typo away ("kilimni" → Kilimani) rather than "we don't deliver".
  const exactRates = aq ? deliveryRates.filter((r) => matchesRate(r, aq)) : [];
  const closeRates = aq && !exactRates.length ? deliveryRates.filter((r) => nearRate(r, aq)) : [];
  const shownRates = (exactRates.length ? exactRates : closeRates)
    .sort((a, b) => Number(!a.place.toLowerCase().startsWith(aq)) - Number(!b.place.toLowerCase().startsWith(aq)) || a.price - b.price)
    .slice(0, 8);
  const areaStatus = !aq
    ? ""
    : exactRates.length === 1
      ? t.areaFound
      : exactRates.length
        ? t.areasFound.replace("{n}", String(exactRates.length))
        : closeRates.length
          ? t.areasClose
          : t.noArea;
  if (rate && !shownRates.includes(rate)) shownRates.unshift(rate);
  const fromFee = byArea ? Math.min(...deliveryRates.map((r) => r.price)) : deliveryFee;
  const fee = fulfilment === "delivery" ? (byArea ? (rate?.price ?? 0) : deliveryFee) : 0;
  // The order summary beside the form shows the same fee and total as the Pay button.
  useEffect(() => {
    announceDeliveryFee(fulfilment === "delivery" && byArea && rate ? rate.price : null);
  }, [fulfilment, byArea, rate]);
  const needsArea = fulfilment === "delivery" && byArea && !rate;
  const areaPrompt = sw ? "Chagua eneo" : "Choose area";
  const total = state.newTotal ?? subtotal + fee + (addVat ? vat : 0);
  // Ordered in: working days. Otherwise each point's own line says when (opening hours, cut-off, holidays).
  const express = readyIn === "express";
  const orderedIn = express ? (sw ? "Tutathibitisha muda wa kuchukua kwa SMS" : "We’ll confirm pickup time by SMS") : readyIn ? oneDay(t.readyInDays.replace("{d}", readyIn)) : null;
  const formRef = useRef<HTMLFormElement>(null);

  // Submitting through onSubmit, not the form action alone, so React does not
  // reset the form: after an error the address, email and KRA PIN stay typed.
  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (needsArea) {
      formRef.current?.querySelector<HTMLInputElement>("#areaSearch")?.focus();
      return;
    }
    const data = new FormData(ev.currentTarget);
    startTransition(() => action(data));
  };

  // After an error, bring the first problem into view (the Pay button is often
  // in the bar at the bottom of a phone, far from the field) and focus it.
  useEffect(() => {
    if (!Object.keys(state.errors).length) return;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], .notice-error, .error');
    if (!first) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    if (!first.matches("input, select, textarea")) first.tabIndex = -1;
    first.focus({ preventScroll: true });
  }, [state]);

  const err = (k: keyof typeof e) =>
    e[k] ? (
      <span className="error" id={`err-${k}`}>
        {e[k]}
      </span>
    ) : null;
  const inv = (k: keyof typeof e) => (e[k] ? { "aria-invalid": true as const, "aria-describedby": `err-${k}` } : {});

  return (
    <form ref={formRef} action={action} onSubmit={submit} className="checkout-steps" noValidate>
      <input type="hidden" name="expectedTotal" value={total} />

      {e.form ? (
        <div className="notice notice-error" role="alert">
          {icons.alert}
          <span>{e.form}</span>
        </div>
      ) : null}

      <section className={`step${guest ? "" : " is-done"}`} aria-labelledby="step-you">
        <span className="step-num">{guest ? "1" : icons.check}</span>
        <h2 id="step-you">{t.yourDetails}</h2>
        {guest ? (
          <a className="step-summary text-link" href={guestSignInHref}>
            {t.haveAccount}
          </a>
        ) : (
          <span className="step-summary">
            {phoneMasked} · {t.verified}
          </span>
        )}
        <div className="step-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="contactName">{t.yourName}</label>
              <input id="contactName" name="contactName" value={receiptName} onChange={(ev) => setReceiptName(ev.target.value)} autoComplete="name" required {...inv("contactName")} />
              {err("contactName")}
            </div>
            {needsPhone ? (
              <div className="field">
                <label htmlFor="contactPhone">{t.contactPhone}</label>
                <input id="contactPhone" name="contactPhone" type="tel" inputMode="tel" placeholder="0712 345 678" autoComplete="tel" required {...inv("contactPhone")} />
                {err("contactPhone")}
              </div>
            ) : null}
            {guest ? (
              <div className="field">
                <label htmlFor="guestPhone">{t.guestPhone}</label>
                <input id="guestPhone" name="guestPhone" type="tel" inputMode="tel" placeholder="0712 345 678" autoComplete="tel" required
                  value={guestNumber}
                  onChange={(ev) => {
                    setGuestNumber(ev.target.value);
                    if (normaliseKenyanPhone(ev.target.value) || !ev.target.value) setPhoneIssue(false);
                  }}
                  onBlur={(ev) => setPhoneIssue(Boolean(ev.target.value && !normaliseKenyanPhone(ev.target.value)))}
                  {...(phoneIssue && !e.mpesaPhone ? { "aria-invalid": true, "aria-describedby": "phone-help" } : inv("mpesaPhone"))} />
                {phoneIssue && !e.mpesaPhone ? <span className="error" id="phone-help" role="alert">
                  {sw ? "Weka nambari ya simu ya Kenya, kama 0712 345 678." : "Enter a Kenyan mobile number, for example 0712 345 678."}
                </span> : null}
                {err("mpesaPhone")}
              </div>
            ) : null}
            <div className={`field${guest || needsPhone ? " full" : ""}`}>
              <label htmlFor="email">{t.email}</label>
              <input id="email" name="email" type="email" defaultValue={email} autoComplete="email" {...inv("email")} />
              {err("email")}
            </div>
          </div>
          {guest ? <p className="t-small t-muted">{t.guestNote}</p> : null}
          {needsPhone ? <p className="t-small t-muted">{t.contactPhoneNote}</p> : null}
        </div>
      </section>

      <section className="step" aria-labelledby="step-get">
        <span className="step-num">2</span>
        <h2 id="step-get">{t.howGet}</h2>
        <div className="step-body">
          <div className="segments get-modes" role="radiogroup" aria-label={t.collectOrDeliver}>
            {shops.length || !points.length ? (
              <label className="segment">
                <input type="radio" name="choice" value="shop" checked={mode === "shop"} onChange={() => setMode("shop")} disabled={!shops.length} />
                <span className="segment-label">{icons.shop} {t.modeShop}</span>
                <span className="segment-delta">{shops.length ? t.modeShopHint : t.collectUnavailable}</span>
              </label>
            ) : null}
            {points.length ? (
              <label className="segment">
                <input type="radio" name="choice" value="xpress" checked={mode === "xpress"} onChange={() => setMode("xpress")} />
                <span className="segment-label">{icons.point} {t.modeXpress}</span>
                <span className="segment-delta">{t.modeXpressHint}</span>
              </label>
            ) : null}
            <label className="segment">
              <input type="radio" name="choice" value="delivery" checked={mode === "delivery"} onChange={() => setMode("delivery")} />
              <span className="segment-label">{icons.truck} {t.delivery}</span>
              <span className="segment-delta">{byArea ? t.fromFee.replace("{fee}", kes(fromFee)) : kes(deliveryFee)} · {t.modeDeliveryHint}</span>
            </label>
          </div>
          <input type="hidden" name="fulfilment" value={fulfilment} />
          <input type="hidden" name="locationId" value={locationId} />

          {mode === "shop" ? (
            <fieldset className="option-cards">
              {shops.length > 1 ? <legend className="field-legend">{t.chooseShop}</legend> : null}
              {shops.map((l) => (
                <label key={l.id} className="option-card">
                  <input type="radio" name="shop" value={l.id} checked={shopId === l.id} onChange={() => setShopId(l.id)} />
                  <span className="option-text">
                    <strong>{l.name}</strong>
                    <span className="t-muted">{l.address}</span>
                    {l.hours ? <span className="t-muted">{l.hours}</span> : null}
                    <span className="t-cyan">{orderedIn ?? l.status}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {mode === "xpress" ? (
            <fieldset className="point-picker">
              <legend className="field-legend">{t.choosePoint}</legend>
              {points.length > 4 ? (
                <div className="field">
                  <label htmlFor="pointSearch" className="visually-hidden">{t.findPoint}</label>
                  <input id="pointSearch" type="search" value={pointQuery} onChange={(ev) => setPointQuery(ev.target.value)} placeholder={t.findPoint} autoComplete="off" />
                  <span className="t-small t-muted" aria-live="polite">{t.pointsFound.replace("{n}", String(shownPoints.length))}</span>
                </div>
              ) : null}
              <div className="option-cards point-list">
                {shownPoints.map((l) => (
                  <label key={l.id} className="option-card">
                    <input type="radio" name="point" value={l.id} checked={pointId === l.id} onChange={() => setPointId(l.id)} />
                    <span className="option-text">
                      <strong>{l.name}</strong>
                      <span className="t-muted">{l.address} · {l.town}</span>
                      {l.status ? <span className="t-muted">{l.status}</span> : null}
                    </span>
                  </label>
                ))}
                {q && !shownPoints.length ? <p className="t-small t-muted">{t.noPoints}</p> : null}
              </div>
              <a href="/xpress" className="text-link t-small">{t.seeMap}</a>
            </fieldset>
          ) : null}
          {err("locationId")}

          {mode !== "delivery" ? (
            <fieldset className="collector">
              <legend className="field-legend">{t.whoCollects}</legend>
              <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }} role="radiogroup">
                <label className="segment">
                  <input type="radio" name="collectorWho" value="me" checked={collectorWho === "me"} onChange={() => setCollectorWho("me")} />
                  <span className="segment-label">{t.me}</span>
                </label>
                <label className="segment">
                  <input type="radio" name="collectorWho" value="other" checked={collectorWho === "other"} onChange={() => setCollectorWho("other")} />
                  <span className="segment-label">{t.someoneElse}</span>
                </label>
              </div>
              {collectorWho === "other" ? (
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="collectorName">{t.collectorName}</label>
                    <input id="collectorName" name="collectorName" autoComplete="off" {...inv("collectorName")} />
                    {err("collectorName")}
                  </div>
                  <div className="field">
                    <label htmlFor="collectorPhone">{t.collectorPhone}</label>
                    <input id="collectorPhone" name="collectorPhone" type="tel" inputMode="tel" placeholder="0712 345 678" autoComplete="off" {...inv("collectorPhone")} />
                    {err("collectorPhone")}
                  </div>
                </div>
              ) : null}
              <p className="t-small t-muted">{collectorWho === "other" ? t.collectNoteOther : t.collectNote}</p>
            </fieldset>
          ) : null}

          <fieldset disabled={mode !== "delivery"} hidden={mode !== "delivery"} aria-label={t.delivery}>
            <div style={{ display: "grid", gap: "var(--s3)" }}>
              {byArea ? (
                <fieldset className="point-picker area-picker">
                  <legend className="field-legend">{t.deliveryWhere}</legend>
                  <div className="field">
                    <label htmlFor="areaSearch" className="visually-hidden">{t.findArea}</label>
                    <input id="areaSearch" type="search" value={areaQuery} onChange={(ev) => { setAreaQuery(ev.target.value); setRateId(""); }} placeholder={t.findArea} autoComplete="off" {...inv("rateId")} />
                    <span className="t-small t-muted" aria-live="polite">
                      {aq ? areaStatus : rate ? "" : t.areaHint}
                    </span>
                  </div>
                  {shownRates.length ? (
                    <div className="option-cards point-list">
                      {shownRates.map((r) => (
                        <label key={r.id} className="option-card area-option">
                          <input type="radio" name="rateId" value={r.id} checked={rateId === r.id} onChange={() => setRateId(r.id)} />
                          <span className="option-text">
                            <strong>{r.place}</strong>
                            <span className="t-muted">
                              {r.serviceLabel} · {readyIn ? t.etaOnceReady.replace("{eta}", r.eta.toLowerCase()) : r.eta} · {r.region}
                            </span>
                          </span>
                          <span className="area-price">{kes(r.price)}</span>
                        </label>
                      ))}
                    </div>
                  ) : null}
                  {err("rateId")}
                </fieldset>
              ) : null}
              <p className="t-small t-muted">
                {byArea ? t.deliveryAreaRates : t.deliveryArea}
                {/* Ordered in: the rider's time counts from when it is ready, said once and plainly. */}
                {express ? (sw ? " Tutathibitisha muda wa kuletewa kulingana na eneo lako na upatikanaji wa bidhaa." : " We’ll confirm delivery time based on stock and your location.") : readyIn ? ` ${oneDay(t.readyFirst.replace("{d}", readyIn))}` : ""}
              </p>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="recipient">{t.rider}</label>
                  <input id="recipient" name="recipient" value={recipient ?? receiptName ?? ""} onChange={(ev) => setRecipient(ev.target.value)} autoComplete="name" {...inv("recipient")} />
                  {err("recipient")}
                </div>
                <div className="field">
                  <label htmlFor="addressPhone">{t.theirPhone}</label>
                  <input id="addressPhone" name="addressPhone" type="tel" inputMode="tel" value={recipientPhone ?? (guest ? guestNumber : defaultMpesaPhone)} onChange={(ev) => setRecipientPhone(ev.target.value)} autoComplete="tel" {...inv("phone")} />
                  {err("phone")}
                </div>
                {byArea ? (
                  <input type="hidden" name="county" value={rate?.region ?? "Kenya"} />
                ) : (
                  <div className="field">
                    <label htmlFor="county">{t.county}</label>
                    <select id="county" name="county" defaultValue="Nairobi" {...inv("county")}>
                      <option>Nairobi</option>
                    </select>
                    {err("county")}
                  </div>
                )}
                <div className={`field${byArea ? " full" : ""}`}>
                  <label htmlFor="town">{t.town}</label>
                  <input key={rate?.id ?? "town"} id="town" name="town" defaultValue={rate?.place ?? savedAddress?.town} placeholder={t.townHint} autoComplete="address-level2" {...inv("town")} />
                  {err("town")}
                </div>
                <div className="field full">
                  <label htmlFor="street">{t.street}</label>
                  <input id="street" name="street" defaultValue={savedAddress?.street} autoComplete="address-line1" {...inv("street")} />
                  {err("street")}
                </div>
                <div className="field full">
                  <label htmlFor="building">{t.building}</label>
                  <input id="building" name="building" placeholder={t.buildingHint} autoComplete="address-line2" />
                </div>
                <div className="field full">
                  <label htmlFor="landmark">{t.landmark}</label>
                  <input id="landmark" name="landmark" defaultValue={savedAddress?.landmark ?? undefined} placeholder={t.landmarkHint} />
                </div>
                <div className="field full">
                  <label htmlFor="instructions">{t.instructions}</label>
                  <textarea id="instructions" name="instructions" rows={2} maxLength={300} placeholder={t.instructionsHint} />
                </div>
              </div>
            </div>
          </fieldset>
        </div>
      </section>

      <section className="step" aria-labelledby="step-receipt">
        <span className="step-num">3</span>
        <h2 id="step-receipt">{t.receipt}</h2>
        <div className="step-body">
          <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }} role="radiogroup" aria-label={t.receiptType}>
            <label className="segment">
              <input type="radio" name="receipt" value="personal" checked={receipt === "personal"} onChange={() => setReceipt("personal")} />
              <span className="segment-label">{t.personal}</span>
              <span className="segment-delta">{t.personalHint}</span>
            </label>
            <label className="segment">
              <input type="radio" name="receipt" value="business" checked={receipt === "business"} onChange={() => setReceipt("business")} />
              <span className="segment-label">{t.business}</span>
              <span className="segment-delta">{t.businessHint}</span>
            </label>
          </div>
          <label className="check-row vat-choice">
            <input type="checkbox" name="addVat" value="yes" checked={addVat} onChange={(ev) => setAddVat(ev.target.checked)} />
            <span>
              {t.addVat.replace("{amount}", kes(vat))}
              <span className="t-small t-muted">{t.addVatHint}</span>
            </span>
          </label>
          {receipt === "business" ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="companyName">{t.company}</label>
                <input id="companyName" name="companyName" autoComplete="organization" {...inv("companyName")} />
                {err("companyName")}
              </div>
              <div className="field">
                <label htmlFor="kraPin">{t.kraPin}</label>
                <input id="kraPin" name="kraPin" placeholder="P051234567X" autoCapitalize="characters" {...inv("kraPin")} />
                {err("kraPin")}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="step is-active" aria-labelledby="step-pay">
        <span className="step-num">4</span>
        <h2 id="step-pay">{t.pay}</h2>
        <span className="step-summary">{method === "card" ? t.card : method === "paylater" ? t.payLater : t.mpesa}</span>
        <div className="step-body">
          <div className="segments pay-methods" role="radiogroup" aria-label={t.payHow}>
            {mpesaOn ? (
            <label className="segment">
              <input type="radio" name="method" value="mpesa" checked={method === "mpesa"} onChange={() => setMethod("mpesa")} />
              <span className="segment-label">{t.mpesa}</span>
              <span className="segment-delta">{t.mpesaHint}</span>
            </label>
            ) : null}
            {lppHref ? (
              <a className="segment" href={lppHref}>
                <span className="segment-label">{t.lpp}</span>
                <span className="segment-delta">{t.lppHint}</span>
              </a>
            ) : null}
            {/* Card shows only once a card provider is set up: no "Coming soon" at the moment of paying. */}
            {cardOn ? (
              <label className={`segment${guest ? " is-soon" : ""}`}>
                <input type="radio" name="method" value="card" checked={method === "card"} onChange={() => setMethod("card")} disabled={guest} />
                <span className="segment-label">{t.card}</span>
                <span className="segment-delta">{guest ? <a href={guestSignInHref}>{googleOn ? t.signInToUse : t.signInToUseEmail}</a> : t.cardHint}</span>
              </label>
            ) : null}
            {payLater && !guest ? (
              <label className="segment">
                <input type="radio" name="method" value="paylater" checked={method === "paylater"} onChange={() => setMethod("paylater")} />
                <span className="segment-label">{t.payLater}</span>
                <span className="segment-delta">{partner(t.payLaterHint)}</span>
              </label>
            ) : financingNote ? (
              <label className="segment is-soon">
                <input type="radio" name="method" value="paylater" disabled />
                <span className="segment-label">{t.payLater}</span>
                <span className="segment-delta">{financingNote}</span>
              </label>
            ) : null}
          </div>
          {method === "paylater" && payLater ? <input type="hidden" name="partnerId" value={payLater.partnerId} /> : null}
          {method === "mpesa" && testSite ? <p className="notice notice-warning t-small" role="note">{t.testMpesa}</p> : null}
          {method === "mpesa" && !testSite && guest ? <p className="t-small t-muted">{t.guestPrompt}</p> : null}
          {method === "mpesa" && !testSite && !guest ? (
            <div className="field">
              <label htmlFor="mpesaPhone">{t.mpesaNumber}</label>
              <input id="mpesaPhone" name="mpesaPhone" type="tel" inputMode="tel" defaultValue={defaultMpesaPhone} placeholder={needsPhone ? t.mpesaSameAsAbove : undefined} autoComplete="tel" {...inv("mpesaPhone")} />
              {err("mpesaPhone")}
            </div>
          ) : null}
          <button type="submit" className="btn btn-primary btn-lg btn-block pay-btn" disabled={pending || (!needsArea && testSite && method === "mpesa")} aria-busy={pending}>
            {pending ? (
              <>
                <span className="btn-spinner" aria-hidden="true" /> {t.holding}
              </>
            ) : needsArea ? areaPrompt : method === "card" ? (
              fill(t.payCard, "amount", <Kes value={total} />)
            ) : method === "paylater" ? (
              partner(t.payLaterBtn)
            ) : (
              fill(t.payAmount, "amount", <Kes value={total} />)
            )}
          </button>
          {/* The Consumer Protection Act: a clear chance to check, correct and accept or decline just before the agreement. */}
          <p className="t-small t-muted checkout-accept">
            {t.acceptCheck} {t.accept} <Link href="/terms" target="_blank" rel="noopener">{t.acceptTerms}</Link> {t.acceptAnd} <Link href="/privacy" target="_blank" rel="noopener">{t.acceptPrivacy}</Link>.
          </p>
          <p className="notice notice-info">
            {icons.shield}
            <span>
              {method === "card" ? t.cardNote : method === "paylater" ? partner(t.payLaterNote) : t.mpesaNote}
            </span>
          </p>
        </div>
      </section>

      <div className="buy-bar" role="region" aria-label={t.pay}>
        <div className="buy-bar-price">
          <span className="t-small t-muted">{t.total}</span>
          <Kes value={total} className="price" />
          {needsArea ? <span className="t-small"> + {t.delivery}</span> : null}
        </div>
        <button type="submit" className="btn btn-primary" disabled={pending || (!needsArea && testSite && method === "mpesa")} aria-busy={pending}>
          {pending ? t.holdingShort : needsArea ? areaPrompt : method === "card" ? t.payByCard : method === "paylater" ? partner(t.payLaterBtn) : fill(t.payAmount, "amount", <Kes value={total} />)}
        </button>
      </div>
    </form>
  );
}
