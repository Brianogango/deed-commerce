import { HomePhoto } from "@/components/HomePhoto";
import { BUSINESS_PHOTOS, type HomePhoto as Photo } from "@/lib/home-photos";

/**
 * The photo panel beside the business sign-up and sign-in forms, in the /business landing page's
 * style: a scene photo under a navy wash, a heading, and what the account gives the organisation.
 * On phones it shrinks to a photo band with the heading.
 */
function AuthAside({ photo, title, text, points, note }: { photo: Photo; title: string; text: string; points: [string, string][]; note?: string }) {
  return (
    <aside className="reg-aside">
      <HomePhoto photo={photo} sizes="(max-width: 899px) 100vw, 420px" className="reg-aside-photo" priority />
      <div className="reg-aside-copy">
        <p className="eyebrow">Deed Business</p>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      <ul>
        {points.map(([t, d]) => (
          <li key={t}>
            <span className="reg-tick" aria-hidden="true">
              ✓
            </span>
            <span>
              <strong>{t}</strong>
              <span>{d}</span>
            </span>
          </li>
        ))}
      </ul>
      {note ? <p className="reg-note">{note}</p> : null}
    </aside>
  );
}

/** The left panel on the business sign-up steps: what the account gives the organisation. */
export function RegisterAside() {
  return (
    <AuthAside
      photo={BUSINESS_PHOTOS.hero}
      title="Open a business account"
      text="For organisations buying IT from Deed: one account, your team, your approval rules."
      points={[
        ["One price list", "The store's own prices for the whole team; ask for a quotation and Deed can discount a larger order"],
        ["Approvals that fit you", "By amount and position, with delegates, and a second factor for approvers"],
        ["LPOs and eTIMS invoices", "Attach LPOs to orders; KRA eTIMS tax invoices on delivery"],
        ["Every device by serial", "Warranty status and bulk repairs in one place"],
      ]}
      note="First orders are paid upfront by M-Pesa or bank. After your third paid order you can apply for company credit. Deed reviews new accounts within one working day."
    />
  );
}

/** The panel beside sign-in and password reset: what is waiting inside the portal. */
export function SignInAside() {
  return (
    <AuthAside
      photo={BUSINESS_PHOTOS.credit}
      title="Welcome back"
      text="Your team's requests, approvals, orders and devices, in one place."
      points={[
        ["Approve from anywhere", "Requests wait for you with the amount, cost centre and who asked"],
        ["Follow every order", "From quotation and LPO to delivery, with an SMS at each step"],
        ["Invoices and statements", "eTIMS invoices and statements to pay by bank or M-Pesa"],
        ["Every device by serial", "What you bought from Deed, with its warranty"],
      ]}
    />
  );
}

/** The panel beside an invitation to join an organisation's account. */
export function InviteAside() {
  return (
    <AuthAside
      photo={BUSINESS_PHOTOS.approvals}
      title="Join your team"
      text="Your organisation buys its IT through Deed Business. Set a password to get started."
      points={[
        ["Request what you need", "From Deed's price list, for your approver to sign off"],
        ["See where it is", "Approvals, orders and deliveries, step by step"],
      ]}
    />
  );
}
