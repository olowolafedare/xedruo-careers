import "server-only";

import { eq } from "drizzle-orm";

import { getVerifiedCompanyIds } from "../badges/store";
import { getDb } from "../db";
import { companies } from "../db/schema";
import { getActiveHold } from "./holds";
import { getSiteSettings } from "./settings";

/**
 * What happens when an employer publishes a job: it goes live, it waits for staff,
 * or it is refused because staff took the job down or stopped the company.
 */
export async function checkJobPublishing(
  jobId: string,
  companyId: string,
): Promise<{ error: string; status?: undefined } | { status: "published" | "pending_review"; error?: undefined }> {
  const [hold, [company], settings] = await Promise.all([
    getActiveHold("job", jobId),
    getDb().select({ status: companies.verificationStatus }).from(companies).where(eq(companies.id, companyId)).limit(1),
    getSiteSettings(),
  ]);
  if (hold) return { error: `Xedruo took this job down: ${hold.reason}` };
  if (company?.status === "suspended") return { error: "Your company is suspended, so it can't publish jobs. Contact Xedruo support." };
  if (company?.status === "rejected") return { error: "Your company was not approved, so it can't publish jobs. Contact Xedruo support." };

  const { review } = settings.jobs;
  const needsReview = review === "all" || (review === "unverified" && !(await getVerifiedCompanyIds([companyId])).has(companyId));
  return { status: needsReview ? "pending_review" : "published" };
}
