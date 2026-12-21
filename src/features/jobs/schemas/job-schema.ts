/** Job details shared by the create, auto-save and publish endpoints. */

const allowedEmploymentTypes = [
  "full_time",
  "part_time",
  "contract",
  "internship",
  "temporary",
  "freelance",
] as const;

const allowedWorkplaceTypes = [
  "onsite",
  "remote",
  "hybrid",
] as const;

const allowedExperienceLevels = [
  "entry",
  "junior",
  "mid",
  "senior",
  "lead",
  "executive",
] as const;

export const jobCreationRoles = [
  "owner",
  "admin",
  "hr_manager",
  "recruiter",
] as const;

export function createJobSlug(title: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 150);

  return `${base || "job"}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Title given to a draft that was abandoned before it had one. */
export const UNTITLED_JOB = "Untitled job";

export function parseJobInput(body: Record<string, unknown>) {
  const stringValue = (...values: unknown[]) =>
    values.find(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    ) ?? "";
  const companyId = stringValue(
    body.organization_id,
    body.company_id,
    body.organizationId,
    body.companyId,
  ).trim();

  const title = stringValue(body.title).trim();

  const description = stringValue(body.description).trim();

  const location = stringValue(body.location, body.city).trim();

  const normalizeEnum = (value: string) =>
    value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const employmentType = normalizeEnum(
    stringValue(body.employment_type, body.employmentType),
  );
  const workplaceType = normalizeEnum(
    stringValue(body.workplace_type, body.workplaceType),
  );
  const responsibilities = stringValue(body.responsibilities).trim();
  const requirements = stringValue(body.requirements).trim();
  const experienceLevel = normalizeEnum(
    stringValue(body.experience_level, body.experienceLevel),
  );
  const parseOptionalAmount = (value: unknown) => {
    if (value === null || value === undefined || value === "") return null;
    const amount = Number(value);
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : Number.NaN;
  };
  const salaryMin = parseOptionalAmount(
    body.salary_min ?? body.salaryMin,
  );
  const salaryMax = parseOptionalAmount(
    body.salary_max ?? body.salaryMax,
  );
  const salaryCurrency = stringValue(
    body.salary_currency,
    body.salaryCurrency,
  ).trim().toUpperCase();
  const openingsValue = body.openings;
  const openings =
    openingsValue === undefined || openingsValue === "" ? 1 : Number(openingsValue);
  const deadlineInput = stringValue(
    body.application_deadline,
    body.applicationDeadline,
  );
  const deadlineValue = deadlineInput ? new Date(deadlineInput) : null;
  const invalidFields: string[] = [];

  if (!companyId) invalidFields.push("organization_id");
  if (!title || title.length > 200) invalidFields.push("title");
  if (!description) invalidFields.push("description");
  if (location.length > 160) invalidFields.push("location");
  if (
    !allowedEmploymentTypes.includes(
      employmentType as (typeof allowedEmploymentTypes)[number],
    )
  ) {
    invalidFields.push("employment_type");
  }
  if (
    !allowedWorkplaceTypes.includes(
      workplaceType as (typeof allowedWorkplaceTypes)[number],
    )
  ) {
    invalidFields.push("workplace_type");
  }
  if (responsibilities.length > 12000) {
    invalidFields.push("responsibilities");
  }
  if (requirements.length > 12000) invalidFields.push("requirements");
  if (
    experienceLevel !== "" &&
    !allowedExperienceLevels.includes(
      experienceLevel as (typeof allowedExperienceLevels)[number],
    )
  ) {
    invalidFields.push("experience_level");
  }
  if (Number.isNaN(salaryMin)) invalidFields.push("salary_min");
  if (Number.isNaN(salaryMax)) invalidFields.push("salary_max");
  if (
    salaryMin !== null &&
    salaryMax !== null &&
    !Number.isNaN(salaryMin) &&
    !Number.isNaN(salaryMax) &&
    salaryMax < salaryMin
  ) {
    invalidFields.push("salary_max (must be greater than or equal to salary_min)");
  }
  if (salaryCurrency && !/^[A-Z]{3}$/.test(salaryCurrency)) {
    invalidFields.push("salary_currency (use a 3-letter currency code)");
  }
  if (!Number.isInteger(openings) || openings < 1 || openings > 1000) {
    invalidFields.push("openings");
  }
  if (deadlineValue !== null && Number.isNaN(deadlineValue.getTime())) {
    invalidFields.push("application_deadline");
  }

  return {
    companyId,
    invalidFields,
    values: {
      title,
      description,
      employmentType: employmentType as (typeof allowedEmploymentTypes)[number],
      workplaceType: workplaceType as (typeof allowedWorkplaceTypes)[number],
      responsibilities: responsibilities || null,
      requirements: requirements || null,
      location: location || null,
      salaryMin,
      salaryMax,
      salaryCurrency: salaryCurrency || null,
      experienceLevel: experienceLevel
        ? (experienceLevel as (typeof allowedExperienceLevels)[number])
        : null,
      openings,
      applicationDeadline: deadlineValue,
    },
  };
}

export type JobValues = ReturnType<typeof parseJobInput>["values"];

/**
 * An abandoned form is usually unfinished, so a draft keeps everything that is
 * usable and blanks out only what the database could not store.
 */
export function toDraftValues(values: JobValues): JobValues {
  const salaryMin = Number.isNaN(values.salaryMin) ? null : values.salaryMin;
  const salaryMax = Number.isNaN(values.salaryMax) ? null : values.salaryMax;
  const deadline = values.applicationDeadline;

  return {
    ...values,
    title: values.title.slice(0, 200) || UNTITLED_JOB,
    location: values.location?.slice(0, 160) ?? null,
    employmentType: allowedEmploymentTypes.includes(values.employmentType)
      ? values.employmentType
      : "full_time",
    workplaceType: allowedWorkplaceTypes.includes(values.workplaceType)
      ? values.workplaceType
      : "onsite",
    experienceLevel:
      values.experienceLevel && allowedExperienceLevels.includes(values.experienceLevel)
        ? values.experienceLevel
        : null,
    salaryMin,
    salaryMax:
      salaryMin !== null && salaryMax !== null && salaryMax < salaryMin ? null : salaryMax,
    salaryCurrency: /^[A-Z]{3}$/.test(values.salaryCurrency ?? "") ? values.salaryCurrency : null,
    openings:
      Number.isInteger(values.openings) && values.openings >= 1 && values.openings <= 1000
        ? values.openings
        : 1,
    applicationDeadline: deadline && !Number.isNaN(deadline.getTime()) ? deadline : null,
  };
}

/** What still has to be filled in before a saved draft can go live. */
export function missingForPublishing(job: { title: string; description: string }): string[] {
  const missing: string[] = [];
  if (!job.title.trim() || job.title === UNTITLED_JOB) missing.push("a job title");
  if (!job.description.trim()) missing.push("a job description");
  return missing;
}

/** Published jobs stay open for 30 days. */
export function publicationDates(now = new Date()) {
  return {
    publishedAt: now,
    expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
  };
}
