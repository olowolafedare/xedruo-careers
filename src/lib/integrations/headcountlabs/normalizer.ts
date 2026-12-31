import { hasPhrase } from "../../ai/profile-match";

/** A value from the API. Only "known" and "derived" values can be used. */
export type Field<T> = { state: string; value?: T | null };

export type HeadcountPay = {
  min?: number | null;
  max?: number | null;
  currency?: string | null;
  interval?: string | null;
};

export type HeadcountPosting = {
  posting_status: string;
  posting_url?: Field<string>;
  application_url?: Field<string>;
  pay?: Field<HeadcountPay>;
  source_posted_at?: string | null;
  employment_type_canonical?: string | null;
  attribution?: { required: boolean | null; text: string | null; link: string | null };
};

export type HeadcountJob = {
  job_id: string;
  currentness: string;
  employer_name: Field<string>;
  title: Field<string>;
  description: Field<string>;
  work_arrangement: Field<string>;
  locations: Field<{ city?: string | null; region?: string | null; country?: string | null }>[];
  job_first_seen_at: string;
  postings: HeadcountPosting[];
};

type EmploymentType = "full_time" | "part_time" | "contract" | "temporary" | "internship" | "freelance";
type ExperienceLevel = "entry" | "junior" | "mid" | "senior" | "lead" | "executive";

export type ImportedJob = {
  externalId: string;
  title: string;
  companyName: string;
  description: string;
  requirements: string | null;
  location: string | null;
  city: string | null;
  countryCode: string;
  employmentType: EmploymentType;
  workplaceType: "onsite" | "remote" | "hybrid";
  experienceLevel: ExperienceLevel | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  applyUrl: string;
  postedAt: Date;
  attribution: { text: string; link: string | null } | null;
};

/** The full advert belongs to the employer, so only this much of it is shown. */
const PREVIEW_LENGTH = 450;
const MAX_INTEGER = 2_000_000_000;
/** Skills are looked for in this much of an advert, to keep each run light. */
const SKILL_TEXT_LENGTH = 4000;

/** Named in the preview's place, so jobs can still be matched to a candidate's skills. */
const SKILLS = [
  "Accounting", "Bookkeeping", "Auditing", "Tax", "Payroll", "IFRS", "GAAP", "QuickBooks", "Sage", "Xero", "SAP", "Oracle",
  "Excel", "Microsoft Office", "PowerPoint", "Word", "Google Sheets", "Power BI", "Tableau", "Budgeting", "Financial reporting",
  "Financial modelling", "Reconciliation", "Credit analysis", "Risk management", "Compliance", "KYC", "AML", "Data entry",
  "JavaScript", "TypeScript", "React", "Angular", "Vue", "Next.js", "Node.js", "Python", "Django", "Flask", "Java", "Spring",
  "Kotlin", "Swift", "Flutter", "React Native", "PHP", "Laravel", "Ruby", "C#", ".NET", "C++", "Golang", "Rust", "SQL", "MySQL",
  "PostgreSQL", "MongoDB", "Redis", "HTML", "CSS", "WordPress", "REST API", "GraphQL", "Git", "Docker", "Kubernetes", "Terraform",
  "Linux", "AWS", "Azure", "Google Cloud", "DevOps", "CI/CD", "Machine learning", "Data analysis", "Cybersecurity", "Networking",
  "Technical support", "Troubleshooting", "Quality assurance", "Agile", "Scrum", "Jira", "Project management", "Product management",
  "Figma", "Photoshop", "Illustrator", "Graphic design", "UI/UX", "Video editing", "AutoCAD", "SolidWorks", "Revit",
  "Sales", "Business development", "Lead generation", "CRM", "Salesforce", "HubSpot", "Negotiation", "Marketing", "Digital marketing",
  "SEO", "Social media", "Content writing", "Copywriting", "Google Analytics", "Google Ads", "Email marketing", "Public relations",
  "Customer service", "Customer support", "Communication", "Leadership", "Teamwork", "Recruitment", "Human resources", "Training",
  "Procurement", "Supply chain", "Logistics", "Inventory management", "Warehouse", "Forklift", "Driving", "Driving licence",
  "Nursing", "Patient care", "Phlebotomy", "Pharmacy", "First aid", "CPR", "Public health", "Teaching", "Lesson planning", "Tutoring",
  "Research", "Report writing", "Monitoring and evaluation", "Electrical", "Plumbing", "Welding", "Carpentry", "Maintenance", "HVAC",
  "Solar", "HSE", "NEBOSH", "Construction", "Cooking", "Food safety", "Housekeeping", "Hospitality", "Cleaning", "Security",
];

function valueOf<T>(field: Field<T> | null | undefined): T | null {
  return field && (field.state === "known" || field.state === "derived") ? field.value ?? null : null;
}

function textOf(field: Field<string> | null | undefined) {
  return valueOf(field)?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || null;
}

function webAddress(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function shorten(text: string) {
  // Adverts sometimes name a person to write to. That stays with the original advert.
  const clean = text.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "").replace(/\s+/g, " ").trim();
  if (clean.length <= PREVIEW_LENGTH) return clean;
  const cut = clean.slice(0, PREVIEW_LENGTH);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), PREVIEW_LENGTH - 60)).replace(/[\s,.;:–-]+$/, "")}…`;
}

function getEmploymentType(stated: string | null | undefined, title: string): EmploymentType {
  const text = `${stated ?? ""} ${title}`.toLowerCase().replace(/[_-]+/g, " ");
  if (/\b(intern|interns|internship|siwes)\b/.test(text)) return "internship";
  if (/\bpart ?time\b/.test(text)) return "part_time";
  if (/\bfreelance\b/.test(text)) return "freelance";
  if (/\b(temporary|temp|seasonal|casual)\b/.test(text)) return "temporary";
  if (/\b(contract|contractor|fixed term)\b/.test(text)) return "contract";
  return "full_time";
}

function getExperienceLevel(title: string): ExperienceLevel | null {
  const text = title.toLowerCase();
  if (/\b(chief|ceo|cfo|cto|coo|vp|vice president|director)\b/.test(text)) return "executive";
  if (/\b(intern|internship|trainee|graduate|entry[- ]level|apprentice)\b/.test(text)) return "entry";
  if (/\b(junior|jr)\b/.test(text)) return "junior";
  if (/\b(senior|sr|principal)\b/.test(text)) return "senior";
  if (/\b(lead|head of)\b/.test(text)) return "lead";
  return null;
}

function wholeAmount(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= MAX_INTEGER ? Math.round(value) : null;
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

function getCountryName(code: string) {
  try {
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Prepares a job for our own list, or returns null when it can't be shown or applied to. */
export function normalizeHeadcountJob(job: HeadcountJob, searchedCountry: string, now = new Date()): ImportedJob | null {
  const title = textOf(job.title)?.slice(0, 200);
  const companyName = textOf(job.employer_name)?.slice(0, 200);
  const description = textOf(job.description);
  const posting = job.postings.find((item) =>
    item.posting_status === "listed"
    && (webAddress(valueOf(item.application_url)) || webAddress(valueOf(item.posting_url))));
  if (job.currentness !== "current" || !title || !companyName || !description || !posting) return null;
  const applyUrl = webAddress(valueOf(posting.application_url)) ?? webAddress(valueOf(posting.posting_url));
  if (!applyUrl) return null;

  // A job can be open in several places. Show the one that was searched for.
  const places = job.locations.map(valueOf).filter((place) => place !== null);
  const place = places.find(({ country }) => country?.toUpperCase() === searchedCountry) ?? places[0];
  const countryCode = place?.country?.toUpperCase() || searchedCountry;

  const pay = valueOf(posting.pay);
  let [payMin, payMax] = [wholeAmount(pay?.min), wholeAmount(pay?.max)];
  if (payMin !== null && payMax !== null && payMin > payMax) [payMin, payMax] = [payMax, payMin];
  const currency = pay?.currency?.trim().toUpperCase() || null;
  // Salaries are listed without saying per hour or month, so only yearly pay goes there.
  const isYearly = pay?.interval === "year";
  const otherPay = !isYearly && pay?.interval && (payMin ?? payMax) !== null
    ? `Pay: ${currency ? `${currency} ` : ""}${[...new Set([payMin, payMax])].filter((value) => value !== null).map((value) => value.toLocaleString("en")).join(" – ")} per ${pay.interval}. `
    : "";

  const searchable = `${title}\n${description.slice(0, SKILL_TEXT_LENGTH)}`.toLowerCase();
  const skills = SKILLS.filter((skill) => hasPhrase(searchable, skill.toLowerCase())).slice(0, 15);
  const arrangement = valueOf(job.work_arrangement);
  const posted = new Date(posting.source_posted_at ?? job.job_first_seen_at);

  return {
    externalId: job.job_id,
    title,
    companyName,
    description: `${otherPay}${shorten(description)}`,
    requirements: skills.length ? `Skills mentioned in this advert: ${skills.join(", ")}` : null,
    location: [place?.city, place?.region, getCountryName(countryCode)]
      .map((part) => part?.trim())
      .filter((part, index, parts) => part && parts.indexOf(part) === index)
      .join(", ") || null,
    city: place?.city?.trim() || null,
    countryCode,
    employmentType: getEmploymentType(posting.employment_type_canonical, title),
    workplaceType: arrangement === "remote" || arrangement === "hybrid" ? arrangement : "onsite",
    experienceLevel: getExperienceLevel(title),
    salaryMin: isYearly ? payMin : null,
    salaryMax: isYearly ? payMax : null,
    salaryCurrency: isYearly ? currency : null,
    applyUrl,
    postedAt: Number.isNaN(posted.getTime()) || posted > now ? now : posted,
    attribution: posting.attribution?.required && posting.attribution.text
      ? { text: posting.attribution.text, link: webAddress(posting.attribution.link) }
      : null,
  };
}
