import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return (
    <main
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-[60vh] flex-col items-center justify-center gap-5 bg-[#F8FAFF] px-6 py-16 text-center"
    >
      <span className="grid size-14 place-items-center rounded-2xl bg-[#EAF1FF] text-[#1746D1]">
        <LoaderCircle size={27} className="animate-spin" aria-hidden="true" />
      </span>
      <div>
        <p className="text-base font-extrabold text-[#0B1B3D]">Loading your next step</p>
        <p className="mt-1 text-sm text-[#64748B]">
          Please wait while Hireuo prepares this page.
        </p>
      </div>
      <span className="sr-only">Loading page…</span>
    </main>
  );
}
