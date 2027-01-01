import Link from "@/components/StoreLink";

export function AgentDenied() {
  return (
    <div className="state">
      <h1 className="t-h2">This number isn&apos;t a Deed Xpress agent</h1>
      <p>Agents sign in with the phone number registered on their agent record. Want to become one?</p>
      <Link href="/xpress#agent" className="btn btn-secondary">
        About Deed Xpress agents
      </Link>
    </div>
  );
}
