"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";

import type { DocumentRule, RequestedDocument } from "@/src/lib/db/schema";
import { saveApplicationSettings, type EmployerResult } from "./actions/employer";

const fieldClass = "min-h-11 w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:ring-4 focus:ring-blue-100";
const rules: { value: DocumentRule; label: string }[] = [{ value: "required", label: "Required" }, { value: "optional", label: "Optional" }, { value: "off", label: "Don't ask" }];

/** Which documents a job asks applicants for. */
export function ApplicationSettingsForm({ jobId, start, systemName }: {
  jobId: string;
  start: { resume: DocumentRule; coverLetter: DocumentRule; documents: RequestedDocument[]; postingId: string };
  systemName: string | null;
}) {
  const [values, setValues] = useState(start);
  const [result, setResult] = useState<EmployerResult>(null);
  const [saving, save] = useTransition();
  const change = (next: Partial<typeof values>) => { setValues({ ...values, ...next }); setResult(null); };
  const changeDocument = (id: string, next: Partial<RequestedDocument>) => change({ documents: values.documents.map((item) => (item.id === id ? { ...item, ...next } : item)) });

  return (
    <form onSubmit={(event) => { event.preventDefault(); save(async () => setResult(await saveApplicationSettings({ jobId, ...values }))); }} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        {([["resume", "CV"], ["coverLetter", "Cover letter"]] as const).map(([key, label]) => (
          <label key={key} className="block text-sm font-semibold text-[#0B1B3D]">{label}
            <select value={values[key]} onChange={(event) => change({ [key]: event.target.value })} className={`${fieldClass} mt-1.5`}>{rules.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
          </label>
        ))}
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-[#0B1B3D]">Other documents</legend>
        <ul className="mt-2 space-y-3">
          {values.documents.map((item, index) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3">
              <input aria-label={`Name of document ${index + 1}`} required minLength={2} maxLength={100} value={item.label} onChange={(event) => changeDocument(item.id, { label: event.target.value })} placeholder="Degree certificate" className={`${fieldClass} basis-60 grow sm:w-auto`} />
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-[#0B1B3D]"><input type="checkbox" checked={item.required} onChange={(event) => changeDocument(item.id, { required: event.target.checked })} className="size-5 accent-[#1746D1]" />Required</label>
              <button type="button" aria-label={`Remove document ${index + 1}`} onClick={() => change({ documents: values.documents.filter(({ id }) => id !== item.id) })} className="grid size-11 place-items-center rounded-xl text-[#64748B] hover:bg-slate-50 hover:text-[#0B1B3D]"><X size={18} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        {values.documents.length < 8 && <button type="button" onClick={() => change({ documents: [...values.documents, { id: crypto.randomUUID(), label: "", required: false }] })} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B1B3D] transition hover:bg-slate-50"><Plus size={16} aria-hidden="true" />Add a document</button>}
      </fieldset>
      {systemName && (
        <label className="block text-sm font-semibold text-[#0B1B3D]">This job in {systemName}
          <input value={values.postingId} maxLength={300} onChange={(event) => change({ postingId: event.target.value })} placeholder="Job number or address" className={`${fieldClass} mt-1.5`} />
          <span className="mt-1.5 block text-[13px] font-normal leading-5 text-[#64748B]">Fill this in to send applications there too. Leave it empty to keep them on Hireuo only.</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={saving} className="min-h-11 rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-60">{saving ? "Saving…" : "Save documents"}</button>
        {result && <p role="status" className={`text-sm font-medium ${result.error ? "text-red-700" : "text-emerald-700"}`}>{result.error ?? result.ok}</p>}
      </div>
    </form>
  );
}
