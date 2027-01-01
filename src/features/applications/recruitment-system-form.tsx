"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";

import { connectSystem, disconnectSystem, type EmployerResult } from "./actions/employer";

const fieldClass = "mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:ring-4 focus:ring-blue-100";
const labelClass = "block text-sm font-semibold text-[#0B1B3D]";

export type SavedSystem = { provider: "greenhouse" | "lever" | "webhook"; name: string; where: string; importedJobs: string; lastDelivered: string | null; lastError: string | null };

const importedLabels: Record<string, string> = {
  not_requested: "Off",
  requested: "Waiting for Xedruo to check that the board is yours",
  approved: "On",
  rejected: "Not approved. Contact Xedruo support",
};

export function RecruitmentSystem({ saved }: { saved: SavedSystem | null }) {
  const [editing, setEditing] = useState(false);
  const [secret, setSecret] = useState("");
  const [provider, setProvider] = useState<SavedSystem["provider"]>("greenhouse");
  const [result, connect, connecting] = useActionState<EmployerResult, FormData>(async (previous, form) => {
    const next = await connectSystem(previous, form);
    if (next?.ok) { setEditing(false); setSecret(next.secret ?? ""); }
    return next;
  }, null);
  const [removal, remove, removing] = useActionState<EmployerResult>(async () => disconnectSystem(), null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => connect(form));
  };
  const error = result?.error ?? removal?.error;

  return (
    <div className="mt-5 space-y-5 border-t border-[#E2E8F0] pt-5">
      {secret && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          <p className="font-bold">Copy your signing secret now. It is shown only once.</p>
          <code className="mt-2 block break-all rounded-lg bg-white px-3 py-2 text-[13px] text-[#0B1B3D]">{secret}</code>
          <p className="mt-2">Your system uses it to check that an application really came from Hireuo.</p>
        </div>
      )}
      {saved && !editing ? (
        <>
          <dl className="grid gap-5 text-sm sm:grid-cols-2">
            {[["System", saved.name], [saved.provider === "webhook" ? "Address" : "Board", saved.where], ["Last application sent", saved.lastDelivered ?? "None yet"], ...(saved.provider === "webhook" ? [] : [["Imported jobs", importedLabels[saved.importedJobs] ?? "Off"]])].map(([label, value]) => (
              <div key={label} className="min-w-0"><dt className="text-[#64748B]">{label}</dt><dd className="mt-0.5 break-words font-semibold text-[#0B1B3D]">{value}</dd></div>
            ))}
          </dl>
          {saved.lastError && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">The last application didn&apos;t go through: {saved.lastError} You can still read every applicant for your own jobs here on Hireuo.</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => { setProvider(saved.provider); setEditing(true); }} className="min-h-11 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B1B3D] transition hover:bg-slate-50">Change</button>
            <button type="button" disabled={removing} onClick={() => { if (window.confirm(`Disconnect ${saved.name}? New applications will stay on Hireuo only.`)) startTransition(() => remove()); }} className="min-h-11 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60">{removing ? "Disconnecting…" : "Disconnect"}</button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <label className={labelClass}>System
            <select name="provider" value={provider} onChange={(event) => setProvider(event.target.value as SavedSystem["provider"])} className={fieldClass}>
              <option value="greenhouse">Greenhouse</option><option value="lever">Lever</option><option value="webhook">Another system (webhook)</option>
            </select>
          </label>
          {provider === "webhook" ? (
            <label className={labelClass}>Address that receives applications
              <input name="endpointUrl" required type="url" placeholder="https://hr.yourcompany.com/applications" className={fieldClass} />
              <span className="mt-1.5 block text-[13px] font-normal leading-5 text-[#64748B]">Each application is sent here as JSON, signed with a secret you get after saving.</span>
            </label>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={labelClass}>{provider === "greenhouse" ? "Board name" : "Site name"}
                  <input name="board" required maxLength={100} autoComplete="off" placeholder="acme" className={fieldClass} />
                  <span className="mt-1.5 block text-[13px] font-normal leading-5 text-[#64748B]">{provider === "greenhouse" ? "The name after boards.greenhouse.io/" : "The name after jobs.lever.co/"}</span>
                </label>
                <label className={labelClass}>API key
                  <input name="apiKey" required type="password" autoComplete="off" maxLength={500} className={fieldClass} />
                  <span className="mt-1.5 block text-[13px] font-normal leading-5 text-[#64748B]">{provider === "greenhouse" ? "A Job Board API key from your Greenhouse settings" : "A Postings API key from a Lever Super Admin"}</span>
                </label>
              </div>
              {provider === "lever" && <label className={labelClass}>Where your Lever account is<select name="region" className={fieldClass}><option value="global">Global (jobs.lever.co)</option><option value="eu">EU (jobs.eu.lever.co)</option></select></label>}
              <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-[#0B1B3D]"><input type="checkbox" name="importedJobs" defaultChecked className="mt-0.5 size-5 shrink-0 accent-[#1746D1]" /><span>Also use this for our jobs that Hireuo imported from this board. Xedruo checks that the board is yours first.</span></label>
            </>
          )}
          <div className="flex flex-wrap gap-3">
            <button disabled={connecting} className="min-h-11 rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-60">{connecting ? "Connecting…" : "Connect"}</button>
            {saved && <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B1B3D] hover:bg-slate-50">Cancel</button>}
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}
