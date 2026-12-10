import "server-only";

import { and, count, desc, eq, gt, ilike, isNull, or, type SQL } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import {
  accounts,
  applications,
  candidateProfiles,
  cities,
  companies,
  countries,
  jobs,
  recruiterProfiles,
  savedJobs,
  states,
} from "@/src/lib/db/schema";

import { partnerJson, verifyPartnerRequest } from "./auth";
import {
  applicationStatusLabel,
  employmentLabel,
  formatLocation,
  isUuid,
  parseJobSearchParams,
  summarize,
  workplaceLabel,
} from "./params";

/**
 * Handlers for the Xedrion partner API, served at /api/partner/xedrion/v1/*.
 * Xedrion AI's "Xedruo Careers" plugin calls these from its server; browsers
 * never do. Responses are plain JSON shaped for Xedrion's plugin card and chat.
 */

const APP_ORIGIN = (process.env.HIREUO_APP_ORIGIN || "https://hireuo.xedruo.com").replace(/\/+$/, "");

const jobColumns = {
  id: jobs.id,
  slug: jobs.slug,
  title: jobs.title,
  description: jobs.description,
  location: jobs.location,
  workplaceType: jobs.workplaceType,
  employmentType: jobs.employmentType,
  salaryMin: jobs.salaryMin,
  salaryMax: jobs.salaryMax,
  salaryCurrency: jobs.salaryCurrency,
  publishedAt: jobs.publishedAt,
  createdAt: jobs.createdAt,
  applicationDeadline: jobs.applicationDeadline,
  status: jobs.status,
  companyName: companies.name,
  companySlug: companies.slug,
  city: cities.name,
  state: states.name,
  country: countries.name,
};

type JobRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  location: string | null;
  workplaceType: string | null;
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  applicationDeadline: Date | null;
  status: string;
  companyName: string;
  companySlug: string;
  city: string | null;
  state: string | null;
  country: string | null;
};

function toJob(row: JobRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    company: { name: row.companyName, slug: row.companySlug },
    location: formatLocation(row),
    workplaceType: workplaceLabel(row.workplaceType),
    employmentType: employmentLabel(row.employmentType),
    salary:
      row.salaryMin !== null || row.salaryMax !== null
        ? { min: row.salaryMin, max: row.salaryMax, currency: row.salaryCurrency }
        : null,
    postedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    deadline: row.applicationDeadline ? row.applicationDeadline.toISOString() : null,
    open: row.status === "published",
    summary: summarize(row.description),
    url: `${APP_ORIGIN}/jobs/${encodeURIComponent(row.slug)}`,
  };
}

function jobsWithPlaces() {
  return getDb()
    .select(jobColumns)
    .from(jobs)
    .innerJoin(companies, eq(jobs.companyId, companies.id))
    .leftJoin(cities, eq(jobs.cityId, cities.id))
    .leftJoin(states, eq(jobs.stateId, states.id))
    .leftJoin(countries, eq(jobs.countryId, countries.id));
}

function liveJob(): SQL {
  return and(eq(jobs.status, "published"), or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date()))) as SQL;
}

async function findAccountId(identityId: string): Promise<string | null> {
  const rows = await getDb()
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.xedruoIdentityId, identityId))
    .limit(1);
  return rows[0]?.id ?? null;
}

/** Runs a handler after the partner key check; optionally resolves the Careers account. */
function partnerRoute(
  needsIdentity: boolean,
  handler: (request: Request, accountId: string | null) => Promise<Response>,
) {
  return async function route(request: Request): Promise<Response> {
    const auth = verifyPartnerRequest(request);
    if (!auth.ok) return partnerJson({ error: auth.error }, auth.status);
    if (needsIdentity && !auth.identityId) {
      return partnerJson({ error: "A signed-in Xedruo account is required." }, 401);
    }
    try {
      const accountId = auth.identityId ? await findAccountId(auth.identityId) : null;
      return await handler(request, accountId);
    } catch (error) {
      console.error("Xedrion partner API error:", error);
      return partnerJson({ error: "Xedruo Careers could not complete this request. Please try again later." }, 500);
    }
  };
}

const NO_CAREERS_ACCOUNT = {
  error: "This Xedruo account has no Xedruo Careers profile yet.",
  code: "no_careers_account",
  startUrl: `${APP_ORIGIN}/start`,
};

/** GET /api/partner/xedrion/v1/jobs?q=&location=&workplace=&type=&page=&pageSize= */
export const searchJobs = partnerRoute(false, async (request) => {
  const params = parseJobSearchParams(new URL(request.url).searchParams);

  const filters: SQL[] = [liveJob()];
  for (const word of params.keywords) {
    const pattern = `%${word}%`;
    filters.push(or(ilike(jobs.title, pattern), ilike(companies.name, pattern), ilike(jobs.description, pattern)) as SQL);
  }
  if (params.location) {
    const pattern = `%${params.location}%`;
    filters.push(
      or(ilike(jobs.location, pattern), ilike(cities.name, pattern), ilike(states.name, pattern), ilike(countries.name, pattern)) as SQL,
    );
  }
  if (params.workplace) filters.push(eq(jobs.workplaceType, params.workplace));
  if (params.employmentType) filters.push(eq(jobs.employmentType, params.employmentType));

  const where = and(...filters);
  const [rows, totals] = await Promise.all([
    jobsWithPlaces()
      .where(where)
      .orderBy(desc(jobs.publishedAt), desc(jobs.createdAt))
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize),
    getDb()
      .select({ total: count() })
      .from(jobs)
      .innerJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(cities, eq(jobs.cityId, cities.id))
      .leftJoin(states, eq(jobs.stateId, states.id))
      .leftJoin(countries, eq(jobs.countryId, countries.id))
      .where(where),
  ]);

  return partnerJson({
    jobs: rows.map(toJob),
    page: params.page,
    pageSize: params.pageSize,
    total: totals[0]?.total ?? 0,
    browseUrl: `${APP_ORIGIN}/jobs`,
  });
});

/** GET /api/partner/xedrion/v1/me — does this person use Careers, and a short summary. */
export const getMe = partnerRoute(true, async (_request, accountId) => {
  if (!accountId) {
    return partnerJson({ hasAccount: false, startUrl: `${APP_ORIGIN}/start` });
  }
  const db = getDb();
  const [candidate, recruiter, applicationCount, savedCount] = await Promise.all([
    db.select({ done: candidateProfiles.onboardingCompleted }).from(candidateProfiles).where(eq(candidateProfiles.accountId, accountId)).limit(1),
    db.select({ done: recruiterProfiles.onboardingCompleted }).from(recruiterProfiles).where(eq(recruiterProfiles.accountId, accountId)).limit(1),
    db.select({ total: count() }).from(applications).where(eq(applications.candidateAccountId, accountId)),
    db.select({ total: count() }).from(savedJobs).where(eq(savedJobs.accountId, accountId)),
  ]);
  return partnerJson({
    hasAccount: true,
    candidateProfile: candidate.length > 0,
    candidateProfileComplete: candidate[0]?.done === true,
    recruiterProfile: recruiter.length > 0,
    counts: { applications: applicationCount[0]?.total ?? 0, savedJobs: savedCount[0]?.total ?? 0 },
    links: {
      dashboard: `${APP_ORIGIN}/candidate/dashboard`,
      applications: `${APP_ORIGIN}/candidate/applications`,
      savedJobs: `${APP_ORIGIN}/candidate/saved-jobs`,
      profile: `${APP_ORIGIN}/candidate/profile`,
      start: `${APP_ORIGIN}/start`,
    },
  });
});

/** GET /api/partner/xedrion/v1/applications — the person's job applications, newest first. */
export const listApplications = partnerRoute(true, async (_request, accountId) => {
  if (!accountId) return partnerJson(NO_CAREERS_ACCOUNT, 404);
  const rows = await getDb()
    .select({
      ...jobColumns,
      applicationId: applications.id,
      applicationStatus: applications.status,
      submittedAt: applications.submittedAt,
      updatedAt: applications.updatedAt,
    })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .innerJoin(companies, eq(jobs.companyId, companies.id))
    .leftJoin(cities, eq(jobs.cityId, cities.id))
    .leftJoin(states, eq(jobs.stateId, states.id))
    .leftJoin(countries, eq(jobs.countryId, countries.id))
    .where(eq(applications.candidateAccountId, accountId))
    .orderBy(desc(applications.submittedAt))
    .limit(50);
  return partnerJson({
    applications: rows.map((row) => ({
      id: row.applicationId,
      status: row.applicationStatus,
      statusLabel: applicationStatusLabel(row.applicationStatus),
      submittedAt: row.submittedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      job: toJob(row),
      url: `${APP_ORIGIN}/candidate/applications/${row.applicationId}`,
    })),
  });
});

/** GET /api/partner/xedrion/v1/saved-jobs */
export const listSavedJobs = partnerRoute(true, async (_request, accountId) => {
  if (!accountId) return partnerJson(NO_CAREERS_ACCOUNT, 404);
  const rows = await jobsWithPlaces()
    .innerJoin(savedJobs, eq(savedJobs.jobId, jobs.id))
    .where(eq(savedJobs.accountId, accountId))
    .orderBy(desc(savedJobs.createdAt))
    .limit(50);
  return partnerJson({ savedJobs: rows.map(toJob) });
});

/** POST /api/partner/xedrion/v1/saved-jobs  body: { jobId } */
export const saveJob = partnerRoute(true, async (request, accountId) => {
  if (!accountId) return partnerJson(NO_CAREERS_ACCOUNT, 404);
  const body = (await request.json().catch(() => null)) as { jobId?: unknown } | null;
  if (!isUuid(body?.jobId)) return partnerJson({ error: "A valid jobId is required." }, 400);
  const found = await getDb().select({ id: jobs.id }).from(jobs).where(and(eq(jobs.id, body.jobId), liveJob())).limit(1);
  if (!found.length) return partnerJson({ error: "This job is no longer open." }, 404);
  await getDb().insert(savedJobs).values({ accountId, jobId: body.jobId }).onConflictDoNothing();
  return partnerJson({ saved: true });
});

/** DELETE /api/partner/xedrion/v1/saved-jobs?jobId= */
export const unsaveJob = partnerRoute(true, async (request, accountId) => {
  if (!accountId) return partnerJson(NO_CAREERS_ACCOUNT, 404);
  const jobId = new URL(request.url).searchParams.get("jobId");
  if (!isUuid(jobId)) return partnerJson({ error: "A valid jobId is required." }, 400);
  await getDb().delete(savedJobs).where(and(eq(savedJobs.accountId, accountId), eq(savedJobs.jobId, jobId)));
  return partnerJson({ saved: false });
});
