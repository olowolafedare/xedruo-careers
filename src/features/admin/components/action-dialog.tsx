"use client";

import { useActionState, useEffect, useId, useRef, useState, startTransition, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, X } from "lucide-react";

import type { ActionResult, StaffAction } from "../action-result";
import { buttonClass, fieldClass } from "./ui";

const TOAST_EVENT = "staff-toast";
const showToast = (message: string) => window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: message }));

export function Toaster() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onToast = (event: Event) => {
      setMessage((event as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(""), 4500);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(TOAST_EVENT, onToast);
    };
  }, []);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
      {message && (
        <p className="flex items-center gap-2 rounded-lg bg-[#0B1B3D] px-4 py-3 text-sm font-semibold text-white shadow-xl">
          <CheckCircle2 size={17} className="text-[#6ee7b7]" aria-hidden="true" />
          {message}
        </p>
      )}
    </div>
  );
}

/** Sends the form without React clearing it, so nothing typed is lost after an error. */
function useStaffAction(action: StaffAction, onDone?: () => void) {
  const [result, dispatch, pending] = useActionState<ActionResult, FormData>(async (previous, form) => {
    const next = await action(previous, form);
    if (next?.ok) {
      showToast(next.ok);
      onDone?.();
    }
    return next;
  }, null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  };
  return { error: result?.error, pending, submit };
}

export function ActionDialog({
  action,
  fields,
  label,
  title,
  description,
  confirm,
  tone = "quiet",
  reason,
  reasonHint,
  children,
}: {
  action: StaffAction;
  fields: Record<string, string>;
  label: ReactNode;
  title: string;
  description?: ReactNode;
  confirm: string;
  tone?: "primary" | "quiet" | "danger";
  reason?: "required" | "optional";
  reasonHint?: string;
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const { error, pending, submit } = useStaffAction(action, () => setOpen(false));

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <>
      <button type="button" className={buttonClass[tone]} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <dialog
          ref={dialog}
          aria-labelledby={`${id}-title`}
          onClose={() => setOpen(false)}
          onClick={(event) => event.target === dialog.current && setOpen(false)}
          className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl border border-[#E2E8F0] bg-white p-0 text-[#0B1B3D] shadow-2xl backdrop:bg-[#0B1B3D]/50"
        >
          <form onSubmit={submit} className="whitespace-normal p-6 text-left">
            <div className="flex items-start justify-between gap-4">
              <h2 id={`${id}-title`} className="text-lg font-bold">{title}</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="-mr-2 -mt-1 grid size-8 shrink-0 place-items-center rounded-lg text-[#64748B] hover:bg-slate-50"><X size={18} /></button>
            </div>
            {description && <p className="mt-1.5 text-sm font-normal leading-6 text-[#64748B]">{description}</p>}
            {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
            {children && <div className="mt-5 space-y-4">{children}</div>}
            {reason && (
              <label className="mt-5 block text-[13px] font-semibold">
                {reason === "required" ? "Reason" : "Note (optional)"}
                <textarea name="reason" required={reason === "required"} maxLength={1000} rows={3} className={`${fieldClass} mt-1.5 font-normal`} />
                {reasonHint && <span className="mt-1.5 block text-xs font-normal text-[#64748B]">{reasonHint}</span>}
              </label>
            )}
            {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={buttonClass.quiet} onClick={() => setOpen(false)}>Cancel</button>
              <button className={tone === "danger" ? buttonClass.dangerSolid : buttonClass.primary} disabled={pending}>{pending ? "Working…" : confirm}</button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}

/** A form that stays on the page, for settings and details. */
export function ActionForm({ action, fields = {}, save, children }: { action: StaffAction; fields?: Record<string, string>; save: string; children: ReactNode }) {
  const { error, pending, submit } = useStaffAction(action);
  return (
    <form onSubmit={submit} className="space-y-5">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
      <button className={buttonClass.primary} disabled={pending}>{pending ? "Saving…" : save}</button>
    </form>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-[13px] font-semibold text-[#0B1B3D]">
      {label}
      <span className="mt-1.5 block font-normal">{children}</span>
      {hint && <span className="mt-1.5 block text-xs font-normal leading-5 text-[#64748B]">{hint}</span>}
    </label>
  );
}

export function Check({ name, defaultChecked, children }: { name: string; defaultChecked?: boolean; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-[#0B1B3D]">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-1 size-4 shrink-0 accent-[#1746D1]" />
      <span>{children}</span>
    </label>
  );
}
