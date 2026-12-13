"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react";

export type SectionKey =
  | "workExperience"
  | "education"
  | "skills"
  | "certifications"
  | "projects"
  | "languages"
  | "awards"
  | "activities";

export type SectionEntry = Record<string, unknown> & { id: string };

export type ProfileLike = {
  fullName: string | null;
  headline: string | null;
  summary: string | null;
  phone: string | null;
  contactEmail: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  websiteUrl: string | null;
  yearsExperience: number | null;
  workplacePreference: string | null;
  searchTiming: string | null;
  onboardingCompleted: boolean;
  discoverable: boolean;
  profilePictureKey: string | null;
  updatedAt?: string;
};

type FieldConfig = {
  name: string;
  label: string;
  kind?: "text" | "textarea" | "checkbox";
  placeholder?: string;
};

type SectionConfig = {
  key: SectionKey;
  title: string;
  emptyText: string;
  fields: FieldConfig[];
  summaryFields: string[];
};

export const SECTION_CONFIGS: SectionConfig[] = [
  {
    key: "workExperience",
    title: "Work experience",
    emptyText:
      "No work experience yet. Add your roles manually, or upload a CV on the Resume tab and let Xedrion AI extract them.",
    fields: [
      { name: "company", label: "Company", placeholder: "Employer name" },
      { name: "title", label: "Job title" },
      { name: "employmentType", label: "Employment type", placeholder: "Full-time, contract…" },
      { name: "location", label: "Location" },
      { name: "startDate", label: "Start date", placeholder: "e.g. 2021-03 or Jan 2021" },
      { name: "endDate", label: "End date", placeholder: "Leave blank if current" },
      { name: "isCurrent", label: "I currently work here", kind: "checkbox" },
      { name: "responsibilities", label: "Responsibilities", kind: "textarea" },
      { name: "achievements", label: "Achievements", kind: "textarea" },
      { name: "technologies", label: "Technologies and tools", placeholder: "Comma separated" },
    ],
    summaryFields: ["company", "title", "startDate", "endDate"],
  },
  {
    key: "education",
    title: "Education",
    emptyText:
      "No education entries yet. Add your qualifications, or extract them from your CV on the Resume tab.",
    fields: [
      { name: "institution", label: "Institution" },
      { name: "degree", label: "Degree" },
      { name: "qualification", label: "Qualification" },
      { name: "fieldOfStudy", label: "Field of study" },
      { name: "startDate", label: "Start date", placeholder: "e.g. 2018-09" },
      { name: "endDate", label: "End date", placeholder: "e.g. 2022-06" },
      { name: "grade", label: "Grade / result" },
      { name: "achievements", label: "Achievements & notes", kind: "textarea" },
    ],
    summaryFields: ["institution", "degree", "fieldOfStudy"],
  },
  {
    key: "skills",
    title: "Skills",
    emptyText:
      "No skills listed yet. Add the skills you want employers to find, or extract them from your CV.",
    fields: [
      { name: "name", label: "Skill name" },
      { name: "category", label: "Category", placeholder: "Technical, Cloud, Design…" },
      { name: "proficiency", label: "Proficiency (optional)", placeholder: "Only if your CV states it" },
      { name: "evidence", label: "Evidence (optional)", placeholder: "Where you used this skill" },
    ],
    summaryFields: ["name", "category", "proficiency"],
  },
  {
    key: "certifications",
    title: "Certifications",
    emptyText: "No certifications yet. You can add them manually or from your CV.",
    fields: [
      { name: "name", label: "Certification name" },
      { name: "issuer", label: "Issuing organization" },
      { name: "issueDate", label: "Issue date" },
      { name: "expirationDate", label: "Expiration date" },
      { name: "credentialId", label: "Credential ID" },
      { name: "credentialUrl", label: "Verification URL" },
    ],
    summaryFields: ["name", "issuer", "issueDate"],
  },
  {
    key: "projects",
    title: "Projects",
    emptyText:
      "No projects yet. Showcase your work by adding a project, or extract projects from your CV.",
    fields: [
      { name: "name", label: "Project name" },
      { name: "description", label: "Description", kind: "textarea" },
      { name: "role", label: "Your role" },
      { name: "technologies", label: "Technologies used", placeholder: "Comma separated" },
      { name: "startDate", label: "Start date" },
      { name: "endDate", label: "End date" },
      { name: "url", label: "Project URL" },
      { name: "githubUrl", label: "GitHub URL" },
      { name: "achievements", label: "Achievements", kind: "textarea" },
    ],
    summaryFields: ["name", "role"],
  },
  {
    key: "languages",
    title: "Languages",
    emptyText: "No languages listed yet.",
    fields: [
      { name: "name", label: "Language" },
      { name: "proficiency", label: "Proficiency", placeholder: "Native, fluent, professional…" },
    ],
    summaryFields: ["name", "proficiency"],
  },
  {
    key: "awards",
    title: "Awards and achievements",
    emptyText: "No awards or achievements listed yet.",
    fields: [
      { name: "name", label: "Award / achievement name" },
      { name: "issuer", label: "Issuing organization" },
      { name: "date", label: "Date" },
      { name: "description", label: "Description", kind: "textarea" },
    ],
    summaryFields: ["name", "issuer", "date"],
  },
  {
    key: "activities",
    title: "Publications and professional activities",
    emptyText:
      "No publications or professional activities listed yet. Add research, memberships, volunteering, conferences, or training.",
    fields: [
      { name: "kind", label: "Type", placeholder: "publication, research, membership, volunteering, conference, training, other" },
      { name: "title", label: "Title" },
      { name: "organization", label: "Organization" },
      { name: "date", label: "Date" },
      { name: "description", label: "Description", kind: "textarea" },
      { name: "url", label: "Link" },
    ],
    summaryFields: ["title", "kind", "organization"],
  },
];

const inputClass =
  "mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-50";

function entryLabel(config: SectionConfig, entry: SectionEntry) {
  const parts = config.summaryFields
    .map((field) => entry[field])
    .filter((value): value is string => typeof value === "string" && Boolean(value));
  return parts.join(" · ") || "Entry";
}

function EntryForm({
  config,
  initial,
  submitLabel,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  config: SectionConfig;
  initial?: SectionEntry | null;
  submitLabel: string;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const seed: Record<string, unknown> = {};
    for (const field of config.fields) {
      seed[field.name] =
        field.kind === "checkbox"
          ? Boolean(initial?.[field.name])
          : typeof initial?.[field.name] === "string"
            ? initial[field.name]
            : "";
    }
    return seed;
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(values);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-blue-100 bg-[#F8FAFF] p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {config.fields.map((field) => {
          if (field.kind === "checkbox") {
            return (
              <label key={field.name} className="flex items-center gap-2 text-sm font-semibold text-[#0B1B3D] sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(values[field.name])}
                  onChange={(event) =>
                    setValues((prev) => ({ ...prev, [field.name]: event.target.checked }))
                  }
                  className="size-4 rounded border-slate-300 accent-[#1746D1]"
                />
                {field.label}
              </label>
            );
          }
          return (
            <label
              key={field.name}
              className={`block text-xs font-bold uppercase tracking-wider text-[#0B1B3D] ${
                field.kind === "textarea" ? "sm:col-span-2" : ""
              }`}
            >
              {field.label}
              {field.kind === "textarea" ? (
                <textarea
                  className={inputClass + " min-h-24"}
                  value={String(values[field.name] ?? "")}
                  placeholder={field.placeholder}
                  onChange={(event) =>
                    setValues((prev) => ({ ...prev, [field.name]: event.target.value }))
                  }
                />
              ) : (
                <input
                  className={inputClass}
                  value={String(values[field.name] ?? "")}
                  placeholder={field.placeholder}
                  onChange={(event) =>
                    setValues((prev) => ({ ...prev, [field.name]: event.target.value }))
                  }
                />
              )}
            </label>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-red-700">{error}</p>
      ) : null}
      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#1746D1] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-50"
        >
          {busy ? "Saving…" : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1B3D] hover:bg-slate-50 disabled:opacity-50"
        >
          <X size={15} /> Cancel
        </button>
      </div>
    </form>
  );
}

export function SectionEditor({
  config,
  entries,
  onChanged,
}: {
  config: SectionConfig;
  entries: SectionEntry[];
  onChanged: (section: SectionKey, entry?: SectionEntry, action?: "create" | "update" | "delete", entryId?: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createEntry(values: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/candidate/profile/sections", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: config.key, values }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Unable to save this entry.");
      }
      setAdding(false);
      onChanged(config.key, payload.entry as SectionEntry, "create");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save this entry.");
    } finally {
      setBusy(false);
    }
  }

  async function updateEntry(id: string, values: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/candidate/profile/sections", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: config.key, id, values }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Unable to update this entry.");
      }
      setEditingId(null);
      onChanged(config.key, payload.entry as SectionEntry, "update");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update this entry.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteEntry(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/candidate/profile/sections", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: config.key, id }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Unable to remove this entry.");
      }
      setConfirmDeleteId(null);
      onChanged(config.key, undefined, "delete", id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to remove this entry.");
    } finally {
      setBusy(false);
    }
  }

  const editingEntry = entries.find((entry) => entry.id === editingId) ?? null;

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#0B1B3D]">{config.title}</h2>
        {!adding && !editingId ? (
          <button
            type="button"
            onClick={() => { setAdding(true); setError(""); }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1746D1] px-3.5 py-2 text-sm font-bold text-white transition hover:bg-[#1237a8]"
          >
            <Plus size={15} /> Add
          </button>
        ) : null}
      </div>

      {error && editingId === null && !adding ? (
        <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>
      ) : null}

      <div className="mt-5 space-y-3">
        {entries.length === 0 && !adding ? (
          <p className="rounded-xl bg-[#F8FAFF] p-4 text-sm leading-6 text-[#64748B]">
            {config.emptyText}
          </p>
        ) : null}

        {entries.map((entry) => (
          <div key={entry.id} className="rounded-xl border border-[#E2E8F0] p-4">
            {editingId === entry.id ? (
              <EntryForm
                config={config}
                initial={entry}
                submitLabel="Save changes"
                busy={busy}
                error={error}
                onCancel={() => { setEditingId(null); setError(""); }}
                onSubmit={(values) => updateEntry(entry.id, values)}
              />
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-bold text-[#0B1B3D]">{entryLabel(config, entry)}</p>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      aria-label={`Edit ${entryLabel(config, entry)}`}
                      onClick={() => { setEditingId(entry.id); setError(""); }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-bold text-[#0B1B3D] hover:bg-slate-50"
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    {confirmDeleteId === entry.id ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void deleteEntry(entry.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        <Trash2 size={13} /> {busy ? "Removing…" : "Confirm remove"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remove ${entryLabel(config, entry)}`}
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </div>
                </div>
                <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  {config.fields
                    .filter((field) => field.kind !== "checkbox")
                    .map((field) => {
                      const value = entry[field.name];
                      if (typeof value !== "string" || !value) return null;
                      return (
                        <div key={field.name}>
                          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                            {field.label}
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-line text-sm text-[#0B1B3D]">{value}</dd>
                        </div>
                      );
                    })}
                  {entry.isCurrent === true ? (
                    <p className="text-xs font-bold text-emerald-700">Current role</p>
                  ) : null}
                </dl>
              </>
            )}
          </div>
        ))}

        {adding ? (
          <EntryForm
            config={config}
            submitLabel="Add entry"
            busy={busy}
            error={error}
            onCancel={() => { setAdding(false); setError(""); }}
            onSubmit={createEntry}
          />
        ) : null}

        {editingEntry && editingId !== editingEntry.id ? null : null}
      </div>
    </section>
  );
}

const SEARCH_TIMINGS = [
  { value: "immediately", label: "Immediately" },
  { value: "within_2_weeks", label: "Within 2 weeks" },
  { value: "within_1_month", label: "Within 1 month" },
  { value: "within_3_months", label: "Within 3 months" },
  { value: "exploring", label: "Just exploring" },
];

const WORK_PREFERENCES = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
  { value: "any", label: "Open to any" },
];

export function OverviewEditor({
  profile,
  email,
  onSaved,
}: {
  profile: ProfileLike;
  email: string;
  onSaved: (profile: ProfileLike) => void;
}) {
  const [form, setForm] = useState({
    fullName: profile.fullName ?? "",
    headline: profile.headline ?? "",
    summary: profile.summary ?? "",
    phone: profile.phone ?? "",
    contactEmail: profile.contactEmail ?? "",
    country: profile.country ?? "",
    state: profile.state ?? "",
    city: profile.city ?? "",
    linkedinUrl: profile.linkedinUrl ?? "",
    githubUrl: profile.githubUrl ?? "",
    portfolioUrl: profile.portfolioUrl ?? "",
    websiteUrl: profile.websiteUrl ?? "",
    yearsExperience: profile.yearsExperience == null ? "" : String(profile.yearsExperience),
    workplacePreference: profile.workplacePreference ?? "",
    searchTiming: profile.searchTiming ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  function set(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSuccess(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body: Record<string, unknown> = {
        fullName: form.fullName.trim() || null,
        headline: form.headline.trim() || null,
        summary: form.summary.trim() || null,
        phone: form.phone.trim() || null,
        contactEmail: form.contactEmail.trim() || null,
        country: form.country.trim() || null,
        state: form.state.trim() || null,
        city: form.city.trim() || null,
        linkedinUrl: form.linkedinUrl.trim() || null,
        githubUrl: form.githubUrl.trim() || null,
        portfolioUrl: form.portfolioUrl.trim() || null,
        websiteUrl: form.websiteUrl.trim() || null,
        yearsExperience: form.yearsExperience === "" ? null : Number(form.yearsExperience),
        workplacePreference: form.workplacePreference || null,
        searchTiming: form.searchTiming || null,
      };
      const response = await fetch("/api/v1/candidate/profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Unable to save your profile.");
      }
      onSaved(payload.profile as ProfileLike);
      setSuccess(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save your profile.");
    } finally {
      setBusy(false);
    }
  }

  const textFields: { name: keyof typeof form; label: string; placeholder?: string; textarea?: boolean }[] = [
    { name: "fullName", label: "Full name" },
    { name: "headline", label: "Professional headline", placeholder: "e.g. Backend Engineer" },
    { name: "summary", label: "Professional summary", textarea: true },
    { name: "phone", label: "Phone number" },
    { name: "contactEmail", label: "CV contact email" },
    { name: "country", label: "Country" },
    { name: "state", label: "State / region" },
    { name: "city", label: "City" },
    { name: "linkedinUrl", label: "LinkedIn URL" },
    { name: "githubUrl", label: "GitHub URL" },
    { name: "portfolioUrl", label: "Portfolio URL" },
    { name: "websiteUrl", label: "Website URL" },
  ];

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
      <h2 className="text-lg font-bold text-[#0B1B3D]">Personal details & career preferences</h2>
      <p className="mt-1 text-sm leading-6 text-[#64748B]">
        Account email: <span className="font-semibold text-[#0B1B3D]">{email || "—"}</span> (sign-in
        identity). Fields below were extracted from your CV where available and can be edited freely.
        Career preferences are optional and are never required to complete your profile.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
        {textFields.map((field) => (
          <label
            key={field.name}
            className={`block text-xs font-bold uppercase tracking-wider text-[#0B1B3D] ${
              field.textarea ? "sm:col-span-2" : ""
            }`}
          >
            {field.label}
            {field.textarea ? (
              <textarea
                className={inputClass + " min-h-28"}
                value={form[field.name]}
                placeholder={field.placeholder}
                onChange={(event) => set(field.name, event.target.value)}
              />
            ) : (
              <input
                className={inputClass}
                value={form[field.name]}
                placeholder={field.placeholder}
                onChange={(event) => set(field.name, event.target.value)}
              />
            )}
          </label>
        ))}

        <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1B3D]">
          Years of experience
          <input
            className={inputClass}
            type="number"
            min={0}
            max={100}
            step={1}
            value={form.yearsExperience}
            onChange={(event) => set("yearsExperience", event.target.value)}
          />
        </label>

        <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1B3D]">
          Preferred work arrangement (optional)
          <select
            className={inputClass}
            value={form.workplacePreference}
            onChange={(event) => set("workplacePreference", event.target.value)}
          >
            <option value="">Not set</option>
            {WORK_PREFERENCES.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1B3D]">
          Job search timing (optional)
          <select
            className={inputClass}
            value={form.searchTiming}
            onChange={(event) => set("searchTiming", event.target.value)}
          >
            <option value="">Not set</option>
            {SEARCH_TIMINGS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save profile details"}
          </button>
          {error ? (
            <p role="alert" className="text-sm font-medium text-red-700">{error}</p>
          ) : success ? (
            <p role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
              <CheckCircle2 size={16} /> Saved.
            </p>
          ) : null}
        </div>
      </form>
    </section>
  );
}
