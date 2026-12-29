"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, RotateCcw } from "lucide-react";

/** Takes a job off the saved list. A second tap puts it back until the page is left. */
export function RemoveButton({ jobId, title }: { jobId: string; title: string }) {
  const router = useRouter();
  const [saved, setSaved] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    setBusy(true);
    setFailed(false);
    try {
      const response = saved
        ? await fetch(`/api/v1/saved-jobs?job_id=${encodeURIComponent(jobId)}`, { method: "DELETE", credentials: "same-origin" })
        : await fetch("/api/v1/saved-jobs", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ job_id: jobId }) });
      if (response.status === 401) return router.push("/account?next=%2Fcandidate%2Fsaved-jobs");
      if (!response.ok) throw new Error();
      setSaved(!saved);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const label = failed ? "That didn't work. Try again" : saved ? `Remove ${title} from saved jobs` : `Save ${title} again`;
  return (
    <button type="button" onClick={() => void toggle()} disabled={busy} aria-label={label} title={label} className={`grid size-11 place-items-center rounded-2xl transition active:scale-90 disabled:opacity-50 ${failed ? "text-red-700" : "text-[#1746D1]"}`}>
      {failed ? <RotateCcw size={20} aria-hidden="true" /> : <Bookmark size={20} fill={saved ? "currentColor" : "none"} aria-hidden="true" />}
      <span role="status" className="sr-only">{failed ? label : saved ? "" : "Removed from saved jobs"}</span>
    </button>
  );
}
