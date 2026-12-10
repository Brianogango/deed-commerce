import Link from "next/link";

/** Test sites only: stands in for the ERP's credit application page (Sales → Credit applications, client link). */
export default function SampleCreditForm() {
  return (
    <section className="card stack-3" style={{ padding: 24, maxWidth: 640 }}>
      <h1 className="t-h2">Credit account application</h1>
      <p className="t-body2">
        On the live site this is the ERP&apos;s own application page: the company fills in its business, ownership, directors, bank and trade references, and uploads the signed form, CR12, KRA PIN certificate and bank statements. Deed&apos;s finance team reviews it there.
      </p>
      <p className="t-small t-muted">Nothing to fill in on the test site. Use the test buttons on the Company credit page to play Deed&apos;s decision.</p>
      <Link href="/b/credit" className="btn btn-secondary">
        Back to Deed Business
      </Link>
    </section>
  );
}
