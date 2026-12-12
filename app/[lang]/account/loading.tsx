/** While an account page loads (or redirects, e.g. to add a phone), show that something is happening. */
export default function AccountLoading() {
  return (
    <div className="container page-loading" role="status" aria-live="polite">
      <span className="page-spinner" aria-hidden="true" />
      <span className="visually-hidden">Loading</span>
    </div>
  );
}
