"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  CircleUserRound,
  FileText,
  MapPin,
  Camera,
  Trash2,
  X,
} from "lucide-react";
import { Avatar } from "@/src/components/shared/avatar";

type CandidateProfile = {
  fullName: string | null;
  phone: string | null;
  country: string | null;
  state: string | null;
  yearsExperience: number | null;
  searchTiming: string | null;
  workplacePreference: string | null;
  onboardingCompleted: boolean;
  discoverable: boolean;
  profilePictureKey: string | null;
};

type ProfileResponse = {
  success?: boolean;
  profile?: CandidateProfile | null;
  email?: string | null;
  error?: string;
};

type ResumeResponse = {
  success?: boolean;
  resume?: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    url: string;
  } | null;
  error?: string;
};

type ProfilePictureResponse = {
  success?: boolean;
  profilePictureUrl?: string | null;
  message?: string;
  error?: string;
  detail?: string;
};

const SUCCESS_MESSAGE_MS = 6000;

const searchTimingLabels: Record<string, string> = {
  immediately: "Immediately",
  within_2_weeks: "Within 2 weeks",
  within_1_month: "Within 1 month",
  within_3_months: "Within 3 months",
  exploring: "Just exploring",
};

const workPreferenceLabels: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
  any: "Open to any",
};

export default function CandidateProfilePage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [candidate, setCandidate] = useState<CandidateProfile | null>(null);
  const [location, setLocation] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [resumeName, setResumeName] = useState("");
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const [pictureError, setPictureError] = useState("");
  const [pictureSuccess, setPictureSuccess] = useState("");
  const [justUpdated, setJustUpdated] = useState(false);
  const successTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [resumeError, setResumeError] = useState("");
  const [resumeSuccess, setResumeSuccess] = useState("");
  const [visibilityError, setVisibilityError] = useState("");
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function showPictureSuccess(message: string) {
    setPictureError("");
    setPictureSuccess(message);
    clearTimeout(successTimer.current);
    successTimer.current = setTimeout(() => setPictureSuccess(""), SUCCESS_MESSAGE_MS);
  }

  useEffect(() => () => clearTimeout(successTimer.current), []);

  function consumeUpdatedFlag() {
    // Arriving back from "Update profile": show the confirmation once, then
    // drop the flag from the address bar so a refresh doesn't repeat it.
    const params = new URLSearchParams(window.location.search);
    const updated = params.get("updated");
    if (updated !== "1" && updated !== "cv") return;

    setJustUpdated(true);
    showPictureSuccess(
      updated === "cv"
        ? "Profile updated and CV uploaded successfully."
        : "Profile updated successfully.",
    );
    params.delete("updated");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}`,
    );
  }

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const [profileResponse, resumeResponse, pictureResponse] = await Promise.all([
          fetch("/api/v1/candidate/profile", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }),
          fetch("/api/v1/candidate/resume", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }),
          fetch("/api/v1/candidate/profile-picture", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }),
        ]);

        if (!active) return;

        if (profileResponse.status === 401) {
          setError("Sign in to view your candidate profile");
          return;
        }

        const profileData =
          (await profileResponse.json()) as ProfileResponse;

        if (!profileResponse.ok || !profileData.success) {
          throw new Error(
            profileData.error || "Unable to retrieve your profile.",
          );
        }

        const profile = profileData.profile ?? null;

        setEmail(profileData.email ?? "");
        setFullName(profile?.fullName ?? "");
        setLocation(
          [profile?.state, profile?.country].filter(Boolean).join(", "),
        );
        setCandidate(profile);
        consumeUpdatedFlag();

        if (resumeResponse.ok) {
          const resumeData =
            (await resumeResponse.json()) as ResumeResponse;

          if (active && resumeData.success && resumeData.resume?.url) {
            setResumeUrl(resumeData.resume.url);
            setResumeName(resumeData.resume.originalName);
          }
        }

        if (pictureResponse.ok) {
          const pictureData =
            (await pictureResponse.json()) as ProfilePictureResponse;

          if (active && pictureData.success && pictureData.profilePictureUrl) {
            setProfilePictureUrl(pictureData.profilePictureUrl);
          }
        }
      } catch (err) {
        console.error("Candidate profile loading failed:", err);

        if (active) {
          setError("We couldn't load your profile. Please try again");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
    // Runs once on mount; consumeUpdatedFlag only touches setters and a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function uploadProfilePicture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("profilePicture");
    const file = fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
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
      const payload = (await response.json().catch(() => null)) as ProfilePictureResponse | null;
      if (!response.ok || !payload?.success) {
        const message = payload?.error ?? "Profile picture upload failed.";
        throw new Error(payload?.detail ? `${message} (${payload.detail})` : message);
      }
      setProfilePictureUrl(payload.profilePictureUrl ?? null);
      form.reset();
      showPictureSuccess("Picture uploaded successfully.");
    } catch (cause) {
      setPictureSuccess("");
      setPictureError(cause instanceof Error ? cause.message : "Profile picture upload failed.");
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
      if (!response.ok || !payload?.success) throw new Error(payload?.error ?? "Failed to remove profile picture.");
      setProfilePictureUrl(null);
      showPictureSuccess("Picture removed.");
    } catch (cause) {
      setPictureError(cause instanceof Error ? cause.message : "Failed to remove profile picture.");
    } finally {
      setUploadingPicture(false);
    }
  }

  async function uploadResume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("resume");
    const file = fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
    if (!file) return;
    setUploadingResume(true);
    setResumeError("");
    setResumeSuccess("");
    try {
      const body = new FormData();
      body.append("resume", file);
      const response = await fetch("/api/v1/candidate/resume", {
        method: "POST",
        credentials: "same-origin",
        body,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error ?? "Resume upload failed.");
      const latest = await fetch("/api/v1/candidate/resume", { credentials: "same-origin", cache: "no-store" });
      const latestPayload = await latest.json().catch(() => null) as ResumeResponse;
      if (latest.ok && latestPayload.resume) {
        setResumeUrl(latestPayload.resume.url);
        setResumeName(latestPayload.resume.originalName);
      }
      form.reset();
      setResumeSuccess("CV uploaded successfully.");
    } catch (cause) {
      setResumeError(cause instanceof Error ? cause.message : "Resume upload failed.");
    } finally {
      setUploadingResume(false);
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

  const details = [
    {
      icon: CircleUserRound,
      title: "Personal details",
      rows: [
        ["Full name", fullName],
        ["Email address", email],
        ["Phone number", candidate?.phone],
      ],
    },
    {
      icon: MapPin,
      title: "Location and preferences",
      rows: [
        ["Location", location],
        [
          "Preferred work arrangement",
          candidate?.workplacePreference
            ? (workPreferenceLabels[candidate.workplacePreference] ??
              candidate.workplacePreference)
            : "",
        ],
        [
          "Job search timing",
          candidate?.searchTiming
            ? (searchTimingLabels[candidate.searchTiming] ??
              candidate.searchTiming)
            : "",
        ],
      ],
    },
    {
      icon: BriefcaseBusiness,
      title: "Experience",
      rows: [
        [
          "Years of experience",
          candidate?.yearsExperience == null
            ? ""
            : `${candidate.yearsExperience} years`,
        ],
      ],
    },
  ];

  return (
    <div className={`space-y-7 ${justUpdated ? "animate-fade-rise" : ""}`}>
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">
            YOUR PROFESSIONAL DETAILS
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">My profile</h1>
          <p className="mt-1.5 text-sm leading-6 text-[#64748B]">
            Your candidate information from onboarding
          </p>
        </div>
        <Link
          href="/applicant?next=%2Fcandidate%2Fprofile"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
        >
          Update profile <ArrowRight size={15} />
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
          <h2 className="font-bold text-[#0B1B3D]">Complete your candidate profile</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Fill in your onboarding information to see it here
          </p>
          <Link
            href="/applicant"
            className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#1746D1] hover:underline"
          >
            Continue onboarding
            <ArrowRight size={15} />
          </Link>
        </section>
      ) : null}

      {!loading && !error && candidate?.onboardingCompleted ? (
        <>
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
            <div className="flex items-center gap-4">
              <Avatar src={profilePictureUrl} name={fullName} size="2xl" />
              <div className="min-w-0 flex-1">
                <h2 className="font-bold text-[#0B1B3D]">Profile picture</h2>
                <p className="mt-1 text-sm text-[#64748B]">Upload a professional photo to personalize your profile</p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <form onSubmit={uploadProfilePicture} className="flex items-center gap-3">
                <label className="cursor-pointer rounded-xl bg-[#1746D1] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] flex items-center gap-2">
                  <Camera size={16} />
                  {uploadingPicture ? "Uploading…" : profilePictureUrl ? "Change picture" : "Upload picture"}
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
                    <Trash2 size={16} />
                    Remove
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
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {pictureSuccess}
                  </p>
                ) : null}
              </div>
            </div>

            {profilePictureUrl && (
              <div className="mt-4">
                <img
                  src={profilePictureUrl}
                  alt={fullName || "Profile picture"}
                  className="rounded-xl max-w-xs h-auto border border-[#E2E8F0]"
                />
              </div>
            )}
          </section>

          {details.map(({ icon: Icon, title, rows }) => (
            <section
              key={title}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                  <Icon size={18} />
                </span>
                <h2 className="font-bold text-[#0B1B3D]">{title}</h2>
              </div>

              <dl className="mt-5 grid gap-4 border-t border-[#E2E8F0] pt-5 sm:grid-cols-2">
                {rows.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-[#0B1B3D]">
                      {value || "Not provided"}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}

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
                <p role="alert" className="animate-fade-rise text-sm text-red-700">{resumeError}</p>
              ) : resumeSuccess ? (
                <p
                  role="status"
                  className="animate-fade-rise inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700"
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  {resumeSuccess}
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

            {resumeUrl ? (
              <p className="mt-4 rounded-xl border border-amber-100 bg-amber-50/70 p-3 text-xs leading-5 text-amber-800">
                A verified match percentage will appear on jobs once CV text
                analysis is available. Until then, no estimated score is shown.
              </p>
            ) : null}
          </section>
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
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
        >
          Hire Talent: Get Started <ArrowRight size={16} />
        </Link>
      </section>
    </div>
  );
}
