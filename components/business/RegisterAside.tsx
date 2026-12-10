/** The left panel on the business sign-up steps: what the account gives the organisation. */
export function RegisterAside() {
  const points: [string, string][] = [
    ["Your contract prices", "One catalogue for the whole team, at the prices agreed with Deed"],
    ["Approvals that fit you", "By amount and position, with delegates, and a second factor for approvers"],
    ["LPOs and eTIMS invoices", "Attach LPOs to orders; KRA eTIMS tax invoices on delivery"],
    ["Every device by serial", "Warranty status and bulk repairs in one place"],
  ];
  return (
    <aside className="reg-aside">
      <p className="eyebrow" style={{ color: "var(--cyan)" }}>
        Deed Business
      </p>
      <h1>Open a business account</h1>
      <p>For organisations buying IT from Deed: one account, your team, your approval rules.</p>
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
      <p className="reg-note">First orders are paid upfront by M-Pesa or bank. After your third paid order you can apply for company credit. Deed reviews new accounts within one working day.</p>
    </aside>
  );
}
