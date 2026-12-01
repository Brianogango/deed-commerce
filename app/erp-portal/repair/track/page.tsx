import { TrackRepairForm } from "../../forms";

/** Sample ERP: track a repair without a signed link. */
export default function SampleTrack() {
  return (
    <div className="card portal-card" style={{ maxWidth: 460 }}>
      <h1 className="t-h3">Track a repair</h1>
      <p className="t-small t-muted" style={{ margin: "4px 0 14px" }}>
        Enter the reference from your SMS and the phone number you booked with.
      </p>
      <TrackRepairForm />
    </div>
  );
}
