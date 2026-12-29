"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BriefcaseBusiness,
  Camera,
  Check,
  CheckCircle2,
  FileText,
  FolderKanban,
  GraduationCap,
  LayoutGrid,
  Sparkles,
  Trash2,
  UploadCloud,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { ProfileProgress } from "@/src/components/candidate/profile-progress";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { Avatar } from "@/src/components/shared/avatar";
import type { VerificationEntry } from "@/src/features/verification/entry";
import { VerificationCard } from "@/src/features/verification/verification-card";
import { getProfileCompletion, type ProfileTab } from "@/src/lib/candidate/profile-completion";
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

const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: "overview", label: "Overview", icon: UserRound },
  { key: "experience", label: "Experience", icon: BriefcaseBusiness },
  { key: "education", label: "Education", icon: GraduationCap },
  { key: "skills", label: "Skills", icon: Wrench },
  { key: "projects", label: "Projects", icon: FolderKanban },
  { key: "certifications", label: "Certifications", icon: Award },
  { key: "more", label: "More", icon: LayoutGrid },
  { key: "resume", label: "Resume", icon: FileText },
];

const CV_TYPES =
  ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const SUCCESS_MESSAGE_MS = 6000;

/** Someone who has just signed up has no saved profile yet but can still fill one in. */
const EMPTY_PROFILE: ProfileLike = {
  fullName: null,
  headline: null,
  summary: null,
  phone: null,
  contactEmail: null,
  country: null,
  state: null,
  city: null,
  linkedinUrl: null,
  githubUrl: null,
  portfolioUrl: null,
  websiteUrl: null,
  yearsExperience: null,
  workplacePreference: null,
  searchTiming: null,
  onboardingCompleted: false,
  discoverable: false,
  profilePictureKey: null,
};

export default function CandidateProfilePage() {
  const [candidate, setCandidate] = useState<ProfileLike | null>(null);
  const [email, setEmail] = useState("");
  const [isVerified, setIsVerified] = useState(false);
  const [verification, setVerification] = useState<VerificationEntry | null>(null);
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
  /** Changes when the CV fills in the details, so the form shows the new values. */
  const [detailsVersion, setDetailsVersion] = useState(0);
  const editorRef = useRef<HTMLDivElement>(null);
  const pictureRef = useRef<HTMLElement>(null);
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
        setIsVerified(profileData.verified === true);
        setVerification(profileData.verification ?? null);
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
        const requestedTab = TABS.find(({ key }) => key === params.get("tab"));
        if (requestedTab) setActiveTab(requestedTab.key);
        if (params.has("tab")) {
          // The page is drawn once loading ends, a moment after this.
          const target = params.get("tab") === "picture" ? pictureRef : editorRef;
          setTimeout(() => target.current?.scrollIntoView({ block: "start" }), 100);
        }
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

  /** Saves the CV, then reads it to fill in the profile. */
  async function uploadResume(file: File) {
    if (!/\.(pdf|docx?)$/i.test(file.name)) {
      setResumeSuccess("");
      setResumeError("Choose a PDF, DOC or DOCX file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setResumeSuccess("");
      setResumeError("Choose a CV smaller than 5 MB");
      return;
    }
    let documentId: string | null = null;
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
      documentId = payload.document?.id ?? null;
      if (documentId) setResumeId(documentId);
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
      setResumeSuccess("CV uploaded");
    } catch (cause) {
      setResumeError(cause instanceof Error ? cause.message : "Resume upload failed.");
    } finally {
      setUploadingResume(false);
    }
    if (documentId) await buildFromCv(documentId);
  }

  async function buildFromCv(documentId = resumeId) {
    setBuilding(true);
    setBuildError("");
    setBuildMessage("");
    try {
      const response = await fetch("/api/v1/candidate/cv/build-profile", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: documentId ?? undefined }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(
          payload?.error ??
            "We could not build your profile from this CV. Your CV is saved — please retry.",
        );
      }
      await reloadSections();
      setDetailsVersion((version) => version + 1);
      setResumeSuccess("");
      setBuildMessage("Your profile was filled in from your CV. Check each tab and edit anything you like");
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
  const completion = getProfileCompletion({
    profile: candidate,
    hasResume: Boolean(resumeId || resumeUrl),
    hasPicture: Boolean(profilePictureUrl),
    workExperienceCount: sections.workExperience.length,
    educationCount: sections.education.length,
    skillsCount: sections.skills.length,
  });
  const cvBusy = uploadingResume || building;
  const filledTabs: Record<TabKey, boolean> = {
    overview: !completion.missing.some(({ tab }) => tab === "overview"),
    experience: sections.workExperience.length > 0,
    education: sections.education.length > 0,
    skills: sections.skills.length > 0,
    projects: sections.projects.length > 0,
    certifications: sections.certifications.length > 0,
    more: sections.languages.length + sections.awards.length + sections.activities.length > 0,
    resume: Boolean(resumeId || resumeUrl),
  };

  function openStep(tab: ProfileTab) {
    if (tab !== "picture") setActiveTab(tab);
    const target = tab === "picture" ? pictureRef : editorRef;
    // Wait for the chosen tab to be drawn before moving to it.
    requestAnimationFrame(() => target.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const cvStatus = (
    <div aria-live="polite">
      {cvBusy ? (
        <p className="mt-3 text-sm font-semibold text-[#1746D1]">
          {uploadingResume ? "Uploading your CV…" : "Reading your CV and filling in your profile. This can take a minute…"}
        </p>
      ) : resumeError || buildError ? (
        <div role="alert" className="mt-3 text-sm font-medium text-red-700">
          <p>{resumeError || buildError}</p>
          {buildError ? (
            <button type="button" onClick={() => void buildFromCv()} className="mt-1 min-h-11 font-bold underline underline-offset-4">
              Try reading my CV again
            </button>
          ) : null}
        </div>
      ) : buildMessage || resumeSuccess ? (
        <p role="status" className="mt-3 flex items-start gap-1.5 text-sm font-semibold text-emerald-700">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {buildMessage || resumeSuccess}
        </p>
      ) : null}
    </div>
  );

  const cvUploadButton = (
    <label
      className={`mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white shadow-xs transition focus-within:ring-4 focus-within:ring-blue-200 sm:inline-flex ${
        cvBusy ? "opacity-60" : "cursor-pointer hover:bg-[#1237a8]"
      }`}
    >
      <UploadCloud size={18} aria-hidden="true" />
      {cvBusy ? "Please wait…" : resumeUrl ? "Upload a new CV" : "Upload CV and fill my profile"}
      <input
        type="file"
        accept={CV_TYPES}
        disabled={cvBusy}
        className="sr-only"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          // Lets the same file be chosen again after a problem.
          event.currentTarget.value = "";
          if (file) void uploadResume(file);
        }}
      />
    </label>
  );

  const configFor = (key: SectionKey) =>
    SECTION_CONFIGS.find((config) => config.key === key);

  return (
    <div className={`space-y-7 ${justUpdated ? "animate-fade-rise" : ""}`}>
      <header>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">
            YOUR PROFESSIONAL DETAILS
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
            My profile
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-[#64748B]">
            Upload your CV to fill this in, or add your details by hand. You
            can edit anything at any time
          </p>
        </div>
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

      {!loading && !error ? (
        <>
          <section ref={pictureRef} className="scroll-mt-24 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
            <div className="flex items-center gap-4">
              <Avatar src={profilePictureUrl} name={fullName} size="2xl" />
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-bold text-[#0B1B3D]">
                  {fullName || "Your profile"}
                  {isVerified && <VerifiedBadge size="md" className="ml-1.5" />}
                </h2>
                {candidate?.headline ? (
                  <p className="mt-0.5 text-sm font-semibold text-[#1746D1]">
                    {candidate.headline}
                  </p>
                ) : null}
                <p className="mt-1 text-sm text-[#64748B]">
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

          <ProfileProgress completion={completion} onSelect={openStep}>
            {activeTab !== "resume" && (!resumeUrl || cvBusy || buildError || buildMessage || resumeError) ? (
              <>
                {!resumeUrl ? cvUploadButton : null}
                {cvStatus}
              </>
            ) : null}
          </ProfileProgress>

          <div ref={editorRef} className="scroll-mt-24 space-y-7">
          {/* On a phone every section is in view as a grid. Wider screens show a row. */}
          <div
            aria-label="Profile sections"
            role="tablist"
            className="grid grid-cols-4 gap-1.5 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xs sm:flex sm:flex-wrap sm:gap-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none"
          >
            {TABS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              const filled = filledTabs[key];
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(key)}
                  className={`flex min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl px-0.5 py-2 text-[11px] font-bold leading-tight transition max-[359px]:text-[10px] max-[359px]:tracking-tight sm:min-h-0 sm:border sm:px-4 sm:py-2.5 sm:text-sm ${
                    active
                      ? "bg-[#1746D1] text-white shadow-xs sm:border-[#1746D1]"
                      : "text-[#475569] hover:bg-blue-50 sm:border-[#E2E8F0] sm:bg-white sm:text-[#0B1B3D] sm:hover:bg-slate-50"
                  }`}
                >
                  <span className={`relative grid size-9 place-items-center rounded-xl sm:hidden ${active ? "bg-white/20" : "bg-blue-50 text-[#1746D1]"}`}>
                    <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                    {filled ? (
                      <span className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-emerald-600 text-white ring-2 ring-white">
                        <Check size={10} strokeWidth={3.5} aria-hidden="true" />
                        <span className="sr-only">Filled in:</span>
                      </span>
                    ) : null}
                  </span>
                  {label}
                </button>
              );
            })}
          </div>

          {activeTab === "overview" ? (
            <OverviewEditor
              key={detailsVersion}
              profile={candidate ?? EMPTY_PROFILE}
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

              <p className="mt-3 text-sm leading-6 text-[#64748B]">
                Upload a PDF, DOC or DOCX up to 5 MB. We read it and fill in
                your experience, education, skills and more. What you typed
                yourself is kept, and you can edit everything after
              </p>
              {cvUploadButton}
              {cvStatus}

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

              {resumeUrl && !cvBusy ? (
                <button
                  type="button"
                  onClick={() => void buildFromCv()}
                  className="mt-5 flex min-h-11 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-bold text-[#1746D1] transition hover:bg-blue-50"
                >
                  <Sparkles size={15} aria-hidden="true" /> Fill my profile from this CV again
                </button>
              ) : null}
            </section>
          ) : null}
          </div>
        </>
      ) : null}

      {verification && <VerificationCard entry={verification} href="/candidate/verification" />}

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
