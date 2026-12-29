"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";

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

  return (
    <button type="button" onClick={() => void toggle()} disabled={busy} aria-pressed={saved} aria-label={`Saved: ${title}`} className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition hover:bg-blue-50 disabled:opacity-50 ${failed ? "text-red-700" : saved ? "text-[#1746D1]" : "text-[#64748B]"}`}>
      <Bookmark size={17} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
      <span aria-live="polite">{failed ? "Try again" : saved ? "Saved" : "Save again"}</span>
    </button>
  );
}
