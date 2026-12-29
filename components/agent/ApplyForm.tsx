"use client";

import { useActionState, useState, useTransition } from "react";

import { type ApplyState, sendPayoutCodeAction, submitApplicationAction, verifyPayoutCodeAction } from "@/app/[lang]/xpress/apply/actions";
import { useLang } from "@/components/LangProvider";
import { PhotoPicker } from "@/components/PhotoPicker";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    steps: ["Shop", "Owner", "Documents"],
    stepsLabel: "Steps",
    shopName: "Shop name",
    shopNamePh: "e.g. Mwiki Mobile & Accessories",
    location: "Location",
    locationPh: "Road, area and town, e.g. Mwiki Rd, Kasarani",
    pin: "Use my location",
    pinSet: "pin set",
    pinFailed: "We couldn't get your location; the address is enough.",
    hours: "Opening hours",
    hoursPh: "e.g. Mon–Sat 8:00–20:00",
    shopType: "Shop type",
    choose: "Choose…",
    types: { phones: "Phone and accessories shop", electronics: "Electronics shop", cyber: "Cyber café or printing", pharmacy: "Pharmacy", general: "General shop or kiosk", other: "Something else" } as Record<string, string>,
    shopPhoto: "Photo of the shopfront",
    shopPhotoHint: "the front, with the sign if you have one",
    continue: "Continue",
    back: "‹ Back",
    ownerName: "Full name, as on your ID",
    idNumber: "National ID number",
    kraPinNumber: "KRA PIN",
    kraPinHint: "as on your KRA PIN certificate, like A012345678Z",
    email: "Email (optional)",
    signedInAs: (p: string) => `We'll call you on ${p}, the number you signed in with.`,
    idFront: "National ID · front",
    idBack: "National ID · back",
    kraPin: "KRA PIN certificate",
    permit: "Business permit",
    docHint: "a clear photo or a PDF",
    payout: "M-Pesa number for payouts",
    payoutNote: "Commission is paid only to this number, after it's confirmed.",
    verified: "Verified",
    sendCode: "Send a code",
    sending: "Sending…",
    codeSent: "We've sent a code to that number.",
    code: "Code",
    confirm: "Confirm",
    accept: "I accept the agent agreement and commission terms: KES 100 per collection plus 1.5% of each sale, paid weekly after the return window closes, less 5% withholding tax.",
    submitting: "Submitting…",
    submit: "Submit application",
    fix: "Please check:",
  },
  sw: {
    steps: ["Duka", "Mmiliki", "Hati"],
    stepsLabel: "Hatua",
    shopName: "Jina la duka",
    shopNamePh: "mf. Mwiki Mobile & Accessories",
    location: "Mahali",
    locationPh: "Barabara, eneo na mji, mf. Mwiki Rd, Kasarani",
    pin: "Tumia mahali nilipo",
    pinSet: "mahali pamewekwa",
    pinFailed: "Hatukuweza kupata mahali ulipo; anwani inatosha.",
    hours: "Saa za kufungua",
    hoursPh: "mf. Jumatatu–Jumamosi 8:00–20:00",
    shopType: "Aina ya duka",
    choose: "Chagua…",
    types: { phones: "Duka la simu na vifaa", electronics: "Duka la vifaa vya umeme", cyber: "Cyber au uchapishaji", pharmacy: "Duka la dawa", general: "Duka la jumla au kioski", other: "Kitu kingine" } as Record<string, string>,
    shopPhoto: "Picha ya mbele ya duka",
    shopPhotoHint: "mbele ya duka, na bango kama lipo",
    continue: "Endelea",
    back: "‹ Rudi",
    ownerName: "Jina kamili, kama lilivyo kwenye kitambulisho",
    idNumber: "Namba ya kitambulisho cha taifa",
    kraPinNumber: "KRA PIN",
    kraPinHint: "kama ilivyo kwenye cheti chako cha KRA PIN, kama A012345678Z",
    email: "Barua pepe (si lazima)",
    signedInAs: (p: string) => `Tutakupigia kwa ${p}, namba uliyoingia nayo.`,
    idFront: "Kitambulisho · mbele",
    idBack: "Kitambulisho · nyuma",
    kraPin: "Cheti cha KRA PIN",
    permit: "Kibali cha biashara",
    docHint: "picha iliyo wazi au PDF",
    payout: "Namba ya M-Pesa ya kupokea malipo",
    payoutNote: "Kamisheni inalipwa kwa namba hii tu, baada ya kuthibitishwa.",
    verified: "Imethibitishwa",
    sendCode: "Tuma namba ya siri",
    sending: "Inatuma…",
    codeSent: "Tumetuma namba ya siri kwa namba hiyo.",
    code: "Namba ya siri",
    confirm: "Thibitisha",
    accept: "Nakubali makubaliano ya wakala na masharti ya kamisheni: KES 100 kwa kila uchukuaji pamoja na 1.5% ya kila mauzo, yanalipwa kila wiki baada ya muda wa kurudisha kuisha, ukiondoa kodi ya zuio ya 5%.",
    submitting: "Inatuma…",
    submit: "Tuma maombi",
    fix: "Tafadhali angalia:",
  },
});

/** Become a Deed Xpress agent (A5.1): shop, owner, documents. Reviewed in the ERP. */
export function ApplyForm({ phone, phoneDisplay, types }: { phone: string; phoneDisplay: string; types: readonly string[] }) {
  const t = T[useLang()];
  const [state, action, pending] = useActionState<ApplyState, FormData>(submitApplicationAction, { errors: {} });
  const [step, setStep] = useState(1);
  const [shop, setShop] = useState({ name: "", location: "", hours: "", type: "" });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [shopPhoto, setShopPhoto] = useState(0);
  const [owner, setOwner] = useState({ name: "", id: "", kra: "" });
  const [docs, setDocs] = useState({ idFront: 0, idBack: 0, kraPin: 0, permit: 0 });
  const [payout, setPayout] = useState(phoneDisplay);
  const [token, setToken] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const ownNumber = payout.replace(/\D/g, "").replace(/^0/, "254").replace(/^254/, "+254") === phone;
  const verified = ownNumber || Boolean(token);
  const errors = Object.values(state.errors).filter(Boolean);

  const step1 = shop.name.trim().length >= 2 && shop.location.trim().length >= 3 && shop.hours.trim().length >= 3 && Boolean(shop.type) && shopPhoto > 0;
  const step2 = owner.name.trim().length >= 3 && /^\d{6,9}$/.test(owner.id.replace(/\s/g, "")) && /^[AP]\d{9}[A-Z]$/.test(owner.kra.replace(/[\s-]/g, ""));
  const step3 = Object.values(docs).every((n) => n > 0) && verified;

  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="lat" value={pin?.lat ?? ""} />
      <input type="hidden" name="lng" value={pin?.lng ?? ""} />
      <input type="hidden" name="payoutToken" value={token ?? ""} />
      <ol className="mini-steps" aria-label={t.stepsLabel}>
        {t.steps.map((s, i) => (
          <li key={s} className={step > i + 1 ? "is-done" : step === i + 1 ? "is-now" : ""}>
            <span>{step > i + 1 ? "✓" : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      {errors.length ? (
        <div className="notice notice-error" role="alert">
          <span>
            {t.fix}
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {errors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </span>
        </div>
      ) : null}

      <div hidden={step !== 1} className="stack-3">
        <div className="field">
          <label htmlFor="shopName">{t.shopName}</label>
          <input id="shopName" name="shopName" value={shop.name} onChange={(e) => setShop({ ...shop, name: e.target.value })} placeholder={t.shopNamePh} maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="location">{t.location}</label>
          <input id="location" name="location" value={shop.location} onChange={(e) => setShop({ ...shop, location: e.target.value })} placeholder={t.locationPh} maxLength={160} />
          <span className="hint">
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                navigator.geolocation?.getCurrentPosition(
                  (p) => {
                    setPin({ lat: Number(p.coords.latitude.toFixed(5)), lng: Number(p.coords.longitude.toFixed(5)) });
                    setPinMsg(t.pinSet);
                  },
                  () => setPinMsg(t.pinFailed),
                  { timeout: 8000 },
                )
              }
            >
              {t.pin}
            </button>
            {pinMsg ? ` · ${pinMsg}` : ""}
          </span>
        </div>
        <div className="field">
          <label htmlFor="hours">{t.hours}</label>
          <input id="hours" name="hours" value={shop.hours} onChange={(e) => setShop({ ...shop, hours: e.target.value })} placeholder={t.hoursPh} maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="shopType">{t.shopType}</label>
          <select id="shopType" name="shopType" value={shop.type} onChange={(e) => setShop({ ...shop, type: e.target.value })}>
            <option value="" disabled>
              {t.choose}
            </option>
            {types.map((x) => (
              <option key={x} value={x}>
                {t.types[x]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span style={{ fontWeight: 700, fontSize: 14 }}>{t.shopPhoto}</span>
          <PhotoPicker name="shopPhoto" purpose="agent_shop" min={1} max={1} hint={t.shopPhotoHint} onCount={setShopPhoto} />
        </div>
        <button type="button" className="btn btn-secondary btn-lg btn-block" disabled={!step1} onClick={() => setStep(2)}>
          {t.continue}
        </button>
      </div>

      <div hidden={step !== 2} className="stack-3">
        <div className="field">
          <label htmlFor="ownerName">{t.ownerName}</label>
          <input id="ownerName" name="ownerName" value={owner.name} onChange={(e) => setOwner({ ...owner, name: e.target.value })} autoComplete="name" maxLength={100} />
        </div>
        <div className="field">
          <label htmlFor="idNumber">{t.idNumber}</label>
          <input id="idNumber" name="idNumber" inputMode="numeric" value={owner.id} onChange={(e) => setOwner({ ...owner, id: e.target.value.replace(/[^\d\s]/g, "") })} maxLength={12} />
        </div>
        <div className="field">
          <label htmlFor="kraPinNumber">{t.kraPinNumber}</label>
          <input id="kraPinNumber" name="kraPinNumber" value={owner.kra} onChange={(e) => setOwner({ ...owner, kra: e.target.value.toUpperCase().replace(/[^A-Z0-9\s-]/g, "") })} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={14} aria-describedby="kraPinHint" />
          <span id="kraPinHint" className="hint">{t.kraPinHint}</span>
        </div>
        <div className="field">
          <label htmlFor="email">{t.email}</label>
          <input id="email" name="email" type="email" autoComplete="email" maxLength={120} />
        </div>
        <p className="t-small t-muted">{t.signedInAs(phoneDisplay)}</p>
        <button type="button" className="btn btn-secondary btn-lg btn-block" disabled={!step2} onClick={() => setStep(3)}>
          {t.continue}
        </button>
        <button type="button" className="text-link link-plain" onClick={() => setStep(1)}>
          {t.back}
        </button>
      </div>

      <div hidden={step !== 3} className="stack-3">
        {(["idFront", "idBack", "kraPin", "permit"] as const).map((k) => (
          <div key={k} className="field doc-field">
            <span style={{ fontWeight: 700, fontSize: 14 }}>{t[k]}</span>
            <PhotoPicker name={k} purpose="agent_kyc" min={1} max={1} accept="image/*,application/pdf" hint={t.docHint} onCount={(n) => setDocs((d) => (d[k] === n ? d : { ...d, [k]: n }))} />
          </div>
        ))}
        <div className="field">
          <label htmlFor="payoutPhone">
            {t.payout} {verified ? <span className="status-chip tone-success">{t.verified}</span> : null}
          </label>
          <input
            id="payoutPhone"
            name="payoutPhone"
            type="tel"
            inputMode="tel"
            value={payout}
            onChange={(e) => {
              setPayout(e.target.value);
              setToken(null);
              setCodeSent(false);
              setPayoutMsg(null);
            }}
          />
          <span className="hint">{t.payoutNote}</span>
          {!verified ? (
            <div className="action-row" style={{ marginTop: 8 }}>
              {codeSent ? (
                <>
                  <input aria-label={t.code} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} style={{ maxWidth: 140 }} />
                  <button type="button" className="btn btn-outline" disabled={busy || code.length !== 6} aria-busy={busy} onClick={() => start(async () => { const r = await verifyPayoutCodeAction(payout, code); if (r.token) setToken(r.token); setPayoutMsg(r.error ?? null); })}>
                    {t.confirm}
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-outline" disabled={busy} aria-busy={busy} onClick={() => start(async () => { const r = await sendPayoutCodeAction(payout); if (r.token) setToken(r.token); setCodeSent(Boolean(r.sent)); setPayoutMsg(r.error ?? (r.sent ? t.codeSent : null)); })}>
                  {busy ? t.sending : t.sendCode}
                </button>
              )}
            </div>
          ) : null}
          {payoutMsg ? <span className="t-small">{payoutMsg}</span> : null}
        </div>
        <label className="check-row">
          <input type="checkbox" name="accept" />
          <span>{t.accept}</span>
        </label>
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending || !step3} aria-busy={pending}>
          {pending ? t.submitting : t.submit}
        </button>
        <button type="button" className="text-link link-plain" onClick={() => setStep(2)}>
          {t.back}
        </button>
      </div>
    </form>
  );
}
