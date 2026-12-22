import { notFound } from "next/navigation";
import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { 
  jobs, 
  companies, 
  professions, 
  industries,
  countries,
  jobProfessionAssignments,
  jobIndustryAssignments
} from "@/src/lib/db/schema";
import { formatEmploymentType, formatJobLocation, formatWorkplaceType } from "@/src/lib/hireuo-jobs";
import Link from "next/link";
import { BriefcaseBusiness, MapPin, ArrowRight, Briefcase, User } from "lucide-react";

interface ProfessionPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; country?: string; city?: string; type?: string }>;
}

async function getProfessionData(slug: string) {
  const db = getDb();
  
  const [profession] = await db
    .select({
      profession: professions,
      industry: industries,
    })
    .from(professions)
    .leftJoin(industries, eq(professions.industryId, industries.id))
    .where(and(eq(professions.slug, slug), eq(professions.isActive, true)))
    .limit(1);
  
  if (!profession) return null;
  
  const industriesList = await db
    .select({
      industry: industries,
      count: count(jobs.id),
    })
    .from(jobs)
    .innerJoin(jobProfessionAssignments, eq(jobs.id, jobProfessionAssignments.jobId))
    .innerJoin(jobIndustryAssignments, eq(jobs.id, jobIndustryAssignments.jobId))
    .innerJoin(industries, eq(jobIndustryAssignments.industryId, industries.id))
    .where(and(
      eq(jobs.status, "published"),
      eq(jobProfessionAssignments.professionId, profession.profession.id),
      gt(jobs.expiresAt, new Date()),
      eq(industries.isActive, true)
    ))
    .groupBy(industries.id)
    .orderBy(desc(count(jobs.id)))
    .limit(5);
  
  const countriesList = await db
    .select({
      country: countries,
      count: count(jobs.id),
    })
    .from(jobs)
    .innerJoin(jobProfessionAssignments, eq(jobs.id, jobProfessionAssignments.jobId))
    .innerJoin(countries, eq(jobs.countryId, countries.id))
    .where(and(
      eq(jobs.status, "published"),
      eq(jobProfessionAssignments.professionId, profession.profession.id),
      gt(jobs.expiresAt, new Date()),
      eq(countries.isActive, true)
    ))
    .groupBy(countries.id)
    .orderBy(desc(count(jobs.id)));
  
  const totalJobs = await db
    .select({ count: count() })
    .from(jobs)
    .innerJoin(jobProfessionAssignments, eq(jobs.id, jobProfessionAssignments.jobId))
    .where(and(
      eq(jobs.status, "published"),
      eq(jobProfessionAssignments.professionId, profession.profession.id),
      gt(jobs.expiresAt, new Date())
    ));
  
  return {
    profession: profession.profession,
    industry: profession.industry,
    industries: industriesList.map(i => ({ ...i.industry, jobCount: i.count })),
    countries: countriesList.map(c => ({ ...c.country, jobCount: c.count })),
    totalJobs: totalJobs[0]?.count || 0,
  };
}

async function getProfessionJobs(
  professionId: string,
  params: { page: number; pageSize: number; country?: string; city?: string; type?: string }
) {
  const db = getDb();
  const { page, pageSize, country, city, type } = params;
  const offset = (page - 1) * pageSize;
  
  const conditions = [
    eq(jobs.status, "published"),
    sql`${jobs.id} IN (
      SELECT jpa.job_id FROM hireuo_job_profession_assignments jpa
      WHERE jpa.profession_id = ${professionId}
    )`,
    gt(jobs.expiresAt, new Date()),
  ];
  
  if (country) {
    conditions.push(eq(jobs.countryId, country));
  }
  
  if (city) {
    conditions.push(eq(jobs.cityId, city));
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
        cityName: sql<string>`c.name`.as("city_name"),
        stateName: sql<string>`s.name`.as("state_name"),
        countryName: sql<string>`co.name`.as("country_name"),
        countrySlug: sql<string>`co.slug`.as("country_slug"),
      })
      .from(jobs)
      .innerJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(sql`hireuo_cities c`, sql`${jobs.cityId} = c.id`)
      .leftJoin(sql`hireuo_states s`, sql`${jobs.stateId} = s.id`)
      .leftJoin(sql`hireuo_countries co`, sql`${jobs.countryId} = co.id`)
      .where(and(...conditions))
      .orderBy(desc(jobs.createdAt))
      .limit(pageSize)
      .offset(offset),
  ]);
  
  return {
    jobs: jobRows,
    total: totalResult[0]?.count || 0,
  };
}

export const metadata = async ({ params, searchParams }: ProfessionPageProps) => {
  const { slug } = await params;
  const professionData = await getProfessionData(slug);
  
  if (!professionData) {
    return { title: "Not Found" };
  }
  
  const search = await searchParams;
  const page = Math.max(1, parseInt(search.page || "1"));
  const canonicalUrl = page > 1
    ? `https://hireuo.xedruo.com/jobs/profession/${slug}?page=${page}`
    : `https://hireuo.xedruo.com/jobs/profession/${slug}`;
  
  return {
    title: `${professionData.profession.name} Jobs | Hireuo`,
    description: `Find ${professionData.totalJobs} ${professionData.profession.name.toLowerCase()} job opportunities. Browse by industry, location, or job type.`,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${professionData.profession.name} Jobs | Hireuo`,
      description: `Find ${professionData.totalJobs} ${professionData.profession.name.toLowerCase()} job opportunities.`,
    },
  };
}

export default async function ProfessionJobsPage({ params, searchParams }: ProfessionPageProps) {
  const { slug } = await params;
  const search = await searchParams;
  const page = Math.max(1, parseInt(search.page || "1"));
  const pageSize = 20;
  const country = search.country;
  const city = search.city;
  const type = search.type;
  
  const professionData = await getProfessionData(slug);
  
  if (!professionData) {
    notFound();
  }
  
  const { jobs: jobList, total } = await getProfessionJobs(professionData.profession.id, {
    page,
    pageSize,
    country,
    city,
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
          <nav className="flex items-center gap-2 text-sm text-[#64748B] mb-4" aria-label="Breadcrumb">
            <Link href="/jobs" className="transition hover:text-[#1746D1]">All jobs</Link>
            {professionData.industry && (
              <>
                <span className="text-[#94A3B8]">/</span>
                <Link href={`/jobs/industry/${professionData.industry.slug}`} className="transition hover:text-[#1746D1]">{professionData.industry.name}</Link>
              </>
            )}
            <span className="text-[#94A3B8]">/</span>
            <span className="font-semibold text-[#0B1B3D]">{professionData.profession.name}</span>
          </nav>
          
          <div className="flex items-center gap-2 mb-2">
            <span className="grid size-8 place-items-center rounded-lg bg-orange-100 text-orange-700">
              <User size={16} aria-hidden="true" />
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#0B1B3D] sm:text-4xl">
              {professionData.profession.name} Jobs
            </h1>
          </div>
          <p className="mt-2.5 text-base text-[#64748B]">
            {professionData.totalJobs} open role{professionData.totalJobs !== 1 ? "s" : ""} across {professionData.countries.length} countries
            {professionData.industry && (
              <> in {professionData.industry.name.toLowerCase()}</>
            )}
          </p>
        </div>
        
        <div className="grid gap-6 lg:grid-cols-4">
          <aside className="lg:col-span-1 space-y-6">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="font-bold text-[#0B1B3D]">Filter by</h2>
              
              <form action={"/jobs/profession/" + slug} className="mt-4 space-y-5">
                <div>
                  <label className="block text-sm font-medium text-[#0B1B3D] mb-2">Country</label>
                  <select name="country" className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100">
                    <option value="">All countries</option>
                    {professionData.countries.map(c => (
                      <option key={c.id} value={c.id} selected={country === c.id}>
                        {c.name} ({c.jobCount})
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
                
                {(country || type) && (
                  <a href={"/jobs/profession/" + slug} className="block text-center text-xs font-bold text-[#1746D1] transition hover:underline">
                    Clear all filters
                  </a>
                )}
              </form>
            </div>
            
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="font-bold text-[#0B1B3D]">Related Industries</h2>
              <ul className="mt-3 space-y-2">
                {professionData.industries.map(ind => (
                  <li key={ind.id}>
                    <Link 
                      href={`/jobs/industry/${ind.slug}`}
                      className="block rounded-xl px-3 py-2 text-sm text-[#475569] transition hover:bg-blue-50 hover:text-[#1746D1]"
                    >
                      {ind.name} ({ind.jobCount})
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="font-bold text-[#0B1B3D]">Top Countries</h2>
              <ul className="mt-3 space-y-2">
                {professionData.countries.slice(0, 8).map(c => (
                  <li key={c.id}>
                    <Link 
                      href={`/jobs/profession/${slug}?country=${c.id}`}
                      className="block rounded-xl px-3 py-2 text-sm text-[#475569] transition hover:bg-blue-50 hover:text-[#1746D1]"
                    >
                      {c.name} ({c.jobCount})
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
          
          <div className="lg:col-span-3">
            {(country || type) && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {country && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1746D1]">
                    Country: {professionData.countries.find(c => c.id === country)?.name}
                    <a href={"/jobs/profession/" + slug} className="hover:underline">×</a>
                  </span>
                )}
                {type && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1746D1]">
                    Type: {type}
                    <a href={"/jobs/profession/" + slug} className="hover:underline">×</a>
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
                            {formatJobLocation({ 
                              location: job.location, 
                              city: job.cityName, 
                              state: job.stateName, 
                              country: job.countryName,
                              workplace_type: job.workplaceType 
                            })}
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
                        href={`/jobs/profession/${slug}?page=${page - 1}${country ? `&country=${country}` : ""}${type ? `&type=${type}` : ""}`}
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
                        href={`/jobs/profession/${slug}?page=${page + 1}${country ? `&country=${country}` : ""}${type ? `&type=${type}` : ""}`}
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
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-orange-100 text-orange-700">
                  <User size={24} aria-hidden="true" />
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