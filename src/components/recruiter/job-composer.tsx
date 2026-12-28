"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageSquare, Sparkles } from "lucide-react";

const fieldClass =
  "mt-2 w-full rounded-xl border border-blue-100 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1746D1] focus:ring-4 focus:ring-blue-50";

export type JobDraft = {
  id: string;
  title: string;
  description: string;
  responsibilities: string;
  requirements: string;
  location: string;
  employmentType: string;
  workplaceType: string;
  experienceLevel: string;
  openings: number;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  applicationDeadline: string;
  categoryId: string;
};

type JobComposerProps = {
  companyId: string;
  /** Whether the Xedrion AI plugin is switched on for this deployment. */
  aiEnabled: boolean;
  categories: { id: string; name: string }[];
  /** A saved draft to carry on with. */
  draft?: JobDraft;
};

/**
 * Next.js keeps visited pages in memory, so the form outlives a visit. Each
 * finished visit swaps in a new form, or "Post a job" would reopen the last one.
 */
export function JobComposer(props: JobComposerProps) {
  const [visit, setVisit] = useState(0);
  return <JobComposerForm key={visit} {...props} onFinished={() => setVisit((value) => value + 1)} />;
}

function readForm(form: HTMLFormElement) {
  return Object.fromEntries(
    [...new FormData(form).entries()].map(([name, value]) => [name, String(value)]),
  );
}

const typedFields = ["title", "description", "responsibilities", "requirements", "city", "salary_min", "salary_max", "salary_currency", "application_deadline"];

function JobComposerForm({
  companyId,
  aiEnabled,
  categories,
  draft,
  onFinished,
}: JobComposerProps & { onFinished: () => void }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [description, setDescription] = useState(draft?.description ?? "");
  const [responsibilities, setResponsibilities] = useState(draft?.responsibilities ?? "");
  const [requirements, setRequirements] = useState(draft?.requirements ?? "");
  const generated = useRef({ responsibilities: "", requirements: "" });

  const jobId = useRef(draft?.id ?? "");
  const savedForm = useRef<string | null>(null);
  const visible = useRef(false);
  const posted = useRef(false);

  async function saveJob(fields: Record<string, string>, publish: boolean) {
    jobId.current ||= crypto.randomUUID();
    const body = JSON.stringify({ ...fields, organization_id: companyId, publish });
    const response = await fetch(`/api/v1/jobs/${jobId.current}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      // Lets a draft finish saving while the tab closes (browsers cap this at 64 KB).
      keepalive: !publish && new Blob([body]).size < 60_000,
      body,
    }).catch(() => null);
    if (response?.ok) return;
    const payload = await response?.json().catch(() => null);
    throw new Error(payload?.error ?? "We could not save this role Please try again");
  }

  /** Saves unposted work as a draft. Resolves to false if it could not be saved. */
  async function saveDraft(form: HTMLFormElement) {
    const fields = readForm(form);
    const snapshot = JSON.stringify(fields);
    const started = draft || typedFields.some((name) => fields[name]?.trim());
    if (posted.current || !started || snapshot === savedForm.current) return true;

    const previous = savedForm.current;
    savedForm.current = snapshot;
    try {
      await saveJob(fields, false);
      return true;
    } catch (cause) {
      savedForm.current = previous;
      setError(
        `Your draft was not saved. ${cause instanceof Error ? cause.message : "Please try again."}`,
      );
      return false;
    }
  }

  const leavePage = useEffectEvent(async (form: HTMLFormElement) => {
    const before = savedForm.current;
    const saved = await saveDraft(form);
    if (!saved || visible.current) return;
    // Show the new draft if the recruiter went on to a page that lists jobs.
    if (savedForm.current !== before) router.refresh();
    if (!draft && jobId.current) onFinished();
  });
  const hideTab = useEffectEvent((form: HTMLFormElement) => {
    if (document.visibilityState === "hidden") void saveDraft(form);
  });

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    visible.current = true;
    if (draft) savedForm.current ??= JSON.stringify(readForm(form));
    const onVisibilityChange = () => hideTab(form);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      visible.current = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void leavePage(form);
    };
  }, [draft]);

  async function generateDescription() {
    const title = String(formRef.current ? readForm(formRef.current).title : "").trim();
    if (!title || !aiPrompt.trim()) {
      setError("Enter a job title and a few notes about the person you want to hire.");
      return;
    }
    setGenerating(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/ai/job-description", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ title, prompt: aiPrompt.trim() }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || typeof payload?.description !== "string") {
        throw new Error(payload?.error ?? "Xedrion AI could not generate the description.");
      }
      setDescription(payload.description);

      // Fill the two lists, but never replace something the recruiter wrote.
      const last = generated.current;
      const next = {
        responsibilities: String(payload.responsibilities ?? ""),
        requirements: String(payload.requirements ?? ""),
      };
      const fill = (text: string, previous: string) => (value: string) =>
        text && (!value.trim() || value === previous) ? text : value;
      setResponsibilities(fill(next.responsibilities, last.responsibilities));
      setRequirements(fill(next.requirements, last.requirements));
      generated.current = next;
      setNotice(
        next.responsibilities && next.requirements
          ? "Draft ready. Review the responsibilities, qualifications and description below."
          : "Xedrion AI wrote the description but not every section. Generate again or fill in the rest yourself.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reach Xedrion AI.");
    } finally {
      setGenerating(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await saveJob(readForm(event.currentTarget), true);
      posted.current = true;
      router.push("/recruiter/jobs");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not post this job Please try again");
      setSaving(false);
    }
  }

  function shareOnWhatsApp() {
    const form = formRef.current;
    if (!form) return;
    const fields = readForm(form);
    const title = fields.title?.trim();
    if (!title) {
      setError("Add a job title before sharing the role.");
      return;
    }
    const employmentLabels: Record<string, string> = {
      full_time: "Full-time",
      part_time: "Part-time",
      contract: "Contract",
      internship: "Internship",
      temporary: "Temporary",
      freelance: "Freelance",
    };
    const workplaceLabels: Record<string, string> = { onsite: "Onsite", remote: "Remote", hybrid: "Hybrid" };
    const details = [
      fields.city?.trim() ? `Location: ${fields.city.trim()}` : "",
      fields.employment_type ? `Type: ${employmentLabels[fields.employment_type] ?? fields.employment_type}` : "",
      fields.workplace_type ? `Work setup: ${workplaceLabels[fields.workplace_type] ?? fields.workplace_type}` : "",
      (() => {
        const min = fields.salary_min?.trim();
        const max = fields.salary_max?.trim();
        const currency = fields.salary_currency?.trim();
        if (!min && !max) return "";
        const range = `${min || "?"}${max ? ` - ${max}` : ""}${currency ? ` ${currency}` : ""}`;
        return `Salary: ${range}`;
      })(),
      fields.openings ? `Openings: ${fields.openings}` : "",
      fields.application_deadline ? `Deadline: ${fields.application_deadline}` : "",
    ].filter(Boolean);
    window.open(`https://wa.me/?text=${encodeURIComponent([title, ...details].join("\n"))}`, "_blank", "noopener,noreferrer");
  }

  return (
    <form ref={formRef} id="job-composer" onSubmit={submit} className="space-y-6 rounded-2xl border border-blue-100 bg-white p-6 shadow-sm sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">
          Job title *
          <input name="title" defaultValue={draft?.title} className={fieldClass} maxLength={200} required placeholder="e.g. Financial Accountant" />
        </label>
        {categories.length > 0 && <label className="text-sm font-semibold sm:col-span-2">
          Job category *
          <select name="category_id" className={fieldClass} required defaultValue={draft?.categoryId ?? ""}>
            <option value="" disabled>Choose a category</option>{categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>}
        <label className="text-sm font-semibold">
          Employment type *
          <select name="employment_type" className={fieldClass} required defaultValue={draft?.employmentType ?? "full_time"}>
            <option value="full_time">Full-time</option><option value="part_time">Part-time</option><option value="contract">Contract</option><option value="internship">Internship</option><option value="temporary">Temporary</option><option value="freelance">Freelance</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
          Work arrangement *
          <select name="workplace_type" className={fieldClass} required defaultValue={draft?.workplaceType ?? "onsite"}>
            <option value="onsite">Onsite</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option>
          </select>
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Job location
          <input name="city" defaultValue={draft?.location} className={fieldClass} maxLength={160} placeholder="City, state or country" />
        </label>
        <label className="text-sm font-semibold">
          Experience level
          <select name="experience_level" className={fieldClass} defaultValue={draft?.experienceLevel ?? ""}>
            <option value="">Not specified</option><option value="entry">Entry level</option><option value="junior">Junior</option><option value="mid">Mid-level</option><option value="senior">Senior</option><option value="lead">Lead</option><option value="executive">Executive</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
          Number of openings *
          <input name="openings" type="number" min="1" max="1000" defaultValue={draft?.openings ?? 1} required className={fieldClass} />
        </label>
        <label className="text-sm font-semibold">
          Minimum salary
          <input name="salary_min" defaultValue={draft?.salaryMin ?? ""} type="number" min="0" step="1" className={fieldClass} placeholder="e.g. 200000" />
        </label>
        <label className="text-sm font-semibold">
          Maximum salary
          <input name="salary_max" defaultValue={draft?.salaryMax ?? ""} type="number" min="0" step="1" className={fieldClass} placeholder="e.g. 350000" />
        </label>
        <label className="text-sm font-semibold">
          Salary currency
          <input name="salary_currency" defaultValue={draft?.salaryCurrency} maxLength={3} minLength={3} className={fieldClass} placeholder="NGN, USD, GBP" />
        </label>
        <label className="text-sm font-semibold">
          Application deadline
          <input name="application_deadline" defaultValue={draft?.applicationDeadline} type="date" className={fieldClass} min={new Date().toISOString().slice(0, 10)} />
        </label>
      </div>

      {aiEnabled && <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
        <div className="flex items-center gap-2 text-[#1746D1]"><Sparkles size={18} /><h2 className="font-bold">Xedrion AI job description assistant</h2></div>
        <p className="mt-2 text-sm leading-6 text-slate-600">Describe the person you want to hire, and Xedrion AI will draft the description, key responsibilities and required qualifications for you to review and edit</p>
        <textarea value={aiPrompt} onChange={(event) => setAiPrompt(event.target.value)} className={fieldClass + " min-h-24"} maxLength={4000} placeholder="Example: An experienced accountant with financial reporting, tax, budgeting and financial analysis skills." />
        <button type="button" onClick={generateDescription} disabled={generating} className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1746D1] px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-800 disabled:opacity-60">
          <Sparkles size={16} />{generating ? "Generating with Xedrion…" : "Generate with Xedrion AI"}
        </button>
        {notice && <p role="status" className="mt-3 text-sm font-semibold text-emerald-700">{notice}</p>}
      </section>}

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Key responsibilities
          <textarea name="responsibilities" value={responsibilities} onChange={(event) => setResponsibilities(event.target.value)} className={fieldClass + " min-h-36 resize-y leading-6"} maxLength={12000} placeholder="What will the successful candidate be responsible for?" />
        </label>
        <label className="block text-sm font-semibold">
          Required qualifications and skills
          <textarea name="requirements" value={requirements} onChange={(event) => setRequirements(event.target.value)} className={fieldClass + " min-h-36 resize-y leading-6"} maxLength={12000} placeholder="List the essential qualifications, experience and skills." />
        </label>
      </div>
      <label className="block text-sm font-semibold">
        Review and edit job description *
        <textarea name="description" value={description} onChange={(event) => setDescription(event.target.value)} className={fieldClass + " min-h-64 resize-y leading-6"} required placeholder={aiEnabled ? "Write the role description or generate a first draft with Xedrion AI." : "Write the role description."} />
      </label>
      <p className="text-xs leading-5 text-slate-500">{aiEnabled && "AI content is only a starting point, so review every detail before you post. "}If you leave before posting, your work is saved as a draft in Manage Jobs.</p>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
        <Link href="/recruiter/jobs" className="rounded-xl px-4 py-3 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</Link>
        <button type="button" onClick={shareOnWhatsApp} disabled={saving || generating} className="inline-flex items-center justify-center gap-2 rounded-xl border border-green-200 bg-green-50 px-5 py-3 text-sm font-bold text-green-700 transition hover:bg-green-100 disabled:opacity-60">
          <MessageSquare size={16} />Share to WhatsApp
        </button>
        <button disabled={saving || generating} className="rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? "Posting…" : "Post job"}</button>
      </div>
    </form>
  );
}
