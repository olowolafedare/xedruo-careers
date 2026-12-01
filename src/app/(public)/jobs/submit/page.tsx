"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, MessageSquare, Link2, ArrowLeft, AlertCircle, CheckCircle } from "lucide-react";

interface ExtractedJobData {
  title?: string;
  companyName?: string;
  companyWebsite?: string;
  companyEmail?: string;
  companyPhone?: string;
  description?: string;
  requirements?: string;
  responsibilities?: string;
  location?: string;
  employmentType?: string;
  workplaceType?: string;
  salaryMin?: string;
  salaryMax?: string;
  salaryCurrency?: string;
  experienceLevel?: string;
  applicationUrl?: string;
  applicationEmail?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
}

const employmentTypes = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "temporary", label: "Temporary" },
  { value: "internship", label: "Internship" },
  { value: "freelance", label: "Freelance" },
];

const workplaceTypes = [
  { value: "onsite", label: "On-site" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
];

const experienceLevels = [
  { value: "entry", label: "Entry" },
  { value: "junior", label: "Junior" },
  { value: "mid", label: "Mid" },
  { value: "senior", label: "Senior" },
  { value: "lead", label: "Lead" },
  { value: "executive", label: "Executive" },
];

const countries = [
  { value: "NG", label: "Nigeria (NG)" },
  { value: "GB", label: "United Kingdom (GB)" },
  { value: "CA", label: "Canada (CA)" },
];

export default function SubmitJobPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"message" | "link">("message");
  const [message, setMessage] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [extractedData, setExtractedData] = useState<ExtractedJobData>({});
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  function extractFromMessage(text: string): ExtractedJobData {
    const data: ExtractedJobData = {};

    const patterns = {
      title: [
        /(?:job\s*title|position|role|vacancy)[:\-]\s*([^\n]+)/i,
        /^([A-Z][A-Za-z\s]+(?:Engineer|Developer|Manager|Analyst|Designer|Specialist|Coordinator|Officer|Executive|Director|Head|Lead|Consultant|Architect))\s*[-–|]/im,
        /^([A-Z][A-Za-z\s]{5,})\s*\n/i,
      ],
      companyName: [
        /(?:company|organization|employer|firm)[:\-]\s*([^\n]+)/i,
        /(?:at|@)\s+([A-Z][A-Za-z\s&.]+(?:Inc|Ltd|LLC|Corp|Company|Group|Technologies|Systems|Solutions|Services)?)/i,
      ],
      companyWebsite: [
        /(?:website|site|url)[:\-]\s*(https?:\/\/[^\s]+)/i,
        /(?:https?:\/\/)?(?:www\.)?[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?/,
      ],
      companyEmail: [
        /(?:email|e-mail)[:\-]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
        /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/,
      ],
      companyPhone: [
        /(?:phone|tel|telephone|mobile|call|whatsapp)[:\-]\s*([+\d\s\-\(\)]{7,})/i,
      ],
      description: [
        /(?:description|about\s*(?:the\s*)?(?:role|job|position)|job\s*description)[:\-]\s*([\s\S]{20,500}?)(?:\n\s*(?:requirements?|responsibilities?|qualifications?|skills?|experience|location|salary|apply|contact)|\n\s*$)/i,
      ],
      requirements: [
        /(?:requirements?|qualifications?|skills?|what\s*you\s*need|must\s*have)[:\-]\s*([\s\S]{20,500}?)(?:\n\s*(?:responsibilities?|description|benefits?|location|salary|apply|contact)|\n\s*$)/i,
      ],
      responsibilities: [
        /(?:responsibilities?|duties?|what\s*you\s*will\s*do|role\s*includes?)[:\-]\s*([\s\S]{20,500}?)(?:\n\s*(?:requirements?|qualifications?|benefits?|location|salary|apply|contact)|\n\s*$)/i,
      ],
      location: [
        /(?:location|based\s*in|office\s*in|work\s*location)[:\-]\s*([^\n]+)/i,
        /(?:Lagos|Abuja|Port\s*Harcourt|Kano|Ibadan|London|Manchester|Birmingham|Toronto|Vancouver|Montreal|Calgary|Ottawa)[,\s]+(?:Nigeria|NG|UK|GB|Canada|CA)/i,
      ],
      employmentType: [
        /(?:employment\s*type|job\s*type|contract\s*type|work\s*type)[:\-]\s*(full.?time|part.?time|contract|temporary|internship|freelance)/i,
      ],
      workplaceType: [
        /(?:work\s*(?:place|arrangement|mode)|remote|hybrid|onsite|on.?site)[:\-]\s*(remote|hybrid|onsite|on.?site)/i,
      ],
      salaryMin: [
        /(?:salary|compensation|pay|remuneration)[:\-]\s*([₦$£€]\s*[\d,]+(?:\s*[-–]\s*[₦$£€]\s*[\d,]+)?)/i,
        /(?:from|minimum|min)[:\-]\s*([₦$£€]\s*[\d,]+)/i,
      ],
      salaryMax: [
        /(?:salary|compensation|pay|remuneration)[:\-]\s*[₦$£€]\s*[\d,]+\s*[-–]\s*([₦$£€]\s*[\d,]+)/i,
        /(?:up\s*to|maximum|max)[:\-]\s*([₦$£€]\s*[\d,]+)/i,
      ],
      salaryCurrency: [
        /([₦$£€])\s*[\d,]+/,
      ],
      experienceLevel: [
        /(?:experience|seniority|level)[:\-]\s*(entry|junior|mid|senior|lead|executive)/i,
        /(?:years?\s*of\s*experience|yoe)[:\-]\s*(\d+)/i,
      ],
      applicationUrl: [
        /(?:apply|application)[:\-]\s*(https?:\/\/[^\s]+)/i,
        /(?:link|url)[:\-]\s*(https?:\/\/[^\s]+)/i,
      ],
      applicationEmail: [
        /(?:send\s*(?:cv|resume|application)|apply\s*via\s*email|email\s*(?:to|:))[:\-]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
      ],
      contactName: [
        /(?:contact|recruiter|hr|hiring\s*manager)[:\-]\s*([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
      ],
      contactEmail: [
        /(?:contact\s*email|hr\s*email|recruiter\s*email)[:\-]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
      ],
      contactPhone: [
        /(?:contact\s*(?:phone|number)|call\s*us)[:\-]\s*([+\d\s\-\(\)]{7,})/i,
      ],
    };

    for (const [key, patternList] of Object.entries(patterns)) {
      for (const pattern of patternList) {
        const match = text.match(pattern);
        if (match && match[1]) {
          (data as Record<string, string>)[key] = match[1].trim();
          break;
        }
      }
    }

    if (data.salaryMin && data.salaryMin.includes("–")) {
      const parts = data.salaryMin.split("–");
      data.salaryMin = parts[0].trim();
      data.salaryMax = parts[1].trim();
    }

    if (data.salaryMin?.includes("₦")) data.salaryCurrency = "NGN";
    else if (data.salaryMin?.includes("$")) data.salaryCurrency = "USD";
    else if (data.salaryMin?.includes("£")) data.salaryCurrency = "GBP";
    else if (data.salaryMin?.includes("€")) data.salaryCurrency = "EUR";

    if (data.experienceLevel && /^\d+$/.test(data.experienceLevel)) {
      const years = parseInt(data.experienceLevel);
      if (years <= 1) data.experienceLevel = "entry";
      else if (years <= 3) data.experienceLevel = "junior";
      else if (years <= 5) data.experienceLevel = "mid";
      else if (years <= 8) data.experienceLevel = "senior";
      else if (years <= 12) data.experienceLevel = "lead";
      else data.experienceLevel = "executive";
    }

    return data;
  }

  async function handleExtract() {
    if (!message.trim()) {
      setError("Please paste a job message first");
      return;
    }

    setIsExtracting(true);
    setError("");
    
    try {
      const extracted = extractFromMessage(message);
      setExtractedData(extracted);
      setShowPreview(true);
    } catch (err) {
      setError("Failed to extract job details. Please fill in manually.");
    } finally {
      setIsExtracting(false);
    }
  }

  async function handleFetchFromUrl() {
    if (!jobUrl.trim()) {
      setError("Please enter a job URL");
      return;
    }

    setIsExtracting(true);
    setError("");

    try {
      const response = await fetch("/api/v1/job-submissions/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: jobUrl }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to extract job details");

      setExtractedData(result.data);
      setShowPreview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch job details. Please fill in manually.");
    } finally {
      setIsExtracting(false);
    }
  }

  async function handleSubmit() {
    const requiredFields = ["title", "companyName", "description"];
    const missing = requiredFields.filter((field) => !extractedData[field as keyof ExtractedData]);
    
    if (missing.length > 0) {
      setError(`Please fill in required fields: ${missing.join(", ")}`);
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/v1/job-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: activeTab === "message" ? "whatsapp" : "web_form",
          sourceReference: activeTab === "message" ? message.slice(0, 100) : jobUrl,
          rawMessage: activeTab === "message" ? message : undefined,
          ...extractedData,
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to submit job");

      setSuccess(true);
      setTimeout(() => {
        router.push("/jobs");
      }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit job");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleFieldChange(field: keyof ExtractedJobData, value: string) {
    setExtractedData((prev) => ({ ...prev, [field]: value }));
  }

  return (
    <div className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-[#1746D1] text-base font-black text-white">
              x
            </span>
            <span className="text-lg font-black tracking-tight text-[#0B1B3D]">
              xedruo <span className="font-semibold text-[#1746D1]">career</span>
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
        <Link href="/jobs" className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] transition hover:text-[#1746D1] mb-6 block">
          <ArrowLeft size={16} /> Back to jobs
        </Link>

        <div className="space-y-8">
          <header>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">SUBMIT A JOB</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
              Share a job opportunity
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#64748B]">
              Paste a WhatsApp job message or submit a job link. Our team will review and publish it.
            </p>
          </header>

          {success && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 flex items-center gap-4">
              <CheckCircle size={24} className="text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold text-emerald-800">Job submitted successfully!</p>
                <p className="text-sm text-emerald-700">Our team will review it and publish if approved. Redirecting...</p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
            <div className="flex gap-1 rounded-lg bg-[#F8FAFF] p-1 mb-6" role="tablist">
              <button
                role="tab"
                aria-selected={activeTab === "message"}
                onClick={() => { setActiveTab("message"); setShowPreview(false); setError(""); }}
                className={`flex-1 rounded-md px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === "message"
                    ? "bg-white text-[#1746D1] shadow-xs"
                    : "text-[#64748B] hover:text-[#0B1B3D]"
                }`}
              >
                <MessageSquare size={16} className="inline-block mr-2" /> Paste WhatsApp Message
              </button>
              <button
                role="tab"
                aria-selected={activeTab === "link"}
                onClick={() => { setActiveTab("link"); setShowPreview(false); setError(""); }}
                className={`flex-1 rounded-md px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === "link"
                    ? "bg-white text-[#1746D1] shadow-xs"
                    : "text-[#64748B] hover:text-[#0B1B3D]"
                }`}
              >
                <Link2 size={16} className="inline-block mr-2" /> Submit Job Link
              </button>
            </div>

            {error && (
              <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3 text-red-700">
                <AlertCircle size={20} className="shrink-0 mt-0.5" />
                <p className="text-sm">{error}</p>
              </div>
            )}

            {activeTab === "message" ? (
              <div className="space-y-4">
                <label className="block">
                  <span className="block text-sm font-semibold text-[#0B1B3D] mb-2">
                    Paste WhatsApp job message
                  </span>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={8}
                    placeholder={`Example:
🚀 We're hiring!

Job Title: Senior React Developer
Company: TechCorp Nigeria
Location: Lagos, Nigeria (Hybrid)
Employment Type: Full-time
Salary: ₦300,000 - ₦500,000/month

Description: We are looking for a Senior React Developer...

Requirements: 5+ years React experience, TypeScript, Next.js...

Apply: https://techcorp.ng/careers/senior-react
Contact: hr@techcorp.ng | +234 800 123 4567`}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100 resize-y"
                  />
                </label>
                <button
                  onClick={handleExtract}
                  disabled={isExtracting || !message.trim()}
                  className="w-full sm:w-auto rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] disabled:opacity-60 flex items-center gap-2"
                >
                  {isExtracting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Extracting...
                    </>
                  ) : (
                    <>
                      <MessageSquare size={16} />
                      Extract Job Details
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <label className="block">
                  <span className="block text-sm font-semibold text-[#0B1B3D] mb-2">
                    Job posting URL
                  </span>
                  <input
                    type="url"
                    value={jobUrl}
                    onChange={(e) => setJobUrl(e.target.value)}
                    placeholder="https://jobberman.com/jobs/senior-react-developer-lagos-12345"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
                  />
                </label>
                <button
                  onClick={handleFetchFromUrl}
                  disabled={isExtracting || !jobUrl.trim()}
                  className="w-full sm:w-auto rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] disabled:opacity-60 flex items-center gap-2"
                >
                  {isExtracting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Fetching...
                    </>
                  ) : (
                    <>
                      <Link2 size={16} />
                      Fetch Job Details
                    </>
                  )}
                </button>
              </div>
            )}

            {showPreview && Object.keys(extractedData).length > 0 && (
              <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
                <h3 className="font-bold text-blue-900 flex items-center gap-2">
                  <CheckCircle size={18} /> Extracted Details (Review & Edit)
                </h3>
                <div className="mt-4 space-y-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Job Title *</label>
                    <input
                      value={extractedData.title || ""}
                      onChange={(e) => handleFieldChange("title", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Company Name *</label>
                    <input
                      value={extractedData.companyName || ""}
                      onChange={(e) => handleFieldChange("companyName", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Company Website</label>
                    <input
                      type="url"
                      value={extractedData.companyWebsite || ""}
                      onChange={(e) => handleFieldChange("companyWebsite", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Company Email</label>
                    <input
                      type="email"
                      value={extractedData.companyEmail || ""}
                      onChange={(e) => handleFieldChange("companyEmail", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Description *</label>
                    <textarea
                      value={extractedData.description || ""}
                      onChange={(e) => handleFieldChange("description", e.target.value)}
                      rows={4}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1] resize-y"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Requirements</label>
                    <textarea
                      value={extractedData.requirements || ""}
                      onChange={(e) => handleFieldChange("requirements", e.target.value)}
                      rows={3}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1] resize-y"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Responsibilities</label>
                    <textarea
                      value={extractedData.responsibilities || ""}
                      onChange={(e) => handleFieldChange("responsibilities", e.target.value)}
                      rows={3}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1] resize-y"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Location</label>
                    <input
                      value={extractedData.location || ""}
                      onChange={(e) => handleFieldChange("location", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Country</label>
                    <select
                      value={extractedData.location?.includes("Lagos") || extractedData.location?.includes("Abuja") ? "NG" : 
                            extractedData.location?.includes("London") || extractedData.location?.includes("Manchester") ? "GB" : "CA"}
                      onChange={(e) => handleFieldChange("location", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    >
                      {countries.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Employment Type</label>
                    <select
                      value={extractedData.employmentType || ""}
                      onChange={(e) => handleFieldChange("employmentType", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    >
                      <option value="">Select type</option>
                      {employmentTypes.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Work Arrangement</label>
                    <select
                      value={extractedData.workplaceType || ""}
                      onChange={(e) => handleFieldChange("workplaceType", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    >
                      <option value="">Select arrangement</option>
                      {workplaceTypes.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Experience Level</label>
                    <select
                      value={extractedData.experienceLevel || ""}
                      onChange={(e) => handleFieldChange("experienceLevel", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    >
                      <option value="">Select level</option>
                      {experienceLevels.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Salary Range</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        placeholder="Min"
                        value={extractedData.salaryMin || ""}
                        onChange={(e) => handleFieldChange("salaryMin", e.target.value)}
                        className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                      />
                      <input
                        type="number"
                        placeholder="Max"
                        value={extractedData.salaryMax || ""}
                        onChange={(e) => handleFieldChange("salaryMax", e.target.value)}
                        className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Currency</label>
                    <select
                      value={extractedData.salaryCurrency || "NGN"}
                      onChange={(e) => handleFieldChange("salaryCurrency", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    >
                      <option value="NGN">₦ NGN</option>
                      <option value="USD">$ USD</option>
                      <option value="GBP">£ GBP</option>
                      <option value="EUR">€ EUR</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Application URL</label>
                    <input
                      type="url"
                      value={extractedData.applicationUrl || ""}
                      onChange={(e) => handleFieldChange("applicationUrl", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">Application Email</label>
                    <input
                      type="email"
                      value={extractedData.applicationEmail || ""}
                      onChange={(e) => handleFieldChange("applicationEmail", e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none focus:border-[#1746D1]"
                    />
                  </div>
                </div>
              </div>
            )}

            {!showPreview || Object.keys(extractedData).length === 0 ? (
              <p className="mt-6 text-center text-sm text-[#94A3B8]">
                {activeTab === "message" 
                  ? "Paste a WhatsApp job message and click \"Extract Job Details\" to preview and edit before submitting."
                  : "Enter a job posting URL and click \"Fetch Job Details\" to preview and edit before submitting."}
              </p>
            ) : (
              <div className="mt-6 flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setShowPreview(false)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] disabled:opacity-60 flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    "Submit for Review"
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-blue-100 bg-[#F2F6FE] p-6 text-[#0B1B3D]">
            <h3 className="font-bold text-[#0B1B3D] flex items-center gap-2">
              <MessageSquare size={20} /> How it works
            </h3>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-[#64748B]">
              <li className="flex items-start gap-2"><span className="text-[#1746D1]">→</span> Paste a WhatsApp job message or submit a job link</li>
              <li className="flex items-start gap-2"><span className="text-[#1746D1]">→</span> Our system extracts key details automatically</li>
              <li className="flex items-start gap-2"><span className="text-[#1746D1]">→</span> Review and edit the extracted information</li>
              <li className="flex items-start gap-2"><span className="text-[#1746D1]">→</span> Submit for moderation review</li>
              <li className="flex items-start gap-2"><span className="text-[#1746D1]">→</span> Approved jobs are published on Xedruo Career</li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}