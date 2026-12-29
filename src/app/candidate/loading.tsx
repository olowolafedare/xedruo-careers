/** Shown the moment a menu item is tapped, while its page is prepared. */
export default function CandidateLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="space-y-7">
      <span className="sr-only">Loading page…</span>
      <div className="space-y-3">
        <div className="skeleton h-9 w-60 max-w-full rounded-xl" />
        <div className="skeleton h-4 w-80 max-w-full rounded-full" />
      </div>
      <div className="space-y-3.5">
        {[0, 1, 2].map((key) => <div key={key} className="skeleton h-44 rounded-2xl" />)}
      </div>
    </div>
  );
}
