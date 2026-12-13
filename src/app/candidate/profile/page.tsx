"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  FileText,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Avatar } from "@/src/components/shared/avatar";
import {
  OverviewEditor,
  SECTION_CONFIGS,
  SectionEditor,
  type ProfileLike,
  type SectionEntry,
  type SectionKey,
} from "./profile-sections";

type SectionsMap = Record<SectionKey, SectionEntry[]>;

const EMPTY_SECTIONS: SectionsMap = {
  workExperience: [],
  education: [],
  skills: [],
  certifications: [],
  projects: [],
  languages: [],
  awards: [],
  activities: [],
};

type TabKey =
  | "overview"
  | "experience"
  | "education"
  | "skills"
  | "projects"
  | "certifications"
  | "more"
  | "resume";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "experience", label: "Experience" },
  { key: "education", label: "Education" },
  { key: "skills", label: "Skills" },
  { key: "projects", label: "Projects" },
  { key: "certifications", label: "Certifications" },
  { key: "more", label: "More" },
  { key: "resume", label: "Resume" },
];

const SUCCESS_MESSAGE_MS = 6000;

export default function CandidateProfilePage() {
  const [candidate, setCandidate] = useState<ProfileLike | null>(null);
  const [email, setEmail] = useState("");
  const [sections, setSections] = useState<SectionsMap>(EMPTY_SECTIONS);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [resumeUrl, setResumeUrl] = useState("");
  const [resumeName, setResumeName] = useState("");
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [building, setBuilding] = useState(false);
  const [buildMessage, setBuildMessage] = useState("");
  const [buildError, setBuildError] = useState("");
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const [pictureError, setPictureError] = useState("");
  const [pictureSuccess, setPictureSuccess] = useState("");
  const [resumeError, setResumeError] = useState("");
  const [resumeSuccess, setResumeSuccess] = useState("");
  const [visibilityError, setVisibilityError] = useState("");
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [justUpdated, setJustUpdated] = useState(false);
  const successTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function showPictureSuccess(message: string) {
    setPictureError("");
    setPictureSuccess(message);
    clearTimeout(successTimer.current);
    successTimer.current = setTimeout(() => setPictureSuccess(""), SUCCESS_MESSAGE_MS);
  }

  useEffect(() => () => clearTimeout(successTimer.current), []);

  async function reloadSections() {
    const response = await fetch("/api/v1/candidate/profile/sections", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) return;
    const payload = await response.json().catch(() => null);
    if (payload?.success) {
      setSections({ ...EMPTY_SECTIONS, ...(payload.sections ?? {}) });
      if (payload.profile) setCandidate(payload.profile as ProfileLike);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const [profileResponse, sectionsResponse, resumeResponse, pictureResponse] =
          await Promise.all([
            fetch("/api/v1/candidate/profile", {
              credentials: "same-origin",
              cache: "no-store",
            }),
            fetch("/api/v1/candidate/profile/sections", {
              credentials: "same-origin",
              cache: "no-store",
            }),
            fetch("/api/v1/candidate/resume", {
              credentials: "same-origin",
              cache: "no-store",
            }),
            fetch("/api/v1/candidate/profile-picture", {
              credentials: "same-origin",
              cache: "no-store",
            }),
          ]);

        if (!active) return;

        if (profileResponse.status === 401) {
          setError("Sign in to view your candidate profile");
          return;
        }

        const profileData = await profileResponse.json().catch(() => null);
        if (!profileResponse.ok || !profileData?.success) {
          throw new Error(profileData?.error || "Unable to retrieve your profile.");
        }

        setEmail(profileData.email ?? "");
        setCandidate(profileData.profile ?? null);

        if (sectionsResponse.ok) {
          const sectionsData = await sectionsResponse.json().catch(() => null);
          if (active && sectionsData?.success) {
            setSections({ ...EMPTY_SECTIONS, ...(sectionsData.sections ?? {}) });
            if (sectionsData.profile) {
              setCandidate((prev) => prev ?? (sectionsData.profile as ProfileLike));
            }
          }
        }

        if (resumeResponse.ok) {
          const resumeData = await resumeResponse.json().catch(() => null);
          if (active && resumeData?.success && resumeData.resume?.url) {
            setResumeUrl(resumeData.resume.url);
            setResumeName(resumeData.resume.originalName);
            setResumeId(resumeData.resume.id ?? null);
          }
        }

        if (pictureResponse.ok) {
          const pictureData = await pictureResponse.json().catch(() => null);
          if (active && pictureData?.success && pictureData.profilePictureUrl) {
            setProfilePictureUrl(pictureData.profilePictureUrl);
          }
        }

        const params = new URLSearchParams(window.location.search);
        if (params.get("updated")) {
          setJustUpdated(true);
          showPictureSuccess("Your profile was updated successfully.");
          params.delete("updated");
          const query = params.toString();
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${query ? `?${query}` : ""}`,
          );
        }
      } catch (err) {
        console.error("Candidate profile loading failed:", err);
        if (active) setError("We couldn't load your profile. Please try again");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
    // Runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSectionChanged(
    section: SectionKey,
    entry?: SectionEntry,
    action?: "create" | "update" | "delete",
    entryId?: string,
  ) {
    setSections((prev) => {
      const current = prev[section];
      if (action === "create" && entry) return { ...prev, [section]: [...current, entry] };
      if (action === "update" && entry) {
        return {
          ...prev,
          [section]: current.map((row) => (row.id === entry.id ? entry : row)),
        };
      }
      if (action === "delete" && entryId) {
        return { ...prev, [section]: current.filter((row) => row.id !== entryId) };
      }
      return prev;
    });
  }

  async function uploadProfilePicture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("profilePicture");
    const file =
      fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
    if (!file) return;
    setUploadingPicture(true);
    setPictureError("");
    setPictureSuccess("");
    try {
      const body = new FormData();
      body.append("profilePicture", file);
      const response = await fetch("/api/v1/candidate/profile-picture", {
        method: "POST",
        credentials: "same-origin",
        body,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        const message = payload?.error ?? "Profile picture upload failed.";
        throw new Error(payload?.detail ? `${message} (${payload.detail})` : message);
      }
      setProfilePictureUrl(payload.profilePictureUrl ?? null);
      form.reset();
      showPictureSuccess("Picture uploaded successfully.");
    } catch (cause) {
      setPictureSuccess("");
      setPictureError(
        cause instanceof Error ? cause.message : "Profile picture upload failed.",
      );
    } finally {
      setUploadingPicture(false);
    }
  }

  async function removeProfilePicture() {
    setUploadingPicture(true);
    setPictureError("");
    setPictureSuccess("");
    try {
      const response = await fetch("/api/v1/candidate/profile-picture", {
        method: "DELETE",
        credentials: "same-origin",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Failed to remove profile picture.");
      }
      setProfilePictureUrl(null);
      showPictureSuccess("Picture removed.");
    } catch (cause) {
      setPictureError(
        cause instanceof Error ? cause.message : "Failed to remove profile picture.",
      );
    } finally {
      setUploadingPicture(false);
    }
  }

  async function uploadResume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("resume");
    const file =
      fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
    if (!file) return;
    setUploadingResume(true);
    setResumeError("");
    setResumeSuccess("");
    setBuildMessage("");
    setBuildError("");
    try {
      const body = new FormData();
      body.append("resume", file);
      const response = await fetch("/api/v1/candidate/resume", {
        method: "POST",
        credentials: "same-origin",
        body,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Resume upload failed.");
      }
      if (payload.document?.id) setResumeId(payload.document.id);
      const latest = await fetch("/api/v1/candidate/resume", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const latestPayload = await latest.json().catch(() => null);
      if (latest.ok && latestPayload?.resume) {
        setResumeUrl(latestPayload.resume.url);
        setResumeName(latestPayload.resume.originalName);
        setResumeId(latestPayload.resume.id ?? payload.document?.id ?? null);
      }
      form.reset();
      setResumeSuccess(
        "CV uploaded successfully. Use “Build my profile from this CV” to extract and save its information.",
      );
    } catch (cause) {
      setResumeError(cause instanceof Error ? cause.message : "Resume upload failed.");
    } finally {
      setUploadingResume(false);
    }
  }

  async function buildFromCv() {
    setBuilding(true);
    setBuildError("");
    setBuildMessage("");
    try {
      const response = await fetch("/api/v1/candidate/cv/build-profile", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: resumeId ?? undefined }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(
          payload?.error ??
            "We could not build your profile from this CV. Your CV is saved — please retry.",
        );
      }
      await reloadSections();
      setBuildMessage(
        "Your profile was built from your CV. Review each tab and edit anything you like.",
      );
    } catch (cause) {
      setBuildError(
        cause instanceof Error
          ? cause.message
          : "We could not build your profile from this CV. Please retry.",
      );
    } finally {
      setBuilding(false);
    }
  }

  async function updateDiscoverability() {
    if (!candidate) return;
    const discoverable = !candidate.discoverable;
    setSavingVisibility(true);
    setVisibilityError("");
    try {
      const response = await fetch("/api/v1/candidate/visibility", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discoverable }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error ?? "Unable to update profile visibility.");
      }
      setCandidate({ ...candidate, discoverable: result.discoverable });
    } catch (cause) {
      setVisibilityError(
        cause instanceof Error
          ? cause.message
          : "Unable to update profile visibility.",
      );
    } finally {
      setSavingVisibility(false);
    }
  }

  const fullName = candidate?.fullName ?? "";
  const sectionTotals = Object.values(sections).reduce(
    (sum, rows) => sum + rows.length,
    0,
  );
  const configFor = (key: SectionKey) =>
    SECTION_CONFIGS.find((config) => config.key === key);

  return (
    <div className={`space-y-7 ${justUpdated ? "animate-fade-rise" : ""}`}>
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">
            YOUR PROFESSIONAL DETAILS
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
            My profile
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-[#64748B]">
            Built automatically from your CV — review, edit, and add anything
            at any time.
          </p>
        </div>
        <Link
          href="/applicant?next=%2Fcandidate%2Fprofile"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] sm:self-auto"
        >
          <Sparkles size={15} /> Build from CV <ArrowRight size={15} />
        </Link>
      </header>

      {loading ? (
        <p className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">
          Loading your profile…
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </p>
      ) : null}

      {!loading && !error && !candidate?.onboardingCompleted ? (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-6">
          <h2 className="font-bold text-[#0B1B3D]">Build your profile from your CV</h2>
          <p className="mt-1 text-sm leading-6 text-[#475569]">
            Upload your CV and Xedrion AI will extract your experience,
            education, skills, and more into this profile automatically. You
            only need your CV — no long forms.
          </p>
          <Link
            href="/applicant"
            className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#1746D1] hover:underline"
          >
            Upload my CV <ArrowRight size={15} />
          </Link>
        </section>
      ) : null}

      {!loading && !error ? (
        <>
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
            <div className="flex items-center gap-4">
              <Avatar src={profilePictureUrl} name={fullName} size="2xl" />
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-bold text-[#0B1B3D]">
                  {fullName || "Your profile"}
                </h2>
                {candidate?.headline ? (
                  <p className="mt-0.5 text-sm font-semibold text-[#1746D1]">
                    {candidate.headline}
                  </p>
                ) : null}
                <p className="mt-1 text-sm text-[#64748B]">
                  {candidate?.onboardingCompleted
                    ? "Onboarding complete"
                    : "Onboarding not completed yet"}
                  {" · "}
                  {sectionTotals} profile entr{sectionTotals === 1 ? "y" : "ies"} across
                  experience, education, skills, and more
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <form onSubmit={uploadProfilePicture} className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[#1746D1] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]">
                  <Camera size={16} />
                  {uploadingPicture
                    ? "Uploading…"
                    : profilePictureUrl
                      ? "Change picture"
                      : "Upload picture"}
                  <input
                    name="profilePicture"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(event) => {
                      if (event.currentTarget.files?.length) {
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    disabled={uploadingPicture}
                  />
                </label>
                {profilePictureUrl && (
                  <button
                    type="button"
                    onClick={removeProfilePicture}
                    disabled={uploadingPicture}
                    className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                  >
                    <Trash2 size={16} /> Remove
                  </button>
                )}
              </form>
              <div aria-live="polite" className="min-h-5">
                {pictureError ? (
                  <p role="alert" className="animate-fade-rise text-sm text-red-700">
                    {pictureError}
                  </p>
                ) : pictureSuccess ? (
                  <p
                    role="status"
                    className="animate-fade-rise inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700"
                  >
                    <CheckCircle2 size={16} aria-hidden="true" /> {pictureSuccess}
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          <nav
            aria-label="Profile sections"
            role="tablist"
            className="flex gap-2 overflow-x-auto pb-1"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                    active
                      ? "bg-[#1746D1] text-white shadow-xs"
                      : "border border-[#E2E8F0] bg-white text-[#0B1B3D] hover:bg-slate-50"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {activeTab === "overview" && candidate ? (
            <OverviewEditor
              key={`${candidate.fullName ?? ""}-${candidate.updatedAt ?? ""}`}
              profile={candidate}
              email={email}
              onSaved={(profile) => setCandidate(profile)}
            />
          ) : null}

          {activeTab === "experience" && configFor("workExperience") ? (
            <SectionEditor
              config={configFor("workExperience") as NonNullable<
                ReturnType<typeof configFor>
              >}
              entries={sections.workExperience}
              onChanged={handleSectionChanged}
            />
          ) : null}

          {activeTab === "education" && configFor("education") ? (
            <SectionEditor
              config={configFor("education") as NonNullable<ReturnType<typeof configFor>>}
              entries={sections.education}
              onChanged={handleSectionChanged}
            />
          ) : null}

          {activeTab === "skills" && configFor("skills") ? (
            <SectionEditor
              config={configFor("skills") as NonNullable<ReturnType<typeof configFor>>}
              entries={sections.skills}
              onChanged={handleSectionChanged}
            />
          ) : null}

          {activeTab === "projects" && configFor("projects") ? (
            <SectionEditor
              config={configFor("projects") as NonNullable<ReturnType<typeof configFor>>}
              entries={sections.projects}
              onChanged={handleSectionChanged}
            />
          ) : null}

          {activeTab === "certifications" && configFor("certifications") ? (
            <SectionEditor
              config={configFor("certifications") as NonNullable<
                ReturnType<typeof configFor>
              >}
              entries={sections.certifications}
              onChanged={handleSectionChanged}
            />
          ) : null}

          {activeTab === "more" ? (
            <div className="space-y-7">
              {(["languages", "awards", "activities"] as SectionKey[]).map((key) => {
                const config = configFor(key);
                if (!config) return null;
                return (
                  <SectionEditor
                    key={key}
                    config={config}
                    entries={sections[key]}
                    onChanged={handleSectionChanged}
                  />
                );
              })}
            </div>
          ) : null}

          {activeTab === "resume" ? (
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                  <FileText size={18} />
                </span>
                <h2 className="font-bold text-[#0B1B3D]">Resume</h2>
              </div>

              <form onSubmit={uploadResume} className="mt-5 space-y-3">
                <label className="block text-sm font-medium text-[#0B1B3D]">
                  Upload or replace your CV (PDF, DOC or DOCX, max 5 MB)
                  <input
                    name="resume"
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    required
                    className="mt-2 block w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] p-3 text-sm text-[#0B1B3D]"
                  />
                </label>
                {resumeError ? (
                  <p role="alert" className="animate-fade-rise text-sm text-red-700">
                    {resumeError}
                  </p>
                ) : resumeSuccess ? (
                  <p
                    role="status"
                    className="animate-fade-rise inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700"
                  >
                    <CheckCircle2 size={16} aria-hidden="true" /> {resumeSuccess}
                  </p>
                ) : null}
                <button
                  disabled={uploadingResume}
                  className="rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] disabled:opacity-50"
                >
                  {uploadingResume ? "Uploading…" : "Upload CV"}
                </button>
              </form>

              <p className="mt-4 text-sm text-[#64748B]">
                {resumeUrl
                  ? `Current CV: ${resumeName || "Uploaded document"}`
                  : "No resume uploaded"}
              </p>

              {resumeUrl ? (
                <a
                  href={resumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-[#1746D1] hover:underline"
                >
                  View resume <ArrowRight size={15} />
                </a>
              ) : null}

              <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
                <h3 className="flex items-center gap-2 font-bold text-[#1746D1]">
                  <Sparkles size={17} /> Build my profile from this CV
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-[#475569]">
                  Xedrion AI extracts your experience, education, skills,
                  certifications, projects, and more from your uploaded CV and
                  saves them to your profile. Existing entries are matched and
                  updated carefully — nothing is duplicated or deleted.
                </p>
                <button
                  type="button"
                  onClick={() => void buildFromCv()}
                  disabled={building || !resumeUrl}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles size={15} />
                  {building ? "Building your profile…" : "Build my profile from this CV"}
                </button>
                {buildError ? (
                  <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                    {buildError} Your CV remains saved — you can retry.
                  </p>
                ) : buildMessage ? (
                  <p
                    role="status"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700"
                  >
                    <CheckCircle2 size={16} aria-hidden="true" /> {buildMessage}
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
        <h2 className="font-bold text-[#0B1B3D]">Privacy and account settings</h2>
        <p className="mt-1 text-sm leading-6 text-[#64748B]">
          Choose whether your name, location, and experience appear in employer
          talent searches, while your CV and contact details remain private
        </p>
        <button
          type="button"
          disabled={!candidate?.onboardingCompleted || savingVisibility}
          aria-pressed={candidate?.discoverable ?? false}
          onClick={() => void updateDiscoverability()}
          className="mt-4 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1B3D] shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {savingVisibility
            ? "Saving privacy setting…"
            : candidate?.discoverable
              ? "Profile discoverable. Turn off"
              : "Profile private. Allow employer discovery"}
        </button>
        {visibilityError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {visibilityError}
          </p>
        )}
        <Link
          href="/account?next=%2Fcandidate%2Fprofile"
          className="mt-4 block text-sm font-bold text-[#1746D1] hover:underline"
        >
          Account sign-in settings
        </Link>
      </section>

      <section className="rounded-2xl border border-blue-100 bg-[#F2F6FE] p-6 sm:p-8">
        <p className="text-lg font-bold text-[#0B1B3D]">
          Looking to hire talented people?
        </p>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#475569]">
          Find qualified professionals and manage your recruitment with Xedruo
          Career
        </p>
        <Link
          href="/recruiter-onboarding"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-slate-50"
        >
          Hire Talent: Get Started <ArrowRight size={16} />
        </Link>
      </section>
    </div>
  );
}
