import "server-only";

import { cache } from "react";
import { and, count, desc, eq, gt, inArray, isNull, max, or, sql, type SQL } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { companies, countries, jobProviderMappings, jobs } from "@/src/lib/db/schema";
import { JOB_CATEGORIES } from "@/src/lib/job-categories";
import { getJobCategories, jobInCategory } from "@/src/lib/job-categories-store";
import { resolvePlace, type JobPlace } from "./places";

/** The data behind the public pages that list jobs by country, city, category or remote work. */

export const SITE_URL = "https://hireuo.xedruo.com";
export const PAGE_SIZE = 24;
/** A city page with one or two jobs says too little for Google to list it. */
export const MIN_CITY_JOBS = 3;

export const isOpenJob = () => and(
  eq(jobs.status, "published"),
  or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date())),
  // A deadline is a day, and the whole of that day still counts.
  or(isNull(jobs.applicationDeadline), gt(jobs.applicationDeadline, new Date(Date.now() - 24 * 60 * 60 * 1000))),
)!;
export const isRemoteJob = eq(jobs.workplaceType, "remote");

const sourceCountry = sql<string | null>`CASE WHEN ${jobProviderMappings.rawPayload}->>'sourceCountry' ~ '^[A-Za-z]{2}$' THEN upper(${jobProviderMappings.rawPayload}->>'sourceCountry') END`;
const placeKey = sql<string>`concat_ws('~', COALESCE(${jobs.countryId}::text, ''), COALESCE(${sourceCountry}, ''), COALESCE(${jobs.location}, ''), COALESCE(${jobs.salaryCurrency}, ''))`;
const joinMapping = and(eq(jobProviderMappings.providerId, jobs.providerId), eq(jobProviderMappings.externalJobId, jobs.externalJobId));

export const getActiveCountries = cache(async () =>
  getDb().select({ id: countries.id, code: countries.code, name: countries.name, slug: countries.slug }).from(countries).where(eq(countries.isActive, true)).orderBy(countries.name));

type PlaceGroup = { key: string; total: number; remote: number; latest: Date; place: JobPlace };

/** Open jobs grouped by the place written on them, with each place worked out once. */
const getPlaceGroups = cache(async (): Promise<PlaceGroup[]> => {
  const [rows, list] = await Promise.all([
    getDb()
      .select({
        key: placeKey,
        countryId: jobs.countryId,
        sourceCountry,
        location: jobs.location,
        currency: jobs.salaryCurrency,
        total: count(),
        remote: sql<number>`(count(*) FILTER (WHERE ${isRemoteJob}))::int`,
        latest: max(jobs.publishedAt),
      })
      .from(jobs)
      .leftJoin(jobProviderMappings, joinMapping)
      .where(isOpenJob())
      .groupBy(sql`1, 2, 3, 4, 5`),
    getActiveCountries(),
  ]);
  const codes = new Map(list.map(({ id, code }) => [id, code]));
  return rows.flatMap(({ countryId, sourceCountry, location, currency, latest, ...row }) => {
    const place = resolvePlace({ countryCode: (countryId && codes.get(countryId)) || sourceCountry, location, currency }, list);
    return place ? [{ ...row, latest: latest ?? new Date(), place }] : [];
  });
});

export type BrowseLink = { name: string; slug: string; total: number; latest: Date };

function collect(groups: PlaceGroup[], pick: (group: PlaceGroup) => { name: string; slug: string } | null | undefined, countOf: (group: PlaceGroup) => number) {
  const found = new Map<string, BrowseLink>();
  for (const group of groups) {
    const item = pick(group);
    const total = countOf(group);
    if (!item || !total) continue;
    const known = found.get(item.slug);
    found.set(item.slug, { name: item.name, slug: item.slug, total: total + (known?.total ?? 0), latest: known && known.latest > group.latest ? known.latest : group.latest });
  }
  return [...found.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

async function getCountryLinksBy(countOf: (group: PlaceGroup) => number) {
  const [groups, list] = await Promise.all([getPlaceGroups(), getActiveCountries()]);
  const byCode = new Map(list.map((country) => [country.code.toUpperCase(), country]));
  return collect(groups, ({ place }) => byCode.get(place.countryCode), countOf);
}
export const getCountryLinks = cache(() => getCountryLinksBy(({ total }) => total));
export const getRemoteCountryLinks = cache(() => getCountryLinksBy(({ remote }) => remote));

export async function getCityLinks(countryCode: string) {
  const groups = (await getPlaceGroups()).filter(({ place }) => place.countryCode === countryCode.toUpperCase());
  return collect(groups, ({ place }) => place.city, ({ total }) => total);
}

/** Every category that has open jobs, counted in one query. */
export const getCategoryLinks = cache(async (): Promise<BrowseLink[]> => {
  const categories = await getJobCategories();
  if (!categories.length) return [];
  const fields = Object.fromEntries(categories.flatMap((category, index) => {
    const matches = jobInCategory(category);
    return [
      [`total${index}`, sql<number>`(count(*) FILTER (WHERE ${matches}))::int`],
      [`latest${index}`, sql<string | null>`(max(${jobs.publishedAt}) FILTER (WHERE ${matches}))::text`],
    ];
  }));
  const [row] = await getDb().select(fields).from(jobs).where(isOpenJob()) as Record<string, number | string | null>[];
  return categories
    .map(({ name, slug }, index) => ({ name, slug, total: Number(row?.[`total${index}`] ?? 0), latest: new Date(row?.[`latest${index}`] ?? Date.now()) }))
    .filter(({ total }) => total > 0)
    .sort((a, b) => b.total - a.total);
});

export async function getCountryBySlug(slug: string) {
  return (await getActiveCountries()).find((country) => country.slug === slug) ?? null;
}

/** The category a job title belongs to, for a link to more jobs like it. */
export function getCategoryOfTitle(title: string) {
  return JOB_CATEGORIES.find(({ titlePattern }) => new RegExp(titlePattern.replace(/\\[mM]/g, "\\b"), "i").test(title)) ?? null;
}

export async function getCategoryFilter(slug: string) {
  const category = (await getJobCategories()).find((option) => option.slug === slug);
  return category ? { name: category.name, where: jobInCategory(category) } : null;
}

/** Matches the jobs in a country, or in one of its cities. */
export async function placeFilter(countryCode: string, citySlug?: string): Promise<SQL> {
  const keys = (await getPlaceGroups())
    .filter(({ place }) => place.countryCode === countryCode.toUpperCase() && (!citySlug || place.city?.slug === citySlug))
    .map(({ key }) => key);
  return keys.length ? inArray(placeKey, keys) : sql`false`;
}

export async function listJobs(where: SQL, page: number) {
  const db = getDb();
  const condition = and(isOpenJob(), where);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: jobs.id,
        slug: jobs.slug,
        title: jobs.title,
        location: jobs.location,
        employmentType: jobs.employmentType,
        workplaceType: jobs.workplaceType,
        salaryMin: jobs.salaryMin,
        salaryMax: jobs.salaryMax,
        salaryCurrency: jobs.salaryCurrency,
        logoUrl: jobs.logoUrl,
        createdAt: jobs.createdAt,
        companyName: sql<string | null>`COALESCE(NULLIF(btrim(${jobs.companyName}), ''), CASE WHEN ${jobs.providerId} IS NULL THEN ${companies.name} END)`,
        sourceProvider: sql<string | null>`${jobProviderMappings.rawPayload}->>'sourceProvider'`,
      })
      .from(jobs)
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(jobProviderMappings, joinMapping)
      .where(condition)
      .orderBy(desc(jobs.createdAt), jobs.id)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ value: count() }).from(jobs).leftJoin(jobProviderMappings, joinMapping).where(condition),
  ]);
  return { rows, total: total?.value ?? 0 };
}

export function readPage(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(page) && page > 0 && page <= 1000 ? page : 1;
}
