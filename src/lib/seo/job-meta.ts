import { formatEmploymentType, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

type MetaJob = {
  title: string;
  description: string;
  companyName: string | null;
  location: string | null;
  workplaceType: string | null;
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
};

/** Names that stand in for a real employer. Google must not be told they are one. */
const placeholderNames = /^(hiring company|company|company name|confidential|anonymous|n\/?a|none|test|hireuo system)$/i;

export function getEmployerName(name: string | null | undefined) {
  const text = name?.replace(/\s+/g, " ").trim();
  return text && !placeholderNames.test(text) ? text : null;
}

function shorten(text: string, limit: number) {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), limit * 0.6)).replace(/[\s,.;:–-]+$/, "")}…`;
}

const plain = (text: string) => text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** "Accountant at Dangote Group, Lagos" */
export function getJobMetaTitle(job: MetaJob) {
  const company = getEmployerName(job.companyName);
  const place = job.workplaceType === "remote" ? "Remote" : job.location?.trim();
  return shorten(`${plain(job.title)}${company ? ` at ${company}` : " job"}${place ? `, ${place}` : ""}`, 90);
}

export function getJobMetaDescription(job: MetaJob) {
  const company = getEmployerName(job.companyName);
  const place = job.workplaceType === "remote" ? "remote" : job.location?.trim();
  const kind = [formatEmploymentType(job.employmentType).toLowerCase(), job.workplaceType === "hybrid" ? formatWorkplaceType("hybrid").toLowerCase() : ""].filter(Boolean).join(", ");
  const salary = job.salaryMin || job.salaryMax ? ` ${formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}.` : "";
  const start = `${plain(job.title)}${company ? ` at ${company}` : ""}${place ? `, ${place}` : ""}${kind ? ` (${kind})` : ""}.${salary}`;
  return shorten(`${start} ${plain(job.description)}`.trim(), 160);
}
