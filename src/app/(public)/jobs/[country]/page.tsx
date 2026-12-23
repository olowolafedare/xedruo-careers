import { notFound } from "next/navigation";
import { and, count, desc, eq, gt, ilike, sql } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { 
  jobs, 
  companies, 
  countries, 
  states, 
  cities, 
  industries, 
  professions,
  jobCategoryAssignments,
  jobCategories,
  jobIndustryAssignments,
  jobProfessionAssignments
} from "@/src/lib/db/schema";
import { formatEmploymentType, formatJobLocation, formatWorkplaceType } from "@/src/lib/hireuo-jobs";
import { getCountryKeywordTargets } from "@/src/lib/seo/country-keywords";
import Link from "next/link";
import { BriefcaseBusiness, MapPin, Building2, ArrowRight, Briefcase } from "lucide-react";

interface CountryPageProps {
  params: Promise<{ country: string }>;
  searchParams: Promise<{ page?: string; industry?: string; type?: string }>;
}

async function getCountryData(countrySlug: string) {
  const db = getDb();
  
  const [country] = await db
    .select()
    .from(countries)
    .where(eq(countries.slug, countrySlug))
    .limit(1);
  
  if (!country) return null;
  
  const statesList = await db
    .select()
    .from(states)
    .where(and(eq(states.countryId, country.id), eq(states.isActive, true)))
    .orderBy(states.displayOrder);
  
  const industriesList = await db
    .select({
      industry: industries,
      count: count(jobs.id),
    })
    .from(jobs)
    .innerJoin(jobIndustryAssignments, eq(jobs.id, jobIndustryAssignments.jobId))
    .innerJoin(industries, eq(jobIndustryAssignments.industryId, industries.id))
    .where(and(
      eq(jobs.status, "published"),
      eq(jobs.countryId, country.id),
      gt(jobs.expiresAt, new Date()),
      eq(industries.isActive, true)
    ))
    .groupBy(industries.id)
    .orderBy(desc(count(jobs.id)))
    .limit(10);
  
  const totalJobs = await db
    .select({ count: count() })
    .from(jobs)
    .where(and(
      eq(jobs.status, "published"),
      eq(jobs.countryId, country.id),
      gt(jobs.expiresAt, new Date())
    ));
  
  return {
    country,
    states: statesList,
    industries: industriesList.map(i => ({ ...i.industry, jobCount: i.count })),
    totalJobs: totalJobs[0]?.count || 0,
  };
}

async function getCountryJobs(
  countryId: string,
  params: { page: number; pageSize: number; industry?: string; type?: string }
) {
  const db = getDb();
  const { page, pageSize, industry, type } = params;
  const offset = (page - 1) * pageSize;
  
  const conditions = [
    eq(jobs.status, "published"),
    eq(jobs.countryId, countryId),
    gt(jobs.expiresAt, new Date()),
  ];
  
  if (industry) {
    conditions.push(
      sql`${jobs.id} IN (
        SELECT jia.job_id FROM hireuo_job_industry_assignments jia
        INNER JOIN hireuo_industries i ON jia.industry_id = i.id
        WHERE i.slug = ${industry}
      )`
    );
  }
  
  if (type === "Remote" || type === "remote") {
    conditions.push(eq(jobs.workplaceType, "remote"));
  } else if (type) {
    conditions.push(eq(jobs.employmentType, type as any));
  }
  
  const [totalResult, jobRows] = await Promise.all([
    db.select({ count: count() }).from(jobs).where(and(...conditions)),
    db
      .select({
        id: jobs.id,
        slug: jobs.slug,
        title: jobs.title,
        description: jobs.description,
        location: jobs.location,
        employmentType: jobs.employmentType,
        workplaceType: jobs.workplaceType,
        createdAt: jobs.createdAt,
        companyName: companies.name,
        cityName: cities.name,
        stateName: states.name,
      })
      .from(jobs)
      .innerJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(cities, eq(jobs.cityId, cities.id))
      .leftJoin(states, eq(jobs.stateId, states.id))
      .where(and(...conditions))
      .orderBy(desc(jobs.createdAt))
      .limit(pageSize)
      .offset(offset),
  ]);
  
  return {
    jobs: jobRows.map(job => ({
      ...job,
      city: job.cityName || job.location,
      state: job.stateName,
      country: null,
    })),
    total: totalResult[0]?.count || 0,
  };
}

export const metadata = async ({ params, searchParams }: CountryPageProps) => {
  const { country } = await params;
  const countryData = await getCountryData(country);

  if (!countryData) return { title: "Not Found", robots: { index: false, follow: true } };

  const search = await searchParams;
  const page = Math.max(1, parseInt(search.page || "1"));
  const targets = getCountryKeywordTargets(countryData.country.code, countryData.country.name);
  const canonicalUrl = page > 1
    ? `https://hireuo.xedruo.com/jobs/${country}?page=${page}`
    : `https://hireuo.xedruo.com/jobs/${country}`;
  const title = `${targets.primary} | Hireuo`.slice(0, 60);

  return {
    title,
    description: countryData.totalJobs > 0
      ? `${targets.description} Browse ${countryData.totalJobs} current listings on Hireuo.`.slice(0, 160)
      : `Explore Hireuo's ${countryData.country.name} job market. New verified opportunities will appear here as employers publish roles.`.slice(0, 160),
    robots: { index: countryData.totalJobs > 0, follow: true },
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description: targets.description,
    },
  };
};

export default async function CountryJobsPage({ params, searchParams }: CountryPageProps) {
  const { country } = await params;
  const search = await searchParams;
  const page = Math.max(1, parseInt(search.page || "1"));
  const pageSize = 20;
  const industry = search.industry;
  const type = search.type;
  
  const countryData = await getCountryData(country);
  
  if (!countryData) {
    notFound();
  }
  
  const { jobs: jobList, total } = await getCountryJobs(countryData.country.id, {
    page,
    pageSize,
    industry,
    type,
  });
  
  const totalPages = Math.ceil(total / pageSize);
  
  return (
    <main className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-[#1746D1] text-base font-black text-white">x</span>
            <span className="text-lg font-black tracking-tight text-[#0B1B3D]">xedruo <span className="font-semibold text-[#1746D1]">career</span></span>
          </Link>
        </div>
      </header>
      
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
        <div className="mb-8">
          <Link href="/jobs" className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] transition hover:text-[#1746D1] mb-4">
            <ArrowRight size={16} className="rotate-180" /> All countries
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#0B1B3D] sm:text-4xl">
            Jobs in {countryData.country.name}
          </h1>
          <p className="mt-2.5 text-base text-[#64748B]">
            {countryData.totalJobs} open role{countryData.totalJobs !== 1 ? "s" : ""} across {countryData.states.length} region{countryData.states.length !== 1 ? "s" : ""}
          </p>
        </div>
        
        <div className="grid gap-6 lg:grid-cols-4">
          <aside className="lg:col-span-1 space-y-6">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="font-bold text-[#0B1B3D]">Filter by</h2>
              
              <form action={"/jobs/" + country} className="mt-4 space-y-5">
                <div>
                  <label className="block text-sm font-medium text-[#0B1B3D] mb-2">Industry</label>
                  <select name="industry" className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100">
                    <option value="">All industries</option>
                    {countryData.industries.map(ind => (
                      <option key={ind.id} value={ind.slug} selected={industry === ind.slug}>
                        {ind.name} ({ind.jobCount})
                      </option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-[#0B1B3D] mb-2">Job Type</label>
                  <select name="type" className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100">
                    <option value="">All types</option>
                    <option value="full_time" selected={type === "full_time"}>Full-time</option>
                    <option value="part_time" selected={type === "part_time"}>Part-time</option>
                    <option value="contract" selected={type === "contract"}>Contract</option>
                    <option value="internship" selected={type === "internship"}>Internship</option>
                    <option value="Remote" selected={type === "Remote" || type === "remote"}>Remote</option>
                  </select>
                </div>
                
                <button className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] active:scale-[0.99]">
                  Apply filters
                </button>
                
                {(industry || type) && (
                  <a href={"/jobs/" + country} className="block text-center text-xs font-bold text-[#1746D1] transition hover:underline">
                    Clear all filters
                  </a>
                )}
              </form>
            </div>
            
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="font-bold text-[#0B1B3D]">Cities</h2>
              <ul className="mt-3 space-y-2">
                {countryData.states.map(state => (
                  <li key={state.id}>
                    <Link 
                      href={`/jobs/${country}/${state.slug}`}
                      className="block rounded-xl px-3 py-2 text-sm text-[#475569] transition hover:bg-blue-50 hover:text-[#1746D1]"
                    >
                      {state.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="font-bold text-[#0B1B3D]">Remote jobs</h2>
              <p className="mt-2 text-sm text-[#64748B]">
                Looking for remote work in {countryData.country.name}?
              </p>
              <Link 
                href={`/jobs/remote/${country}`}
                className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 text-sm font-bold text-[#1746D1] transition hover:bg-blue-100"
              >
                View remote jobs
              </Link>
            </div>
          </aside>
          
          <div className="lg:col-span-3">
            {(industry || type) && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {industry && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1746D1]">
                    Industry: {countryData.industries.find(i => i.slug === industry)?.name}
                    <a href={"/jobs/" + country} className="hover:underline">×</a>
                  </span>
                )}
                {type && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1746D1]">
                    Type: {type}
                    <a href={"/jobs/" + country} className="hover:underline">×</a>
                  </span>
                )}
              </div>
            )}
            
            {jobList.length ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-[#475569]">
                    {total} open role{total !== 1 ? "s" : ""}
                  </p>
                </div>
                <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                  {jobList.map(job => (
                    <Link
                      key={job.id}
                      href={`/jobs/${job.slug}`}
                      className="flex h-full flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-5"
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#EAF1FF] text-base font-extrabold text-[#1746D1]">
                          {job.companyName.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                            {job.companyName}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] font-medium text-[#94A3B8]">
                            {formatJobLocation({ location: job.location, city: job.city, state: job.state, country: countryData.country.name, workplace_type: job.workplaceType })}
                          </p>
                        </div>
                        <span className="ml-auto shrink-0 rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1746D1]">
                          {formatEmploymentType(job.employmentType)}
                        </span>
                      </div>
                      <h2 className="mt-3.5 text-base font-bold leading-6 text-[#0B1B3D]">
                        {job.title}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-6 text-[#475569]">
                        {job.description}
                      </p>
                      <p className="mt-auto pt-3.5 text-[11px] font-medium text-[#94A3B8]">
                        {job.workplaceType ? `${formatWorkplaceType(job.workplaceType)} · ` : ""}
                        Posted {new Date(job.createdAt).toLocaleDateString("en", { dateStyle: "medium" })}
                      </p>
                    </Link>
                  ))}
                </div>
                
                {totalPages > 1 && (
                  <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
                    {page > 1 && (
                      <a 
                        href={`/jobs/${country}?page=${page - 1}${industry ? `&industry=${industry}` : ""}${type ? `&type=${type}` : ""}`}
                        className="h-10 w-10 flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#475569] transition hover:border-[#1746D1] hover:text-[#1746D1]"
                      >
                        Previous
                      </a>
                    )}
                    <span className="h-10 px-4 text-sm font-semibold text-[#475569]">
                      Page {page} of {totalPages}
                    </span>
                    {page < totalPages && (
                      <a 
                        href={`/jobs/${country}?page=${page + 1}${industry ? `&industry=${industry}` : ""}${type ? `&type=${type}` : ""}`}
                        className="h-10 w-10 flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#475569] transition hover:border-[#1746D1] hover:text-[#1746D1]"
                      >
                        Next
                      </a>
                    )}
                  </nav>
                )}
              </>
            ) : (
              <section className="rounded-2xl border border-dashed border-[#CFDDF4] bg-white px-6 py-16 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#EAF1FF] text-[#1746D1]">
                  <Briefcase size={24} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-[#0B1B3D]">
                  No matching roles found
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#64748B]">
                  Try a different filter or check back soon for new opportunities.
                </p>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}