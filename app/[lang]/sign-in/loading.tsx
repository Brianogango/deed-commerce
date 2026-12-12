/** While a sign-in step finishes and the next page loads, show that something is happening. */
export default function SignInLoading() {
  return (
    <div className="container page-loading" role="status" aria-live="polite">
      <span className="page-spinner" aria-hidden="true" />
      <span className="visually-hidden">Loading</span>
    </div>
  );
}
