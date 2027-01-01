"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, FileText, Upload, X } from "lucide-react";

import {
  checkApplication, MAX_COVER_LETTER,
  type ApplicationForm, type ApplicationInput, type FormQuestion, type UploadedDocument,
} from "@/src/lib/applications/form";

const fieldClass = "mt-1.5 w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-3 text-base font-normal text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:ring-4 focus:ring-blue-100 aria-invalid:border-red-600 sm:text-[15px]";
const labelClass = "block text-sm font-semibold text-[#0B1B3D]";
const WORD_FILES = ".pdf,.doc,.docx";
const ANY_FILES = `${WORD_FILES},.jpg,.jpeg,.png`;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

type Start = Pick<ApplicationInput, "fullName" | "email" | "phone" | "location" | "linkedinUrl" | "portfolioUrl">;

const fieldId = (key: string) => `apply-${key.replace(/[^A-Za-z0-9_-]/g, "-")}`;
const without = (errors: Record<string, string>, key: string) => Object.fromEntries(Object.entries(errors).filter(([name]) => name !== key));

export function ApplyForm({ job, form, documents, start, inWorkspace }: {
  job: { id: string; path: string; employer: string };
  form: ApplicationForm;
  documents: UploadedDocument[];
  start: Start;
  inWorkspace: boolean;
}) {
  const router = useRouter();
  const [files, setFiles] = useState(() => new Map(documents.map((file) => [file.id, file])));
  const [input, setInput] = useState<ApplicationInput>({
    ...start, coverLetter: "", coverLetterId: "", documents: {}, answers: {}, consents: [], agreed: false,
    resumeId: form.resume === "off" ? "" : documents.find(({ type }) => type === "resume")?.id ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ id: string; reference: string } | null>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => { if (sent) { sentRef.current?.focus(); window.scrollTo({ top: 0 }); } }, [sent]);

  function change(key: string, next: Partial<ApplicationInput>) {
    setInput((current) => ({ ...current, ...next }));
    setErrors((current) => without(current, key));
  }
  function answer(key: string, values: string[]) {
    setInput((current) => ({ ...current, answers: { ...current.answers, [key]: values } }));
    setErrors((current) => without(current, `q:${key}`));
  }

  async function upload(key: string, kind: "resume" | "cover_letter" | "other", file: File, done: (id: string) => void) {
    if (file.size > MAX_FILE_SIZE) return setErrors((current) => ({ ...current, [key]: "This file is larger than 5 MB. Choose a smaller one." }));
    setUploading((current) => [...current, key]);
    setErrors((current) => without(current, key));
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("kind", kind);
      const response = await fetch("/api/v1/candidate/documents", { method: "POST", credentials: "same-origin", body });
      const result = (await response.json().catch(() => null)) as { document?: UploadedDocument; error?: string } | null;
      if (!response.ok || !result?.document) throw new Error(response.status === 401 ? "You have been signed out. Sign in again in another tab, then try again." : result?.error);
      const { document } = result;
      setFiles((current) => new Map(current).set(document.id, document));
      done(document.id);
    } catch (error) {
      const message = error instanceof Error && error.message && !(error instanceof TypeError) ? error.message : "We couldn't upload this file. Check your connection and try again.";
      setErrors((current) => ({ ...current, [key]: message }));
    } finally {
      setUploading((current) => current.filter((item) => item !== key));
    }
  }

  function showErrors(next: Record<string, string>) {
    setErrors(next);
    const count = Object.keys(next).length;
    setProblem(`${count === 1 ? "One answer needs" : `${count} answers need`} your attention.`);
    // The first one on the page, which is not always the first one checked.
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>("[data-apply-form] [aria-invalid=true]");
      first?.focus({ preventScroll: true });
      first?.scrollIntoView({ block: "center" });
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending || uploading.length) return;
    const checked = checkApplication(form, input, files);
    if (!checked.application) return showErrors(checked.errors);
    setSending(true);
    setProblem("");
    try {
      const response = await fetch("/api/v1/applications", {
        method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_id: job.id, full_name: input.fullName, email: input.email, phone: input.phone, location: input.location, linkedin_url: input.linkedinUrl, portfolio_url: input.portfolioUrl,
          cover_letter: input.coverLetter, resume_id: input.resumeId, cover_letter_id: input.coverLetterId, documents: input.documents, answers: input.answers, consents: input.consents, agreed: input.agreed,
        }),
      });
      const result = (await response.json().catch(() => null)) as { application?: { id: string; reference: string }; error?: string; code?: string; fields?: Record<string, string> } | null;
      if (response.ok && result?.application) return setSent(result.application);
      if (response.status === 401) return setProblem("You have been signed out. Sign in again in another tab, then press Send application. Your answers are still here.");
      if (result?.code === "already_applied") return router.push("/candidate/applications");
      if (result?.fields && Object.keys(result.fields).length) return showErrors(result.fields);
      setProblem(result?.error ?? "We couldn't send your application. Try again.");
    } catch {
      setProblem("We couldn't send your application. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <section className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
        <CheckCircle2 size={36} className="text-emerald-700" aria-hidden="true" />
        <h2 ref={sentRef} tabIndex={-1} className="mt-3 text-2xl font-extrabold tracking-tight outline-none">We have your application</h2>
        <p className="mt-2 text-[15px] leading-6 text-[#475569]">{inWorkspace ? `${job.employer} can read it now.` : `We are sending it to ${job.employer} for you. You can check that it arrived in My jobs.`}</p>
        <p className="mt-4 text-sm text-[#64748B]">Your reference: <strong className="font-bold tabular-nums text-[#0B1B3D]">{sent.reference}</strong></p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={`/candidate/applications/${sent.id}`} className="inline-flex min-h-11 items-center rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8]">See my application</Link>
          <Link href="/candidate/jobs" className="inline-flex min-h-11 items-center rounded-xl border border-[#CBD5E1] bg-white px-5 text-sm font-semibold transition hover:bg-slate-50">Find more jobs</Link>
        </div>
      </section>
    );
  }

  const textField = (key: keyof Start, label: string, props: { type?: string; autoComplete?: string; required?: boolean; placeholder?: string; inputMode?: "email" | "tel" | "url" } = {}) => {
    const { required, ...rest } = props;
    return (
      <Labelled id={fieldId(key)} label={label} optional={!required} error={errors[key]}>
        <input {...rest} id={fieldId(key)} value={input[key]} onChange={(event) => change(key, { [key]: event.target.value })} {...describe(key, errors[key], required)} className={fieldClass} />
      </Labelled>
    );
  };
  const fileField = (key: string, label: string, options: { kind: "resume" | "cover_letter" | "other"; value: string; required: boolean; accept: string; onChange: (id: string) => void; saved?: UploadedDocument[] }) => (
    <FileField
      key={key} id={fieldId(key)} label={label} error={errors[key]} busy={uploading.includes(key)} file={files.get(options.value)}
      required={options.required} accept={options.accept} saved={options.saved ?? []}
      onPick={(file) => void upload(key, options.kind, file, options.onChange)}
      onChoose={options.onChange}
    />
  );
  const otherFiles = form.imagesAllowed ? ANY_FILES : WORD_FILES;
  const savedOf = (type: string) => [...files.values()].filter((file) => file.type === type);

  return (
    <form data-apply-form onSubmit={submit} noValidate className="mt-6 space-y-5">
      <Group title="Your details">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">{textField("fullName", "Full name", { autoComplete: "name", required: true })}</div>
          {textField("email", "Email", { type: "email", inputMode: "email", autoComplete: "email", required: true })}
          {textField("phone", "Phone", { type: "tel", inputMode: "tel", autoComplete: "tel", required: form.phoneRequired })}
          <div className="sm:col-span-2">{textField("location", "Where you live", { placeholder: "City and country" })}</div>
          {textField("linkedinUrl", "LinkedIn", { inputMode: "url" })}
          {textField("portfolioUrl", "Portfolio or website", { inputMode: "url" })}
        </div>
      </Group>

      {(form.resume !== "off" || form.coverLetter !== "off" || form.documents.length > 0) && (
        <Group title="Your documents">
          {form.resume !== "off" && fileField("resume", "CV", { kind: "resume", value: input.resumeId, required: form.resume === "required", accept: WORD_FILES, saved: savedOf("resume"), onChange: (id) => change("resume", { resumeId: id }) })}
          {form.coverLetter !== "off" && (
            <div className="space-y-3">
              {!input.coverLetterId && (
                <Labelled id={fieldId("coverLetter")} label="Cover letter" optional={form.coverLetter !== "required"} error={form.coverLetterFile ? undefined : errors.coverLetter}>
                  <textarea id={fieldId("coverLetter")} rows={7} maxLength={MAX_COVER_LETTER} value={input.coverLetter} onChange={(event) => change("coverLetter", { coverLetter: event.target.value })} placeholder="Say why this job suits you" {...describe("coverLetter", errors.coverLetter, form.coverLetter === "required")} className={`${fieldClass} leading-6`} />
                </Labelled>
              )}
              {form.coverLetterFile && fileField("coverLetter", input.coverLetterId ? "Cover letter" : "Or upload your cover letter", { kind: "cover_letter", value: input.coverLetterId, required: true, accept: WORD_FILES, saved: savedOf("cover_letter"), onChange: (id) => change("coverLetter", { coverLetterId: id }) })}
            </div>
          )}
          {form.documents.map((wanted) => fileField(`doc:${wanted.id}`, wanted.label, {
            kind: "other", value: input.documents[wanted.id] ?? "", required: wanted.required, accept: otherFiles,
            onChange: (id) => change(`doc:${wanted.id}`, { documents: { ...input.documents, [wanted.id]: id } }),
          }))}
          <p className="text-[13px] leading-5 text-[#64748B]">PDF or Word{form.imagesAllowed && form.documents.length ? ", or a JPG or PNG for other documents" : ""}. Up to 5 MB each.</p>
        </Group>
      )}

      {form.questions.length > 0 && (
        <Group title={`Questions from ${job.employer}`}>
          {form.questions.map((question) => question.type === "file"
            ? fileField(`q:${question.key}`, question.label, { kind: "other", value: input.answers[question.key]?.[0] ?? "", required: question.required, accept: otherFiles, onChange: (id) => answer(question.key, id ? [id] : []) })
            : <QuestionField key={question.key} question={question} values={input.answers[question.key] ?? []} error={errors[`q:${question.key}`]} onChange={(values) => answer(question.key, values)} />)}
        </Group>
      )}

      <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
        {form.consents.map(({ key, label, required }) => (
          <Tick key={key} id={fieldId(`consent:${key}`)} error={errors[`consent:${key}`]} checked={input.consents.includes(key)} onChange={(checked) => change(`consent:${key}`, { consents: checked ? [...input.consents, key] : input.consents.filter((item) => item !== key) })}>
            {label}{!required && " (optional)"}
          </Tick>
        ))}
        <Tick id={fieldId("agreed")} error={errors.agreed} checked={input.agreed} onChange={(checked) => change("agreed", { agreed: checked })}>
          I agree that Hireuo sends these details and files to {job.employer}, and that they store and use them to consider my application.
        </Tick>
        {problem && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium leading-6 text-red-700">{problem}</p>}
        <button disabled={sending || uploading.length > 0} className="min-h-12 w-full rounded-xl bg-[#1746D1] px-6 text-[15px] font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-60 sm:w-auto">
          {sending ? "Sending…" : uploading.length ? "Wait for your file to upload…" : "Send application"}
        </button>
      </section>
    </form>
  );
}

function describe(key: string, error: string | undefined, required?: boolean) {
  return { "aria-invalid": error ? (true as const) : undefined, "aria-describedby": error ? `${fieldId(key)}-error` : undefined, "aria-required": required || undefined };
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
      <h2 className="break-words text-lg font-bold text-[#0B1B3D]">{title}</h2>
      {children}
    </section>
  );
}

function FieldError({ id, children }: { id: string; children?: string }) {
  return children ? <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-red-700">{children}</p> : null;
}

const Optional = () => <span className="font-normal text-[#64748B]"> (optional)</span>;

function Labelled({ id, label, optional, error, children }: { id: string; label: string; optional?: boolean; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>{label}{optional && <Optional />}</label>
      {children}
      <FieldError id={id}>{error}</FieldError>
    </div>
  );
}

function Tick({ id, error, checked, onChange, children }: { id: string; error?: string; checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-6 text-[#0B1B3D]">
        <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className="mt-0.5 size-5 shrink-0 accent-[#1746D1]" />
        <span className="min-w-0 break-words">{children}</span>
      </label>
      <FieldError id={id}>{error}</FieldError>
    </div>
  );
}

function FileField({ id, label, required, error, busy, file, accept, saved, onPick, onChoose }: {
  id: string; label: string; required: boolean; error?: string; busy: boolean; file?: UploadedDocument; accept: string; saved: UploadedDocument[];
  onPick: (file: File) => void; onChoose: (id: string) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const others = saved.filter((item) => item.id !== file?.id);
  return (
    <div className="min-w-0">
      <p id={`${id}-label`} className={labelClass}>{label}{!required && <Optional />}</p>
      {file && !busy && (
        <div className="mt-1.5 flex items-center gap-3 rounded-xl bg-blue-50 px-3.5 py-2.5">
          <FileText size={20} className="shrink-0 text-[#1746D1]" aria-hidden="true" />
          <p className="min-w-0 flex-1 break-words text-[15px] font-semibold text-[#0B1B3D]">{file.name}</p>
          <button type="button" aria-label={`Remove ${file.name}`} onClick={() => onChoose("")} className="grid size-11 shrink-0 place-items-center rounded-lg text-[#64748B] transition hover:text-[#0B1B3D]"><X size={18} aria-hidden="true" /></button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button id={id} type="button" disabled={busy} onClick={() => picker.current?.click()} aria-describedby={`${id}-label${error ? ` ${id}-error` : ""}`} aria-invalid={error ? true : undefined} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B1B3D] transition hover:bg-slate-50 disabled:opacity-60 aria-invalid:border-red-600">
          <Upload size={16} aria-hidden="true" />{busy ? "Uploading…" : file ? "Upload another" : "Upload a file"}
        </button>
        {others.length > 0 && !busy && (
          <select aria-label={`Use a saved file for ${label}`} value="" onChange={(event) => onChoose(event.target.value)} className="min-h-11 min-w-0 max-w-full flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1B3D] sm:max-w-xs">
            <option value="" disabled>Use a saved file</option>
            {others.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        )}
      </div>
      <input ref={picker} type="file" accept={accept} tabIndex={-1} aria-hidden="true" className="hidden" onChange={(event) => { const [picked] = event.target.files ?? []; event.target.value = ""; if (picked) onPick(picked); }} />
      <FieldError id={id}>{error}</FieldError>
    </div>
  );
}

function QuestionField({ question, values, error, onChange }: { question: FormQuestion; values: string[]; error?: string; onChange: (values: string[]) => void }) {
  const name = useId();
  const id = fieldId(`q:${question.key}`);
  const shared = { "aria-invalid": error ? (true as const) : undefined, "aria-describedby": error ? `${id}-error` : undefined };
  const { type, label, required } = question;

  if (type === "yes_no" || type === "multiple_choice" || (type === "single_choice" && question.options.length <= 6)) {
    const options = type === "yes_no" ? [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] : question.options;
    const many = type === "multiple_choice";
    return (
      <fieldset className="min-w-0">
        <legend className={`${labelClass} break-words`}>{label}{!required && <Optional />}</legend>
        <div className={`mt-2 ${type === "yes_no" ? "flex gap-6" : "space-y-1"}`}>
          {options.map((option, index) => (
            <label key={option.value} className="flex min-h-10 cursor-pointer items-center gap-3 text-[15px] text-[#0B1B3D]">
              <input id={index ? undefined : id} type={many ? "checkbox" : "radio"} name={name} checked={values.includes(option.value)} {...(index ? {} : shared)}
                onChange={(event) => onChange(!many ? [option.value] : event.target.checked ? [...values, option.value] : values.filter((value) => value !== option.value))} className="size-5 shrink-0 accent-[#1746D1]" />
              <span className="min-w-0 break-words">{option.label}</span>
            </label>
          ))}
        </div>
        <FieldError id={id}>{error}</FieldError>
      </fieldset>
    );
  }
  const common = { id, value: values[0] ?? "", ...shared, "aria-required": required || undefined, className: fieldClass };
  const set = (value: string) => onChange(value ? [value] : []);
  return (
    <Labelled id={id} label={label} optional={!required} error={error}>
      {type === "long_text" ? <textarea {...common} rows={5} maxLength={5000} onChange={(event) => set(event.target.value)} />
        : type === "single_choice" ? <select {...common} onChange={(event) => set(event.target.value)}><option value="">Choose one</option>{question.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
          : <input {...common} type={type === "date" ? "date" : "text"} inputMode={type === "number" ? "decimal" : type === "url" ? "url" : undefined} maxLength={500} onChange={(event) => set(event.target.value)} />}
    </Labelled>
  );
}
