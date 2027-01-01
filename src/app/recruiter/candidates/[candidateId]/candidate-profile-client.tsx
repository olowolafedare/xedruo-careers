"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Phone,
  Mail,
  Briefcase,
  GraduationCap,
  Award,
  FileText,
  Globe,
  MessageSquare,
  Star,
  XCircle,
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle,
  Clock,
  Eye,
  Download,
  ExternalLink,
  Trash2,
  Edit,
} from "lucide-react";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { Avatar } from "@/src/components/shared/avatar";

interface CandidateProfile {
  id: string;
  accountId: string;
  fullName: string | null;
  verified?: boolean;
  phone: string | null;
  country: string | null;
  state: string | null;
  yearsExperience: number | null;
  workplacePreference: string | null;
  searchTiming: string | null;
  discoverable: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

interface Document {
  label?: string;
  id: string;
  accountId: string;
  documentType: string;
  originalName: string;
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

interface Application {
  id: string;
  jobId: string;
  status: string;
  appliedAt: string;
  coverLetter: string | null;
  withdrawnAt: string | null;
  jobTitle: string;
  jobSlug: string;
  jobLocation: string | null;
  jobEmploymentType: string | null;
  jobWorkplaceType: string | null;
  companyId: string;
}

interface ApplicationAnswer {
  id: string;
  questionId: string;
  answer: string;
  question: string;
  questionType: string;
  options: { id: string; label: string }[] | null;
  isRequired: boolean;
}

interface StatusHistory {
  id: string;
  oldStatus: string | null;
  newStatus: string;
  changedBy: string;
  note: string | null;
  createdAt: string;
  changedByName: string | null;
}

interface CandidateProfileData {
  profile: CandidateProfile;
  profilePictureUrl: string | null;
  documents: Document[];
  applications: Application[];
  applicationSpecificData: {
    answers: ApplicationAnswer[];
    contact?: { reference: string; fullName: string; email: string; phone: string | null; location: string | null; linkedinUrl: string | null; portfolioUrl: string | null } | null;
    delivery?: { channel: string; status: string } | null;
    statusHistory: StatusHistory[];
    applicationDocuments: Document[];
  } | null;
  isPrivate?: boolean;
  accountEmail: string | null;
  accountEmailVerified: boolean;
}

const statusLabels: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  submitted: { label: "Applied", color: "bg-blue-100 text-blue-800", icon: <Clock size={12} className="text-blue-600" /> },
  under_review: { label: "Under Review", color: "bg-yellow-100 text-yellow-800", icon: <Eye size={12} className="text-yellow-600" /> },
  shortlisted: { label: "Shortlisted", color: "bg-emerald-100 text-emerald-800", icon: <Star size={12} className="text-emerald-600" /> },
  assessment: { label: "Assessment", color: "bg-purple-100 text-purple-800", icon: <FileText size={12} className="text-purple-600" /> },
  interview: { label: "Interview", color: "bg-orange-100 text-orange-800", icon: <MessageSquare size={12} className="text-orange-600" /> },
  offered: { label: "Offered", color: "bg-teal-100 text-teal-800", icon: <CheckCircle size={12} className="text-teal-600" /> },
  hired: { label: "Hired", color: "bg-green-100 text-green-800", icon: <CheckCircle size={12} className="text-green-600" /> },
  rejected: { label: "Rejected", color: "bg-red-100 text-red-800", icon: <XCircle size={12} className="text-red-600" /> },
  withdrawn: { label: "Withdrawn", color: "bg-gray-100 text-gray-800", icon: <XCircle size={12} className="text-gray-600" /> },
};

const statusOrder = [
  "submitted",
  "under_review",
  "shortlisted",
  "assessment",
  "interview",
  "offered",
  "hired",
  "rejected",
  "withdrawn",
];

function formatDate(dateString: string | null | undefined) {
  if (!dateString) return "Not available";
  return new Date(dateString).toLocaleString("en", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatDateOnly(dateString: string | null | undefined) {
  if (!dateString) return "Not available";
  return new Date(dateString).toLocaleDateString("en", { dateStyle: "medium" });
}

function getInitials(name: string | null) {
  if (!name) return "C";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function getStatusColor(status: string) {
  return statusLabels[status]?.color || "bg-gray-100 text-gray-800";
}

function getStatusIcon(status: string) {
  return statusLabels[status]?.icon || null;
}

function getStatusLabel(status: string) {
  return statusLabels[status]?.label || status;
}

function getNextStatuses(currentStatus: string) {
  const currentIndex = statusOrder.indexOf(currentStatus);
  if (currentIndex === -1) return [];
  return statusOrder.slice(currentIndex + 1, currentIndex + 4); // Show next 3 stages
}

export default function CandidateProfileClient({
  candidateId,
  applicationId,
  backUrl,
  companyId,
  userRole,
}: {
  candidateId: string;
  applicationId?: string;
  backUrl: string;
  companyId: string;
  userRole: string;
}) {
  const router = useRouter();
  const [data, setData] = useState<CandidateProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [messageText, setMessageText] = useState("");

  useEffect(() => {
    async function fetchProfile() {
      try {
        const params = new URLSearchParams();
        if (applicationId) params.set("applicationId", applicationId);

        const response = await fetch(`/api/v1/recruiter/candidates/${candidateId}?${params.toString()}`);
        const result = await response.json();

        if (!response.ok) {
          if (response.status === 403) {
            setError("You are not authorized to view this candidate.");
          } else if (response.status === 404) {
            setError("Candidate not found.");
          } else {
            setError(result.error || "Failed to load candidate profile.");
          }
          return;
        }

        setData(result);
      } catch (err) {
        setError("Failed to load candidate profile.");
      } finally {
        setLoading(false);
      }
    }

    fetchProfile();
  }, [candidateId, applicationId]);

  async function updateApplicationStatus(newStatus: string) {
    if (!applicationId) return;

    setActionLoading(`status-${newStatus}`);
    try {
      const response = await fetch(`/api/v1/applications/${applicationId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to update status");

      // Refresh data
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setActionLoading(null);
    }
  }

  async function sendMessage() {
    if (!applicationId || !messageText.trim()) return;

    setActionLoading("message");
    try {
      const response = await fetch("/api/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId,
          body: messageText.trim(),
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to send message");

      setMessageText("");
      setShowMessageModal(false);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setActionLoading(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 size={24} className="animate-spin text-[#1746D1]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
        <Link href={backUrl} className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] hover:text-[#1746D1] mb-6">
          <ArrowLeft size={16} /> Back to applicants
        </Link>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle size={48} className="mx-auto text-red-500" />
          <h2 className="mt-4 text-lg font-bold text-red-800">Unable to load profile</h2>
          <p className="mt-2 text-sm text-red-700">{error}</p>
          <Link href={backUrl} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]">
            <ArrowLeft size={16} /> Back to applicants
          </Link>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { profile, profilePictureUrl, documents, applications: candidateApplications, applicationSpecificData, accountEmail, accountEmailVerified } = data;
  const isPrivate = data.isPrivate ?? !profile.discoverable;
  const currentApplication = applicationId
    ? candidateApplications.find((a) => a.id === applicationId)
    : null;

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
      <Link href={backUrl} className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] hover:text-[#1746D1] mb-6">
        <ArrowLeft size={16} /> Back to applicants
      </Link>

      {currentApplication && (
        <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-blue-100 text-blue-600">
              <Briefcase size={20} />
            </div>
            <div>
              <p className="text-sm font-medium text-blue-900">Viewing application for:</p>
              <p className="font-bold text-blue-900">{currentApplication.jobTitle}</p>
              <p className="text-sm text-blue-700">Applied {formatDate(currentApplication.appliedAt)} • Status: {getStatusLabel(currentApplication.status)}</p>
            </div>
          </div>
        </div>
      )}

      {isPrivate && (
        <section className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-amber-600">
              <Eye size={18} />
            </div>
            <div>
              <p className="font-bold text-amber-900">
                This candidate keeps their profile private
              </p>
              <p className="mt-1 text-sm leading-6 text-amber-800">
                They have switched off employer discovery, so their profile details and
                contact information are hidden. You can still review the application they
                submitted to your role below.
              </p>
            </div>
          </div>
        </section>
      )}

      <div className="space-y-6">
        {/* Profile Header */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-4">
              <Avatar src={profilePictureUrl} name={profile.fullName || undefined} size="xl" />
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-[#0B1B3D] truncate">{profile.fullName || "Candidate"}{profile.verified && <VerifiedBadge size="md" className="ml-1.5" />}</h1>
                {isPrivate && (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700">
                    <Eye size={12} /> Private profile
                  </span>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-[#64748B]">
                  {!isPrivate && profile.country && (
                    <span className="flex items-center gap-1">
                      <MapPin size={14} />
                      {profile.state ? `${profile.state}, ${profile.country}` : profile.country}
                    </span>
                  )}
                  {!isPrivate && profile.yearsExperience !== null && (
                    <span className="flex items-center gap-1">
                      <Briefcase size={14} />
                      {profile.yearsExperience} year{profile.yearsExperience !== 1 ? "s" : ""} experience
                    </span>
                  )}
                  {!isPrivate && accountEmail && accountEmailVerified && (
                    <span className="flex items-center gap-1">
                      <Mail size={14} />
                      {accountEmail}
                    </span>
                  )}
                  {!isPrivate && profile.phone && (
                    <span className="flex items-center gap-1">
                      <Phone size={14} />
                      {profile.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              {currentApplication && currentApplication.status !== "withdrawn" && currentApplication.status !== "hired" && currentApplication.status !== "rejected" && (
                <div className="flex gap-2">
                  {getNextStatuses(currentApplication.status).map((status) => (
                    <button
                      key={status}
                      onClick={() => updateApplicationStatus(status)}
                      disabled={actionLoading === `status-${status}`}
                      className="rounded-xl bg-white border border-[#E2E8F0] px-3 py-2 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF] disabled:opacity-60"
                    >
                      {actionLoading === `status-${status}` ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        getStatusLabel(status)
                      )}
                    </button>
                  ))}
                </div>
              )}
              {currentApplication && (
                <button
                  onClick={() => setShowMessageModal(true)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF] flex items-center gap-2"
                >
                  <MessageSquare size={16} /> Message
                </button>
              )}
            </div>
          </div>

          {!isPrivate && profile.workplacePreference && (
            <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex flex-wrap gap-2 text-sm">
              <span className="text-[#64748B]">Preferences:</span>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[#1746D1] font-medium">
                {profile.workplacePreference.replace("_", " ")}
              </span>
              {profile.searchTiming && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 font-medium">
                  {profile.searchTiming.replace("_", " ")}
                </span>
              )}
            </div>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Main Content */}
          <div className="space-y-6">
            {/* Application Context */}
            {currentApplication && (
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                  <FileText size={20} className="text-[#1746D1]" />
                  Application Details
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Job Title</p>
                    <p className="mt-1 font-medium text-[#0B1B3D]">{currentApplication.jobTitle}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Applied</p>
                    <p className="mt-1 font-medium text-[#0B1B3D]">{formatDate(currentApplication.appliedAt)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Status</p>
                    <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(currentApplication.status)}`}>
                      {getStatusIcon(currentApplication.status)}
                      {getStatusLabel(currentApplication.status)}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Work Type</p>
                    <p className="mt-1 font-medium text-[#0B1B3D] capitalize">
                      {currentApplication.jobWorkplaceType} · {currentApplication.jobEmploymentType?.replace("_", " ")}
                    </p>
                  </div>
                  {currentApplication.jobLocation && (
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Location</p>
                      <p className="mt-1 font-medium text-[#0B1B3D] flex items-center gap-1">
                        <MapPin size={14} /> {currentApplication.jobLocation}
                      </p>
                    </div>
                  )}
                  {currentApplication.coverLetter && (
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Cover Letter</p>
                      <div className="mt-2 prose prose-sm max-w-none text-[#0B1B3D] whitespace-pre-wrap bg-[#F8FAFF] rounded-xl p-4">
                        {currentApplication.coverLetter}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Application-Specific Data */}
            {applicationSpecificData && (
              <>
                {applicationSpecificData.contact && (
                  <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                    <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                      <Mail size={20} className="text-[#1746D1]" />
                      Sent with this application
                    </h2>
                    <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                      {([
                        ["Name", applicationSpecificData.contact.fullName],
                        ["Email", applicationSpecificData.contact.email, `mailto:${applicationSpecificData.contact.email}`],
                        ["Phone", applicationSpecificData.contact.phone, `tel:${applicationSpecificData.contact.phone?.replace(/[^+\d]/g, "")}`],
                        ["Location", applicationSpecificData.contact.location],
                        ["LinkedIn", applicationSpecificData.contact.linkedinUrl, applicationSpecificData.contact.linkedinUrl],
                        ["Portfolio", applicationSpecificData.contact.portfolioUrl, applicationSpecificData.contact.portfolioUrl],
                        ["Reference", applicationSpecificData.contact.reference],
                        ["Your recruitment system", applicationSpecificData.delivery && ({ delivered: "Sent", failed: "Could not be sent. Check Settings" }[applicationSpecificData.delivery.status] ?? "Sending")],
                      ] as [string, string | null | undefined, (string | null)?][]).filter(([, value]) => value).map(([label, value, href]) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-[#64748B]">{label}</dt>
                          <dd className="mt-0.5 break-words font-semibold text-[#0B1B3D]">{href ? <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer nofollow" className="text-[#1746D1] hover:underline">{value}</a> : value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
                {applicationSpecificData.answers.length > 0 && (
                  <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                    <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                      <FileText size={20} className="text-[#1746D1]" />
                      Application Answers
                    </h2>
                    <div className="mt-4 space-y-4">
                      {applicationSpecificData.answers.map((answer) => (
                        <div key={answer.id} className="rounded-xl bg-[#F8FAFF] p-4">
                          <p className="text-sm font-semibold text-[#0B1B3D]">{answer.question}</p>
                          <p className="mt-2 text-sm text-[#475569] whitespace-pre-wrap">{answer.answer}</p>
                          {answer.options?.length ? (
                            <div className="mt-2 text-xs text-[#94A3B8]">
                              Options: {answer.options?.map((o) => o.label).join(", ")}
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {applicationSpecificData.applicationDocuments.length > 0 && (
                  <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                    <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                      <FileText size={20} className="text-[#1746D1]" />
                      Application Documents
                    </h2>
                    <div className="mt-4 space-y-3">
                      {applicationSpecificData.applicationDocuments.map((doc) => (
                        <div key={`${doc.id}-${doc.label ?? ""}`} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-3">
                          <div className="flex items-center gap-3">
                            <div className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                              <FileText size={20} />
                            </div>
                            <div>
                              <p className="break-words font-medium text-[#0B1B3D]">{doc.label ? `${doc.label}: ` : ""}{doc.originalName}</p>
                              <p className="text-xs text-[#94A3B8]">
                                {doc.mimeType} · {(doc.sizeBytes / 1024).toFixed(1)} KB · {formatDateOnly(doc.createdAt)}
                              </p>
                            </div>
                          </div>
                          <a
                            href={`/api/v1/candidate/documents/${doc.id}/download`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF] flex items-center gap-1.5"
                          >
                            <Download size={14} /> View
                          </a>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {applicationSpecificData.statusHistory.length > 0 && (
                  <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                    <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                      <Clock size={20} className="text-[#1746D1]" />
                      Status History
                    </h2>
                    <div className="mt-4 space-y-3">
                      {applicationSpecificData.statusHistory.map((history) => (
                        <div key={history.id} className="flex items-start gap-3">
                          <div className="flex flex-col items-center">
                            <div className={`grid size-8 place-items-center rounded-full ${getStatusColor(history.newStatus)}`}>
                              {getStatusIcon(history.newStatus)}
                            </div>
                            <div className="mt-1 w-0.5 h-8 bg-[#E2E8F0]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${getStatusColor(history.newStatus)}`}>
                                {getStatusLabel(history.newStatus)}
                              </span>
                              <span className="text-xs text-[#94A3B8]">{formatDate(history.createdAt)}</span>
                            </div>
                            {history.changedByName && (
                              <p className="mt-1 text-xs text-[#64748B]">Changed by {history.changedByName}</p>
                            )}
                            {history.note && (
                              <p className="mt-1 text-sm text-[#475569]">{history.note}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Candidate Profile Sections */}
            {!isPrivate && (
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
              <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                <FileText size={20} className="text-[#1746D1]" />
                Candidate Profile
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Full Name</p>
                  <p className="mt-1 font-medium text-[#0B1B3D]">{profile.fullName || "Not provided"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Email</p>
                  <p className="mt-1 font-medium text-[#0B1B3D]">{accountEmail || "Not provided"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Phone</p>
                  <p className="mt-1 font-medium text-[#0B1B3D]">{profile.phone || "Not provided"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Location</p>
                  <p className="mt-1 font-medium text-[#0B1B3D]">
                    {profile.state && profile.country ? `${profile.state}, ${profile.country}` : profile.country || "Not provided"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Years of Experience</p>
                  <p className="mt-1 font-medium text-[#0B1B3D]">
                    {profile.yearsExperience !== null ? `${profile.yearsExperience} year${profile.yearsExperience !== 1 ? "s" : ""}` : "Not provided"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Workplace Preference</p>
                  <p className="mt-1 font-medium text-[#0B1B3D] capitalize">{profile.workplacePreference?.replace("_", " ") || "Not provided"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Job Search Timing</p>
                  <p className="mt-1 font-medium text-[#0B1B3D] capitalize">{profile.searchTiming?.replace("_", " ") || "Not provided"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Profile Completed</p>
                  <p className="mt-1 font-medium text-[#0B1B3D]">{profile.onboardingCompleted ? "Yes" : "No"}</p>
                </div>
              </div>
            </section>
            )}

            {/* Documents */}
            {!isPrivate && documents.length > 0 && (
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                  <FileText size={20} className="text-[#1746D1]" />
                  Documents
                </h2>
                <div className="mt-4 space-y-3">
                  {documents.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-3">
                      <div className="flex items-center gap-3">
                        <div className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                          <FileText size={20} />
                        </div>
                        <div>
                          <p className="font-medium text-[#0B1B3D]">{doc.originalName}</p>
                          <p className="text-xs text-[#94A3B8]">
                            {doc.documentType} · {doc.mimeType} · {(doc.sizeBytes / 1024).toFixed(1)} KB · {formatDateOnly(doc.createdAt)}
                          </p>
                        </div>
                      </div>
                      <a
                        href={`/api/v1/candidate/documents/${doc.id}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF] flex items-center gap-1.5"
                      >
                        <Download size={14} /> View
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Other Applications */}
            {candidateApplications.length > 1 && (
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                <h2 className="text-lg font-bold text-[#0B1B3D] flex items-center gap-2">
                  <Briefcase size={20} className="text-[#1746D1]" />
                  Other Applications to This Company
                </h2>
                <div className="mt-4 space-y-3">
                  {candidateApplications
                    .filter((a) => a.id !== applicationId)
                    .map((app) => (
                      <Link
                        key={app.id}
                        href={`/recruiter/candidates/${candidateId}?applicationId=${app.id}&returnTo=${encodeURIComponent(backUrl)}`}
                        className="block rounded-xl border border-[#E2E8F0] bg-white p-4 transition hover:border-blue-200 hover:shadow-md"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-bold text-[#0B1B3D]">{app.jobTitle}</p>
                            <p className="mt-0.5 text-sm text-[#64748B]">Applied {formatDate(app.appliedAt)}</p>
                          </div>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(app.status)}`}>
                            {getStatusLabel(app.status)}
                          </span>
                        </div>
                      </Link>
                    ))}
                </div>
              </section>
            )}
          </div>

          {/* Sidebar Actions */}
          <aside className="space-y-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sticky top-24">
              <h3 className="font-bold text-[#0B1B3D]">Quick Actions</h3>
              {currentApplication && currentApplication.status !== "withdrawn" && currentApplication.status !== "hired" && currentApplication.status !== "rejected" && (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Move to Stage</p>
                  {getNextStatuses(currentApplication.status).map((status) => (
                    <button
                      key={status}
                      onClick={() => updateApplicationStatus(status)}
                      disabled={actionLoading === `status-${status}`}
                      className="w-full rounded-xl bg-white border border-[#E2E8F0] px-4 py-2.5 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF] disabled:opacity-60 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2">
                        {getStatusIcon(status)}
                        {getStatusLabel(status)}
                      </span>
                      {actionLoading === `status-${status}` && <Loader2 size={14} className="animate-spin" />}
                    </button>
                  ))}
                </div>
              )}
              {currentApplication && (
                <button
                  onClick={() => setShowMessageModal(true)}
                  className="mt-4 w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF] flex items-center justify-center gap-2"
                >
                  <MessageSquare size={16} /> Send Message
                </button>
              )}
              <Link
                href={`/recruiter/applicants?jobId=${currentApplication?.jobId}`}
                className="mt-4 block rounded-xl bg-[#1746D1] px-4 py-2.5 text-center text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
              >
                <ChevronRight size={14} /> View All Applicants for This Role
              </Link>
            </div>
          </aside>
        </div>
      </div>

      {/* Message Modal */}
      {showMessageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setShowMessageModal(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-[#0B1B3D]">Send Message to Candidate</h3>
            <p className="mt-1 text-sm text-[#64748B]">This message will be sent to the candidate regarding their application.</p>
            <textarea
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              rows={6}
              placeholder="Type your message here..."
              className="mt-4 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100 resize-y"
            />
            <div className="mt-4 flex gap-3 justify-end">
              <button
                onClick={() => setShowMessageModal(false)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF]"
              >
                Cancel
              </button>
              <button
                onClick={sendMessage}
                disabled={actionLoading === "message" || !messageText.trim()}
                className="rounded-xl bg-[#1746D1] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] disabled:opacity-60 flex items-center gap-2"
              >
                {actionLoading === "message" ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}