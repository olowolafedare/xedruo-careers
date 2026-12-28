import { requireRecruiter } from "../../_lib/context";
import { JobComposer, type JobDraft } from "@/src/components/recruiter/job-composer";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { jobs } from "@/src/lib/db/schema";
import { UNTITLED_JOB } from "@/src/features/jobs/schemas/job-schema";
import { isXedrionEnabled } from "@/src/plugins/xedrion/config";
import { getJobCategories, getJobCategoryId } from "@/src/lib/job-categories-store";

async function getDraft(id: string, companyId: string) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const [job] = await getDb()
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.companyId, companyId), eq(jobs.status, "draft")))
    .limit(1);
  if (!job) return null;

  const draft: JobDraft = {
    id: job.id,
    title: job.title === UNTITLED_JOB ? "" : job.title,
    description: job.description,
    responsibilities: job.responsibilities ?? "",
    requirements: job.requirements ?? "",
    location: job.location ?? "",
    employmentType: job.employmentType,
    workplaceType: job.workplaceType,
    experienceLevel: job.experienceLevel ?? "",
    openings: job.openings,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency ?? "",
    applicationDeadline: job.applicationDeadline?.toISOString().slice(0, 10) ?? "",
    categoryId: await getJobCategoryId(job.id),
  };
  return { draft, version: `${job.id}:${job.updatedAt.getTime()}` };
}

export default async function NewRecruiterJobPage({
  searchParams,
}: {
  searchParams: Promise<{ draft?: string | string[] }>;
}) {
  const [{ draft: draftId }, { company, membership }] = await Promise.all([
    searchParams,
    requireRecruiter(),
  ]);
  if (!["owner", "admin", "hr_manager", "recruiter"].includes(membership.role))
    redirect("/recruiter/jobs");

  const [saved, categories] = await Promise.all([
    typeof draftId === "string" ? getDraft(draftId, company.id) : null,
    getJobCategories(),
  ]);
  // The draft was posted, closed or removed since the link was made.
  if (draftId && !saved) redirect("/recruiter/jobs");

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">
          {saved ? "CONTINUE YOUR DRAFT" : "CREATE AN OPENING"}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">Post a job</h1>
        <p className="mt-1.5 text-sm leading-6 text-[#64748B]">
          Share the role, work arrangement, and responsibilities with candidates
        </p>
      </header>
      <JobComposer
        key={saved?.version ?? "new"}
        companyId={company.id}
        aiEnabled={isXedrionEnabled()}
        categories={categories}
        draft={saved?.draft}
      />
    </div>
  );
}
