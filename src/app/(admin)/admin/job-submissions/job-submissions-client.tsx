"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Search, Filter, ChevronDown, ChevronUp, Loader2, MessageSquare, Link2, CheckCircle, XCircle, Clock, Eye, Edit } from "lucide-react";

interface Submission {
  id: string;
  source: string;
  sourceReference: string | null;
  title: string;
  companyName: string;
  companyWebsite: string | null;
  companyEmail: string | null;
  companyPhone: string | null;
  description: string;
  requirements: string | null;
  responsibilities: string | null;
  location: string | null;
  countryId: string | null;
  stateId: string | null;
  cityId: string | null;
  employmentType: string | null;
  workplaceType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  experienceLevel: string | null;
  applicationUrl: string | null;
  applicationEmail: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  submittedByAccountId: string | null;
  rawMessage: string | null;
  status: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  publishedJobId: string | null;
  createdAt: string;
  updatedAt: string;
  country: { id: string; name: string; code: string } | null;
  state: { id: string; name: string } | null;
  city: { id: string; name: string } | null;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const statusLabels: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pending: { label: "Pending", color: "bg-yellow-100 text-yellow-800", icon: <Clock size={14} className="text-yellow-600" /> },
  under_review: { label: "Under Review", color: "bg-blue-100 text-blue-800", icon: <Eye size={14} className="text-blue-600" /> },
  approved: { label: "Approved", color: "bg-green-100 text-green-800", icon: <CheckCircle size={14} className="text-green-600" /> },
  rejected: { label: "Rejected", color: "bg-red-100 text-red-800", icon: <XCircle size={14} className="text-red-600" /> },
  published: { label: "Published", color: "bg-emerald-100 text-emerald-800", icon: <CheckCircle size={14} className="text-emerald-600" /> },
  archived: { label: "Archived", color: "bg-gray-100 text-gray-800", icon: <XCircle size={14} className="text-gray-600" /> },
};

const sourceLabels: Record<string, { label: string; icon: React.ReactNode }> = {
  whatsapp: { label: "WhatsApp", icon: <MessageSquare size={14} className="text-green-600" /> },
  email: { label: "Email", icon: <Mail size={14} className="text-blue-600" /> },
  web_form: { label: "Web Form", icon: <FileText size={14} className="text-[#1746D1]" /> },
  api: { label: "API", icon: <Cpu size={14} className="text-purple-600" /> },
  referral: { label: "Referral", icon: <Users size={14} className="text-orange-600" /> },
};

import { Mail, FileText, Cpu, Users } from "lucide-react";

export default function JobSubmissionsClient() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  async function fetchSubmissions() {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(pagination.page),
        limit: String(pagination.limit),
      });
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      if (sourceFilter) params.set("source", sourceFilter);

      const response = await fetch(`/api/v1/job-submissions?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to fetch");
      setSubmissions(data.submissions);
      setPagination(data.pagination);
    } catch (error) {
      console.error("Error fetching submissions:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSubmissions();
  }, [pagination.page, search, statusFilter, sourceFilter]);

  async function updateStatus(submissionId: string, newStatus: string, reviewNote?: string) {
    setActionLoading(submissionId);
    try {
      const response = await fetch(`/api/v1/job-submissions/${submissionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus, reviewNote }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to update");
      fetchSubmissions();
      if (selectedSubmission?.id === submissionId) {
        setSelectedSubmission(data.submission);
      }
    } catch (error) {
      console.error("Error updating status:", error);
      alert("Failed to update status");
    } finally {
      setActionLoading(null);
    }
  }

  async function publishJob(submissionId: string) {
    if (!confirm("Publish this job submission? This will create a live job posting.")) return;
    setActionLoading(submissionId);
    try {
      const response = await fetch(`/api/v1/job-submissions/${submissionId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to publish");
      fetchSubmissions();
      setSelectedSubmission(null);
      alert("Job published successfully!");
    } catch (error) {
      console.error("Error publishing job:", error);
      alert("Failed to publish job");
    } finally {
      setActionLoading(null);
    }
  }

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleDateString("en", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function truncate(text: string | null, maxLength: number) {
    if (!text) return "-";
    return text.length > maxLength ? text.slice(0, maxLength) + "..." : text;
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">Staff portal</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
          Job Submissions
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#64748B]">
          Review and moderate job submissions from WhatsApp and other sources
        </p>
      </header>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#94A3B8]" />
              <input
                type="search"
                placeholder="Search title, company, location..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchSubmissions()}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] pl-10 pr-3.5 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
              />
            </label>
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
              >
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="under_review">Under Review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
              >
                <option value="">All sources</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="web_form">Web Form</option>
                <option value="api">API</option>
                <option value="referral">Referral</option>
              </select>
            </div>
          </div>
          <p className="text-sm text-[#64748B]">
            {pagination.total} {pagination.total === 1 ? "submission" : "submissions"} found
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 size={24} className="animate-spin text-[#1746D1]" />
        </div>
      ) : submissions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center">
          <h2 className="font-bold text-[#0B1B3D]">No job submissions found</h2>
          <p className="mt-2 text-sm text-[#64748B]">Try adjusting your filters or search query</p>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
            <table className="w-full" role="table">
              <thead className="bg-[#F8FAFF] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-[#64748B]">Submission</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-[#64748B]">Company</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-[#64748B]">Location</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-[#64748B]">Source</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-[#64748B]">Submitted</th>
                  <th className="px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-[#64748B]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {submissions.map((submission) => {
                  const statusInfo = statusLabels[submission.status] || { label: submission.status, color: "bg-gray-100 text-gray-800", icon: null };
                  const sourceInfo = sourceLabels[submission.source] || { label: submission.source, icon: null };

                  return (
                    <tr key={submission.id} className="hover:bg-[#F8FAFF] transition">
                      <td className="px-5 py-4">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0B1B3D] truncate max-w-xs">{submission.title}</p>
                          <p className="mt-0.5 text-sm text-[#64748B] truncate max-w-xs">
                            {sourceInfo.icon && <span className="inline-flex items-center gap-1">{sourceInfo.icon} </span>}
                            {sourceInfo.label}
                          </p>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-[#0B1B3D] truncate max-w-xs">{submission.companyName}</p>
                        {submission.companyEmail && (
                          <p className="mt-0.5 text-sm text-[#64748B] truncate max-w-xs">{submission.companyEmail}</p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm text-[#64748B] truncate max-w-xs">
                          {submission.location || "Not specified"}
                          {submission.country && (
                            <span className="ml-1 inline-block rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                              {submission.country.code}
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B]">
                          {sourceInfo.icon}
                          {sourceInfo.label}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusInfo.color}`}>
                          {statusInfo.icon}
                          {statusInfo.label}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-[#64748B] whitespace-nowrap">
                        {formatDate(submission.createdAt)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelectedSubmission(submission)}
                            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF]"
                            disabled={actionLoading === submission.id}
                          >
                            <Eye size={14} /> View
                          </button>
                          {submission.status === "pending" && (
                            <button
                              onClick={() => updateStatus(submission.id, "under_review")}
                              className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                              disabled={actionLoading === submission.id}
                            >
                              Review
                            </button>
                          )}
                          {submission.status === "under_review" && (
                            <div className="flex gap-1">
                              <button
                                onClick={() => updateStatus(submission.id, "approved", "Approved by moderator")}
                                className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                                disabled={actionLoading === submission.id}
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => {
                                  const note = prompt("Rejection reason:");
                                  if (note) updateStatus(submission.id, "rejected", note);
                                }}
                                className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                                disabled={actionLoading === submission.id}
                              >
                                Reject
                              </button>
                            </div>
                          )}
                          {submission.status === "approved" && (
                            <button
                              onClick={() => publishJob(submission.id)}
                              className="rounded-xl bg-[#1746D1] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
                              disabled={actionLoading === submission.id}
                            >
                              {actionLoading === submission.id ? <Loader2 size={12} className="animate-spin" /> : "Publish"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 text-sm">
              <button
                onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                disabled={pagination.page === 1}
                className="font-bold text-[#1746D1] hover:underline disabled:text-[#94A3B8] disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-[#64748B]">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                disabled={pagination.page === pagination.totalPages}
                className="font-bold text-[#1746D1] hover:underline disabled:text-[#94A3B8] disabled:cursor-not-allowed"
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}

      {selectedSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setSelectedSubmission(null)}>
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 flex items-center justify-between border-b border-[#E2E8F0] bg-white px-5 py-4 rounded-t-2xl">
              <h2 className="text-lg font-bold text-[#0B1B3D]">Submission Details</h2>
              <button onClick={() => setSelectedSubmission(null)} className="text-[#94A3B8] hover:text-[#0B1B3D]">
                <X size={24} />
              </button>
            </div>
            <div className="p-5 space-y-6">
              <div className="flex flex-wrap gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusLabels[selectedSubmission.status]?.color || "bg-gray-100 text-gray-800"}`}>
                  {statusLabels[selectedSubmission.status]?.icon}
                  {statusLabels[selectedSubmission.status]?.label || selectedSubmission.status}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F6FE] px-2.5 py-1 text-xs font-semibold text-[#1746D1]">
                  {sourceLabels[selectedSubmission.source]?.icon}
                  {sourceLabels[selectedSubmission.source]?.label || selectedSubmission.source}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Job Title</label>
                  <p className="font-medium text-[#0B1B3D]">{selectedSubmission.title}</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Company</label>
                  <p className="font-medium text-[#0B1B3D]">{selectedSubmission.companyName}</p>
                </div>
                {selectedSubmission.companyWebsite && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Website</label>
                    <a href={selectedSubmission.companyWebsite} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-[#1746D1] hover:underline">
                      {selectedSubmission.companyWebsite}
                    </a>
                  </div>
                )}
                {selectedSubmission.companyEmail && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Company Email</label>
                    <a href={`mailto:${selectedSubmission.companyEmail}`} className="text-sm font-medium text-[#1746D1] hover:underline">
                      {selectedSubmission.companyEmail}
                    </a>
                  </div>
                )}
                {selectedSubmission.location && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Location</label>
                    <p className="text-sm text-[#0B1B3D]">{selectedSubmission.location}</p>
                  </div>
                )}
                {selectedSubmission.country && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Country</label>
                    <p className="text-sm text-[#0B1B3D]">{selectedSubmission.country.name} ({selectedSubmission.country.code})</p>
                  </div>
                )}
                {selectedSubmission.employmentType && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Employment Type</label>
                    <p className="text-sm text-[#0B1B3D] capitalize">{selectedSubmission.employmentType.replace("_", " ")}</p>
                  </div>
                )}
                {selectedSubmission.workplaceType && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Work Arrangement</label>
                    <p className="text-sm text-[#0B1B3D] capitalize">{selectedSubmission.workplaceType}</p>
                  </div>
                )}
                {(selectedSubmission.salaryMin || selectedSubmission.salaryMax) && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Salary</label>
                    <p className="text-sm text-[#0B1B3D]">
                      {selectedSubmission.salaryMin ? `${selectedSubmission.salaryCurrency || ""} ${selectedSubmission.salaryMin.toLocaleString()}` : ""}
                      {selectedSubmission.salaryMin && selectedSubmission.salaryMax ? " – " : ""}
                      {selectedSubmission.salaryMax ? `${selectedSubmission.salaryCurrency || ""} ${selectedSubmission.salaryMax.toLocaleString()}` : ""}
                    </p>
                  </div>
                )}
                {selectedSubmission.experienceLevel && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Experience Level</label>
                    <p className="text-sm text-[#0B1B3D] capitalize">{selectedSubmission.experienceLevel}</p>
                  </div>
                )}
                {selectedSubmission.applicationUrl && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Application URL</label>
                    <a href={selectedSubmission.applicationUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-[#1746D1] hover:underline">
                      {selectedSubmission.applicationUrl}
                    </a>
                  </div>
                )}
                {selectedSubmission.applicationEmail && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Application Email</label>
                    <a href={`mailto:${selectedSubmission.applicationEmail}`} className="text-sm font-medium text-[#1746D1] hover:underline">
                      {selectedSubmission.applicationEmail}
                    </a>
                  </div>
                )}
                {selectedSubmission.contactName && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Contact Name</label>
                    <p className="text-sm text-[#0B1B3D]">{selectedSubmission.contactName}</p>
                  </div>
                )}
              </div>

              {selectedSubmission.description && (
                <div className="border-t border-[#E2E8F0] pt-4">
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Description</label>
                  <div className="prose prose-sm max-w-none text-[#0B1B3D] whitespace-pre-wrap">{selectedSubmission.description}</div>
                </div>
              )}

              {selectedSubmission.requirements && (
                <div className="border-t border-[#E2E8F0] pt-4">
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Requirements</label>
                  <div className="prose prose-sm max-w-none text-[#0B1B3D] whitespace-pre-wrap">{selectedSubmission.requirements}</div>
                </div>
              )}

              {selectedSubmission.responsibilities && (
                <div className="border-t border-[#E2E8F0] pt-4">
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Responsibilities</label>
                  <div className="prose prose-sm max-w-none text-[#0B1B3D] whitespace-pre-wrap">{selectedSubmission.responsibilities}</div>
                </div>
              )}

              {selectedSubmission.rawMessage && (
                <div className="border-t border-[#E2E8F0] pt-4">
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Original Message</label>
                  <div className="rounded-xl bg-[#F8FAFF] p-4 text-sm font-mono text-[#64748B] whitespace-pre-wrap max-h-64 overflow-auto">
                    {selectedSubmission.rawMessage}
                  </div>
                </div>
              )}

              {selectedSubmission.reviewNote && (
                <div className="border-t border-[#E2E8F0] pt-4">
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Review Note</label>
                  <p className="text-sm text-[#0B1B3D]">{selectedSubmission.reviewNote}</p>
                </div>
              )}

              <div className="border-t border-[#E2E8F0] pt-4 flex flex-wrap gap-2 justify-end">
                <button
                  onClick={() => setSelectedSubmission(null)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF]"
                >
                  Close
                </button>
                {selectedSubmission.status === "pending" && (
                  <button
                    onClick={() => {
                      setSelectedSubmission(null);
                      updateStatus(selectedSubmission.id, "under_review");
                    }}
                    className="rounded-xl bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                  >
                    Start Review
                  </button>
                )}
                {selectedSubmission.status === "under_review" && (
                  <>
                    <button
                      onClick={() => {
                        const note = prompt("Rejection reason:");
                        if (note) {
                          setSelectedSubmission(null);
                          updateStatus(selectedSubmission.id, "rejected", note);
                        }
                      }}
                      className="rounded-xl bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => {
                        setSelectedSubmission(null);
                        updateStatus(selectedSubmission.id, "approved", "Approved by moderator");
                      }}
                      className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      Approve
                    </button>
                  </>
                )}
                {selectedSubmission.status === "approved" && (
                  <button
                    onClick={() => {
                      setSelectedSubmission(null);
                      publishJob(selectedSubmission.id);
                    }}
                    className="rounded-xl bg-[#1746D1] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
                  >
                    Publish Job
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { X } from "lucide-react";