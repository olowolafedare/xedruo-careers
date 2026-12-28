export type CandidateProfileInput = {
  fullName?: string | null;
  headline?: string | null;
  summary?: string | null;
  yearsExperience?: number | null;
  skills?: Array<{ name: string | null; category: string | null; proficiency: string | null }>;
  workExperience?: Array<{ title: string | null; company: string | null; responsibilities: string | null }>;
  education?: Array<{ degree: string | null; institution: string | null; fieldOfStudy: string | null }>;
  certifications?: Array<{ name: string | null }>;
};

export type JobInput = {
  id: string;
  title: string;
  description: string | null;
  requirements: string | null;
  employmentType: string | null;
  workplaceType: string | null;
  location: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  experienceLevel: string | null;
};

export function buildCandidateProfileFromCv(input: {
  cvExtraction: Record<string, unknown>;
  profile?: CandidateProfileInput | null;
  skills?: CandidateProfileInput["skills"] | null;
  workExperience?: CandidateProfileInput["workExperience"] | null;
  education?: CandidateProfileInput["education"] | null;
  certifications?: CandidateProfileInput["certifications"] | null;
}): CandidateProfileInput {
  const cv = input.cvExtraction;
  const asStr = (v: unknown): string | null =>
    typeof v === "string" ? v.trim() || null : null;
  const asNum = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;

  return {
    fullName: input.profile?.fullName ?? asStr(cv.fullName) ?? null,
    headline: input.profile?.headline ?? asStr(cv.headline) ?? null,
    summary: input.profile?.summary ?? asStr(cv.summary) ?? null,
    yearsExperience: input.profile?.yearsExperience ?? asNum(cv.yearsExperience) ?? null,
    skills: input.skills ?? (Array.isArray(cv.skills) ? cv.skills.map((s: Record<string, unknown>) => ({
      name: asStr(s.name) ?? null,
      category: asStr(s.category) ?? null,
      proficiency: asStr(s.proficiency) ?? null,
    })) : []),
    workExperience: input.workExperience ?? (Array.isArray(cv.workExperience) ? cv.workExperience.map((w: Record<string, unknown>) => ({
      title: asStr(w.title) ?? null,
      company: asStr(w.company) ?? null,
      responsibilities: asStr(w.responsibilities) ?? null,
    })) : []),
    education: input.education ?? (Array.isArray(cv.education) ? cv.education.map((e: Record<string, unknown>) => ({
      degree: asStr(e.degree) ?? null,
      institution: asStr(e.institution) ?? null,
      fieldOfStudy: asStr(e.fieldOfStudy) ?? null,
    })) : []),
    certifications: input.certifications ?? (Array.isArray(cv.certifications) ? cv.certifications.map((c: Record<string, unknown>) => ({
      name: asStr(c.name) ?? null,
    })) : []),
  };
}

export function buildJobInput(job: JobInput): JobInput {
  return {
    id: job.id,
    title: job.title,
    description: job.description,
    requirements: job.requirements,
    employmentType: job.employmentType,
    workplaceType: job.workplaceType,
    location: job.location,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    experienceLevel: job.experienceLevel,
  };
}

/**
 * Turns a score from the AI into a whole number from 0 to 100, which is what the
 * database accepts. The AI may answer 72.5, or 0.8 for 80%.
 */
export function toPercent(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const percent = value > 0 && value < 1 ? value * 100 : value;
  return Math.min(100, Math.max(0, Math.round(percent)));
}

export function scoreColor(score: number | null): string {
  if (score === null) return "text-[#64748B] border-[#E2E8F0] bg-[#F8FAFF]";
  if (score >= 80) return "text-emerald-700 border-emerald-100 bg-emerald-50";
  if (score >= 60) return "text-[#1746D1] border-blue-100 bg-blue-50";
  if (score >= 40) return "text-amber-700 border-amber-100 bg-amber-50";
  return "text-rose-700 border-rose-100 bg-rose-50";
}
