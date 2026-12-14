"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  RotateCcw,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Stage = "idle" | "uploading" | "processing" | "saving" | "done";
type BuildCounts = Record<string, { inserted: number; updated: number; total: number }>;

const SECTION_LABELS: Record<string, string> = {
  workExperience: "work experience entries",
  education: "education entries",
  skills: "skills",
  certifications: "certifications",
  projects: "projects",
  languages: "languages",
  awards: "awards",
  activities: "publications & activities",
};

function uploadResumeWithProgress(
  file: File,
  onProgress: (percent: number) => void,
): Promise<{ documentId?: string; error?: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/v1/candidate/resume");
    xhr.withCredentials = true;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as {
          success?: boolean;
          document?: { id?: string };
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.success) {
          resolve({ documentId: payload.document?.id });
        } else {
          resolve({
            error: payload.error ?? "Your CV upload failed. Please try again.",
          });
        }
      } catch {
        resolve({ error: "Your CV upload failed. Please try again." });
      }
    };
    xhr.onerror = () =>
      resolve({ error: "Network error while uploading your CV. Please try again." });
    const body = new FormData();
    body.append("resume", file);
    xhr.send(body);
  });
}

export default function ApplicantOnboardingPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [continueTo, setContinueTo] = useState<string | null>(null);
  const [existingResumeName, setExistingResumeName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [uploadedDocumentId, setUploadedDocumentId] = useState<string | null>(null);
  const [counts, setCounts] = useState<BuildCounts | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    async function loadExisting() {
      try {
        const [profileResponse, resumeResponse] = await Promise.all([
          fetch("/api/v1/candidate/profile", {
            credentials: "same-origin",
            cache: "no-store",
          }),
          fetch("/api/v1/candidate/resume", {
            credentials: "same-origin",
            cache: "no-store",
          }),
        ]);
        if (!active) return;
        if (profileResponse.status === 401) {
          setSignedIn(false);
          return;
        }
        setSignedIn(profileResponse.ok);
        const profileData = await profileResponse.json().catch(() => null);
        if (active && profileData?.profile?.onboardingCompleted) {
          setOnboardingCompleted(true);
        }
        if (active) {
          const nested = new URLSearchParams(window.location.search).get("next");
          if (
            nested &&
            nested.startsWith("/") &&
            !nested.startsWith("//") &&
            !nested.includes("\\")
          ) {
            setContinueTo(nested);
          }
        }
        if (resumeResponse.ok) {
          const resumeData = await resumeResponse.json().catch(() => null);
          if (resumeData?.success && resumeData.resume?.originalName) {
            setExistingResumeName(resumeData.resume.originalName);
          }
        }
      } catch {
        if (active) setSignedIn(false);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadExisting();
    return () => {
      active = false;
    };
  }, []);

  const busy = stage === "uploading" || stage === "processing" || stage === "saving";

  function selectFile(next: File | null) {
    setError("");
    setUploadedDocumentId(null);
    setCounts(null);
    if (stage === "done") setStage("idle");
    if (!next) {
      setFile(null);
      return;
    }
    if (next.size === 0 || next.size > MAX_FILE_SIZE) {
      setError("Please choose a CV between 1 byte and 5 MB.");
      setFile(null);
      return;
    }
    const ext = next.name.split(".").pop()?.toLowerCase();
    if (!ext || !["pdf", "doc", "docx"].includes(ext)) {
      setError("Please upload a PDF, DOC, or DOCX CV.");
      setFile(null);
      return;
    }
    setFile(next);
  }

  async function buildProfile(documentId?: string | null) {
    const response = await fetch("/api/v1/candidate/cv/build-profile", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: documentId ?? undefined }),
    });
    const payload = await response.json().catch(() => null);
    return { response, payload };
  }

  async function handleSubmit() {
    setError("");
    setCounts(null);

    if (!file && !uploadedDocumentId && !existingResumeName) {
      setError("Upload your CV to build your profile.");
      return;
    }

    try {
      let documentId = uploadedDocumentId;

      if (file && !documentId) {
        setStage("uploading");
        setProgress(0);
        const uploaded = await uploadResumeWithProgress(file, setProgress);
        if (uploaded.error || !uploaded.documentId) {
          throw new Error(uploaded.error ?? "Your CV upload failed. Please try again.");
        }
        documentId = uploaded.documentId;
        setUploadedDocumentId(documentId);
      }

      setStage("processing");
      const { response, payload } = await buildProfile(documentId);
      if (!response.ok || !payload?.success) {
        const reference = typeof payload?.requestId === "string"
          ? ` Reference: ${payload.requestId}.`
          : "";
        throw new Error(
          `${payload?.error ?? "We saved your CV, but building your profile failed. Please retry."}${reference}`,
        );
      }

      setStage("saving");
      setCounts(payload.counts ?? null);
      setStage("done");
    } catch (cause) {
      setStage("idle");
      setError(
        cause instanceof Error
          ? cause.message
          : "Something went wrong while building your profile. Your CV is saved — please retry.",
      );
    }
  }

  async function handleRetry() {
    setError("");
    try {
      setStage("processing");
      const { response, payload } = await buildProfile(uploadedDocumentId);
      if (!response.ok || !payload?.success) {
        const reference = typeof payload?.requestId === "string"
          ? ` Reference: ${payload.requestId}.`
          : "";
        throw new Error(
          `${payload?.error ?? "Building your profile failed again. Your CV is saved — please retry shortly."}${reference}`,
        );
      }
      setStage("saving");
      setCounts(payload.counts ?? null);
      setStage("done");
    } catch (cause) {
      setStage("idle");
      setError(
        cause instanceof Error
          ? cause.message
          : "Something went wrong while building your profile. Please retry.",
      );
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F8FAFF] px-6">
        <p className="text-sm font-semibold text-[#64748B]">Loading…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="grid min-h-screen place-items-center bg-gradient-to-b from-[#F2F6FE] via-[#F8FAFF] to-[#EDF3FC] px-6 py-12">
        <section className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-8 shadow-sm text-center">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-[#1746D1] text-base font-black text-white">x</span>
            <span className="text-lg font-black tracking-tight text-[#0B1B3D]">
              xedruo <span className="font-semibold text-[#1746D1]">career</span>
            </span>
          </Link>
          <h1 className="mt-5 text-2xl font-bold text-[#0B1B3D]">Sign in to continue</h1>
          <p className="mt-2 text-sm leading-6 text-[#64748B]">
            Sign in using your existing Xedruo account, then upload your CV to
            build your professional profile automatically.
          </p>
          <Link
            href="/account?next=%2Fapplicant"
            className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
          >
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  const stageIndex =
    stage === "uploading" ? 0 : stage === "processing" ? 1 : stage === "saving" || stage === "done" ? 2 : -1;
  const stageLabels = [
    "Uploading your CV",
    "Reading your document and extracting information with Xedrion AI",
    "Building and saving your profile",
  ];

  const countSummary = counts
    ? Object.entries(counts)
        .filter(([, value]) => value && value.total > 0)
        .map(([key, value]) => `${value.total} ${SECTION_LABELS[key] ?? key}`)
    : [];

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F2F6FE] via-[#F8FAFF] to-[#EDF3FC] px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="inline-flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl bg-[#1746D1] text-base font-black text-white">x</span>
          <span className="text-lg font-black tracking-tight text-[#0B1B3D]">
            xedruo <span className="font-semibold text-[#1746D1]">career</span>
          </span>
        </Link>

        {stage === "done" ? (
          <section className="mt-10 rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-10">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={30} />
            </span>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
              Your professional profile is ready!
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#64748B]">
              HIREUO extracted the information from your CV and created your
              candidate profile
              {countSummary.length
                ? `, including ${countSummary.join(", ")}.`
                : "."}
              {" "}You can review and edit every section at any time.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {continueTo && continueTo !== "/candidate/profile" ? (
                <Link
                  href={continueTo}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#1746D1] px-8 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#1237a8]"
                >
                  Continue <ArrowRight size={16} />
                </Link>
              ) : null}
              <Link
                href="/candidate/profile"
                className={`inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-8 text-sm font-bold transition ${
                  continueTo && continueTo !== "/candidate/profile"
                    ? "border border-[#1746D1] bg-white text-[#1746D1] hover:bg-blue-50"
                    : "bg-[#1746D1] text-white shadow-lg shadow-blue-600/25 hover:bg-[#1237a8]"
                }`}
              >
                View My Profile <ArrowRight size={16} />
              </Link>
            </div>
          </section>
        ) : (
          <>
            <div className="mt-8 text-center sm:text-left">
              <div className="mx-auto sm:mx-0 grid size-12 place-items-center rounded-2xl bg-blue-50 text-[#1746D1]">
                <Sparkles size={24} />
              </div>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0B1B3D] sm:text-4xl">
                Let&apos;s build your professional profile
              </h1>
              <p className="mt-1.5 text-sm leading-6 text-[#64748B]">
                Upload your CV and let Xedrion AI build your HIREUO
                professional profile automatically.
              </p>
            </div>

            {onboardingCompleted ? (
              <section className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 sm:flex-row sm:items-center">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 size={18} className="shrink-0" />
                  Your candidate profile is already complete. Upload a new CV
                  below only if you want to update it.
                </p>
                <Link
                  href="/candidate/profile"
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#1746D1] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1237a8]"
                >
                  View My Profile <ArrowRight size={15} />
                </Link>
              </section>
            ) : null}

            <section className="mt-8 rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
              <div
                role="button"
                tabIndex={0}
                aria-label="Upload CV"
                onClick={() => !busy && fileInputRef.current?.click()}
                onKeyDown={(event) => {
                  if ((event.key === "Enter" || event.key === " ") && !busy) {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!busy) setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(false);
                  if (!busy) selectFile(event.dataTransfer.files?.[0] ?? null);
                }}
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
                  dragOver
                    ? "border-[#1746D1] bg-blue-50"
                    : "border-[#CBD5E1] bg-[#F8FAFF] hover:border-[#1746D1]"
                }`}
              >
                <UploadCloud size={36} className="mx-auto text-[#1746D1]" />
                <p className="mt-3 text-sm font-bold text-[#0B1B3D]">
                  Drag and drop your CV here
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  or click to browse — PDF, DOC or DOCX, up to 5 MB
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED}
                  className="hidden"
                  disabled={busy}
                  onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
                />
              </div>

              {file ? (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-blue-50 px-4 py-3">
                  <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#0B1B3D]">
                    <FileText size={16} className="shrink-0 text-[#1746D1]" />
                    <span className="truncate">{file.name}</span>
                    <span className="shrink-0 text-xs text-[#64748B]">
                      ({(file.size / 1024 / 1024).toFixed(2)} MB)
                    </span>
                  </span>
                  {!busy && (
                    <button
                      type="button"
                      onClick={() => selectFile(null)}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#1746D1] hover:underline"
                    >
                      <X size={14} /> Replace
                    </button>
                  )}
                </div>
              ) : null}

              {existingResumeName && !file ? (
                <p className="mt-4 text-xs font-medium text-[#475569]">
                  You already have a CV on file:{" "}
                  <span className="font-bold text-[#0B1B3D]">{existingResumeName}</span>.
                  You can build your profile from it, or upload a new one above.
                </p>
              ) : null}

              {busy ? (
                <div className="mt-6 space-y-3" aria-live="polite">
                  {stageLabels.map((label, index) => {
                    const state =
                      index < stageIndex
                        ? "done"
                        : index === stageIndex
                          ? "active"
                          : "pending";
                    return (
                      <p
                        key={label}
                        className={`flex items-center gap-2.5 text-sm ${
                          state === "pending"
                            ? "text-[#94A3B8]"
                            : state === "done"
                              ? "font-semibold text-emerald-700"
                              : "font-bold text-[#0B1B3D]"
                        }`}
                      >
                        {state === "done" ? (
                          <CheckCircle2 size={17} />
                        ) : state === "active" ? (
                          <Loader2 size={17} className="animate-spin text-[#1746D1]" />
                        ) : (
                          <span className="grid size-[17px] place-items-center">
                            <span className="size-2 rounded-full bg-slate-300" />
                          </span>
                        )}
                        {label}
                        {index === 0 && stage === "uploading" ? ` — ${progress}%` : ""}
                      </p>
                    );
                  })}
                  {stage === "uploading" ? (
                    <div
                      className="h-2 overflow-hidden rounded-full bg-slate-100"
                      role="progressbar"
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full bg-[#1746D1] transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {error ? (
                <div className="mt-5 space-y-3">
                  <p
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
                  >
                    {error}
                    {uploadedDocumentId
                      ? " Your CV was uploaded successfully, so retrying will not upload it again."
                      : ""}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {uploadedDocumentId ? (
                      <button
                        type="button"
                        onClick={() => void handleRetry()}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8]"
                      >
                        <RotateCcw size={15} /> Retry building my profile
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        disabled={!file && !existingResumeName}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-50"
                      >
                        <RotateCcw size={15} /> Retry
                      </button>
                    )}
                  </div>
                </div>
              ) : null}

              {!busy ? (
                <button
                  type="button"
                  onClick={() => void handleSubmit()}
                  disabled={!file && !existingResumeName}
                  className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1746D1] px-8 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#1237a8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Upload CV and Build My Profile <ArrowRight size={16} />
                </button>
              ) : null}

              <p className="mt-4 text-center text-xs leading-5 text-[#94A3B8]">
                Only the text extracted from your CV is sent to Xedrion AI for
                processing. Your original CV stays securely stored in HIREUO,
                and you can edit everything afterwards.
              </p>
            </section>

            <p className="mt-5 text-center text-sm text-[#64748B]">
              Already completed your profile?{" "}
              <Link href="/candidate/profile" className="font-bold text-[#1746D1] hover:underline">
                Go to your profile
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
