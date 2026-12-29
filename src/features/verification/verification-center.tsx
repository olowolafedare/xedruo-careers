"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, FileUp } from "lucide-react";

import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import type { BadgeApplicationStatus, BadgeDocumentKind, BadgePlan } from "@/src/lib/db/schema";

type Plan = { id: BadgePlan; label: string; price: string; perMonth: string | null };
type Answers = { legalName: string; registrationNumber: string; address: string; link: string; contactEmail: string; statement: string };
type Props = {
  kind: "account" | "company";
  name: string;
  needsEmail: boolean;
  payment: string;
  reviewDays: number;
  plans: Plan[];
  cardReady: boolean;
  transferInstructions: string;
  badge: { since: string; ends: string | null } | null;
  request: {
    id: string;
    route: "invited" | "paid";
    status: BadgeApplicationStatus;
    plan: BadgePlan | null;
    price: string | null;
    inviteMessage: string | null;
    note: string | null;
    dueAt: string | null;
    answers: Answers;
    documents: { kind: BadgeDocumentKind; name: string }[];
  } | null;
};

const card = "rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-7";
const primary = "inline-flex min-h-11 items-center justify-center rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-60";
const quiet = "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-5 text-sm font-semibold text-[#0B1B3D] transition hover:bg-slate-50 disabled:opacity-60";
const input = "mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:ring-4 focus:ring-blue-100 sm:text-sm";

const paymentNotes: Record<string, { text: string; good: boolean }> = {
  paid: { text: "Your payment went through.", good: true },
  pending: { text: "We haven't had confirmation of your payment yet. It can take a few minutes, so check this page again before you pay twice.", good: false },
  failed: { text: "The payment didn't go through. You can try again.", good: false },
  unknown: { text: "We couldn't find that payment.", good: false },
};

async function send(path: string, body: BodyInit, json = false) {
  try {
    const response = await fetch(path, { method: "POST", credentials: "same-origin", body, headers: json ? { "Content-Type": "application/json" } : undefined });
    const payload = (await response.json().catch(() => null)) as { error?: string; url?: string; status?: string } | null;
    return response.ok ? { ...payload, error: undefined } : { error: payload?.error ?? "That didn't work. Try again." };
  } catch {
    return { error: "Check your connection and try again.", url: undefined, status: undefined };
  }
}

export function VerificationCenter(props: Props) {
  const { kind, name, badge, request, plans, payment, reviewDays } = props;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isCompany = kind === "company";
  const note = paymentNotes[payment];
  const status = request?.status;
  const needsForm = status === "invited" || status === "information_requested";

  async function pay(plan?: BadgePlan) {
    setBusy(true);
    setError("");
    const result = await send("/api/v1/verification/pay", JSON.stringify({ subject: kind, plan }), true);
    if (result.url) return window.location.assign(result.url);
    setError(result.error ?? "The payment page could not be opened.");
    setBusy(false);
  }

  async function cancel() {
    if (!window.confirm(status === "invited" ? "Turn down this invitation?" : "Cancel this request? The files you sent are deleted.")) return;
    setBusy(true);
    setError("");
    const result = await send("/api/v1/verification/cancel", JSON.stringify({ subject: kind }), true);
    if (result.error) setError(result.error);
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0B1B3D]">Verification</h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#64748B]">
          {isCompany ? "It shows people that your company is real before they apply." : "It shows employers that you are who you say you are."} Xedruo checks a real ID card before anyone gets it.
        </p>
      </header>
      {note && <p role="status" className={`rounded-xl border px-4 py-3 text-sm font-semibold ${note.good ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{note.text}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <section className={card}>
        <p className="text-sm text-[#64748B]">{badge ? "This is how your name looks now" : "This is how your name will look"}</p>
        <p className="mt-2 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-[#0B1B3D]"><span className={`min-w-0 break-words ${badge ? "" : "opacity-80"}`}>{name}</span><VerifiedBadge size="lg" className={badge ? "" : "opacity-50"} /></p>
        {badge && <p className="mt-3 text-sm text-[#475569]">Verified since {badge.since}. {badge.ends ? `Your badge ends on ${badge.ends}.` : "Your badge has no end date."}</p>}
        {!badge && request && ["awaiting_payment", "submitted"].includes(request.status) && <Progress request={request} reviewDays={reviewDays} />}
      </section>

      {badge?.ends && plans.length > 0 && props.cardReady && (
        <section className={card}>
          <h2 className="text-lg font-bold text-[#0B1B3D]">Extend your badge</h2>
          <p className="mt-1 text-sm leading-6 text-[#64748B]">The new time is added to the end of what you have. You don’t need to send your ID again.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">{plans.map((plan) => <button key={plan.id} type="button" disabled={busy} onClick={() => void pay(plan.id)} className="flex items-center justify-between gap-3 rounded-xl border border-[#CBD5E1] px-4 py-3.5 text-left transition hover:bg-slate-50 disabled:opacity-60"><span className="text-sm font-bold text-[#0B1B3D]">{plan.label}</span><span className="text-sm font-bold text-[#1746D1]">Pay {plan.price}</span></button>)}</div>
        </section>
      )}

      {!badge && status === "awaiting_payment" && (
        <section className={card}>
          <h2 className="text-lg font-bold text-[#0B1B3D]">Pay {request!.price ?? "for your badge"}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#64748B]">Your details are saved. The {reviewDays}-business-day check starts when your payment arrives. If your request isn’t approved, your payment is refunded.</p>
          {props.transferInstructions && <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] p-4 text-sm leading-6 text-[#475569]"><p className="font-bold text-[#0B1B3D]">{props.cardReady ? "Or pay by bank transfer" : "Pay by bank transfer"}</p><p className="mt-1 whitespace-pre-wrap break-words">{props.transferInstructions}</p><p className="mt-2">Put this in the description: <strong className="text-[#0B1B3D]">{request!.id.slice(0, 8).toUpperCase()}</strong></p></div>}
          <div className="mt-5 flex flex-wrap gap-3">{props.cardReady && <button type="button" className={primary} disabled={busy} onClick={() => void pay()}>{busy ? "Opening Paystack…" : "Pay with Paystack"}</button>}<button type="button" className={quiet} disabled={busy} onClick={() => void cancel()}>Cancel request</button></div>
        </section>
      )}

      {!badge && status === "invited" && (
        <section className="rounded-2xl bg-[#0B1B3D] p-5 text-white sm:p-7">
          <h2 className="text-xl font-bold">Xedruo invited {isCompany ? "your company" : "you"} to get the badge</h2>
          <p className="mt-2 max-w-2xl whitespace-pre-wrap break-words text-sm leading-6 text-[#C7D3EE]">{request!.inviteMessage || "Your activity on Xedruo Career stood out."}</p>
          <p className="mt-3 text-sm leading-6 text-[#C7D3EE]">There is nothing to pay. Fill in the form below and we decide within {reviewDays} business days.</p>
          <button type="button" disabled={busy} onClick={() => void cancel()} className="mt-4 text-sm font-semibold text-[#8AB4FF] underline underline-offset-4 disabled:opacity-60">No thanks</button>
        </section>
      )}

      {!badge && (status === "information_requested" || status === "rejected") && request?.note && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900"><h2 className="font-bold">{status === "rejected" ? "Your last request was not approved" : "We need something more from you"}</h2><p className="mt-1 whitespace-pre-wrap break-words">{request.note}</p></section>
      )}

      {!badge && needsForm && <RequestForm key={request!.status} {...props} required={request!.route === "invited"} plans={[]} onSent={() => router.refresh()} />}
      {!badge && !needsForm && status !== "submitted" && status !== "awaiting_payment" && (
        plans.length > 0 ? <RequestForm key="paid" {...props} request={null} required={false} onSent={() => router.refresh()} /> : (
          <section className={card}><h2 className="text-lg font-bold text-[#0B1B3D]">By invitation for now</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-[#64748B]">{isCompany ? "We invite companies that post real jobs and answer the people who apply." : "We invite people who do well with employers on the site. A complete profile and good applications help."} You get a notification when you’re invited.</p></section>
        )
      )}
    </div>
  );
}

function Progress({ request, reviewDays }: { request: NonNullable<Props["request"]>; reviewDays: number }) {
  const paid = request.status === "submitted";
  const steps = [
    { label: "Details sent", done: true, now: false },
    ...(request.route === "paid" ? [{ label: "Payment", done: paid, now: !paid }] : []),
    { label: request.dueAt && paid ? `Check, done by ${request.dueAt}` : `Check, up to ${reviewDays} business days`, done: false, now: paid },
    { label: "Badge live", done: false, now: false },
  ];
  return (
    <ol className="mt-6 space-y-3 border-t border-[#E2E8F0] pt-5 sm:flex sm:gap-7 sm:space-y-0">
      {steps.map((step) => (
        <li key={step.label} aria-current={step.now ? "step" : undefined} className="flex items-center gap-2.5 text-sm">
          <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${step.done ? "border-[#1746D1] bg-[#1746D1] text-white" : step.now ? "border-[#1746D1]" : "border-[#CBD5E1]"}`}>{step.done && <Check size={12} strokeWidth={3.5} aria-hidden="true" />}</span>
          <span className={step.now ? "font-bold text-[#0B1B3D]" : "text-[#64748B]"}>{step.label}{step.done && <span className="sr-only">, done</span>}</span>
        </li>
      ))}
    </ol>
  );
}

function RequestForm({ kind, required, plans, request, needsEmail, reviewDays, onSent }: Props & { required: boolean; onSent: () => void }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState(plans[0]?.id);
  const isCompany = kind === "company";
  const isPaid = plans.length > 0;
  const saved = (file: BadgeDocumentKind) => request?.documents.find((document) => document.kind === file)?.name;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    form.set("subject", kind);
    if (plan) form.set("plan", plan);
    const result = await send("/api/v1/verification", form);
    if (result.error) setError(result.error);
    else onSent();
    setSending(false);
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-7`}>
      <div><h2 className="text-lg font-bold text-[#0B1B3D]">{isPaid ? "Pay for the badge" : "Prove who you are"}</h2><p className="mt-1 text-sm leading-6 text-[#64748B]">{isPaid ? "Choose a plan and upload your ID. The rest is optional, but it helps us decide faster." : "We compare your details with your documents."}</p></div>

      {isPaid && (
        <fieldset>
          <legend className="text-sm font-bold text-[#0B1B3D]">Plan</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {plans.map((option) => (
              <label key={option.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3.5 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-blue-100 ${plan === option.id ? "border-[#1746D1] bg-blue-50" : "border-[#CBD5E1] hover:bg-slate-50"}`}>
                <input type="radio" name="plan-choice" checked={plan === option.id} onChange={() => setPlan(option.id)} className="size-4 accent-[#1746D1]" />
                <span className="flex-1 text-sm font-bold text-[#0B1B3D]">{option.label}</span>
                <span className="text-right"><span className="block text-sm font-bold text-[#0B1B3D]">{option.price}</span>{option.perMonth && <span className="block text-xs text-[#64748B]">about {option.perMonth} a month</span>}</span>
              </label>
            ))}
          </div>
          <p className="mt-2.5 text-xs leading-5 text-[#64748B]">You pay once for the time you choose. It doesn’t renew by itself.</p>
        </fieldset>
      )}

      <fieldset>
        <legend className="text-sm font-bold text-[#0B1B3D]">{isCompany ? "ID card of the person who runs the company" : "Your ID card"}</legend>
        <p className="mt-1 text-sm leading-6 text-[#64748B]">National ID, driver’s licence, voter’s card or passport. Use a clear photo of the real card, not a photocopy.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <FileField name="id_front" label="Front" required={!saved("id_front")} saved={saved("id_front")} />
          <FileField name="id_back" label="Back (if it has one)" saved={saved("id_back")} />
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Text name="legalName" label={isCompany ? "Registered business name" : "Full name on your ID"} required={required} maxLength={160} defaultValue={request?.answers.legalName} />
        {isCompany && <Text name="registrationNumber" label="CAC or registration number" required={required} maxLength={60} defaultValue={request?.answers.registrationNumber} />}
        {isCompany && <Text name="address" label="Business address" maxLength={300} defaultValue={request?.answers.address} />}
        <Text name="link" type="url" label={isCompany ? "Company website or social page" : "LinkedIn, website or social page"} placeholder="https://" maxLength={300} defaultValue={request?.answers.link} />
        <Text name="contactEmail" type="email" label="Contact email" required={isPaid && needsEmail} maxLength={254} defaultValue={request?.answers.contactEmail} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {isCompany && <FileField name="business_certificate" label="CAC certificate" required={required && !saved("business_certificate")} saved={saved("business_certificate")} />}
        <FileField name="supporting" label="Any other proof (optional)" saved={saved("supporting")} />
      </div>
      <label className="block text-sm font-semibold text-[#0B1B3D]">Anything else we should know (optional)<textarea name="statement" rows={3} maxLength={1500} defaultValue={request?.answers.statement} className={input} /></label>

      <label className="flex items-start gap-3 text-sm leading-6 text-[#475569]"><input type="checkbox" name="agree" required className="mt-1 size-4 shrink-0 accent-[#1746D1]" /><span>These details and documents are {isCompany ? "ours" : "mine"} and true. Xedruo staff may look at them to decide on the badge.</span></label>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-4"><button className={primary} disabled={sending}>{sending ? "Sending…" : isPaid ? "Continue to payment" : "Send for review"}</button><p className="text-xs leading-5 text-[#64748B]">{isPaid ? "You see the price again before you pay." : `We decide within ${reviewDays} business days.`}</p></div>
    </form>
  );
}

function Text({ label, required, ...field }: { label: string; required?: boolean; name: string; type?: string; placeholder?: string; maxLength: number; defaultValue?: string }) {
  return <label className="block text-sm font-semibold text-[#0B1B3D]">{label}{!required && <span className="font-normal text-[#64748B]"> (optional)</span>}<input {...field} required={required} className={input} /></label>;
}

function FileField({ name, label, required, saved }: { name: BadgeDocumentKind; label: ReactNode; required?: boolean; saved?: string }) {
  const [chosen, setChosen] = useState("");
  const [tooLarge, setTooLarge] = useState(false);
  const shown = chosen || saved;
  return (
    <label className="relative flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#CBD5E1] px-4 py-3 transition hover:bg-slate-50 has-[:focus-visible]:border-[#1746D1] has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-blue-100">
      <FileUp size={20} aria-hidden="true" className="shrink-0 text-[#1746D1]" />
      <span className="min-w-0"><span className="block text-sm font-semibold text-[#0B1B3D]">{label}</span><span className={`block truncate text-xs ${tooLarge ? "text-red-700" : "text-[#64748B]"}`}>{tooLarge ? "Larger than 5 MB. Choose a smaller file." : shown ?? "JPG, PNG, WebP or PDF, up to 5 MB"}</span></span>
      <input
        type="file"
        name={name}
        required={required}
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={(event) => {
          const file = event.target.files?.[0];
          const large = Boolean(file && file.size > 5 * 1024 * 1024);
          setTooLarge(large);
          setChosen(large ? "" : (file?.name ?? ""));
          if (large) event.target.value = "";
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}
