import JobDetailPage from "@/src/features/jobs/components/job-detail-page";
import { getDb } from "@/src/lib/db";
import { jobs } from "@/src/lib/db/schema";
import { and, eq, isNull, gt, or } from "drizzle-orm";

export const instant = false;

export const metadata = async ({ params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params;
  const db = getDb();
  const [job] = await db
    .select({ id: jobs.id, slug: jobs.slug, title: jobs.title })
    .from(jobs)
    .where(and(eq(jobs.slug, slug), eq(jobs.status, "published"), or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date()))))
    .limit(1);

  if (!job) {
    return { title: "Job not found | Xedruo Career" };
  }

  return {
    title: `${job.title} | Xedruo Career`,
    alternates: {
      canonical: `https://hireuo.xedruo.com/jobs/${job.slug}`,
    },
  };
};

export default function PublicJobDetailPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ apply?: string }>;
}) {
  return (
    <main className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D] overflow-x-hidden">
      <JobDetailPage {...props} />
    </main>
  );
}
