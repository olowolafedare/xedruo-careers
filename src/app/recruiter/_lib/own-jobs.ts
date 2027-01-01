import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { jobs } from "@/src/lib/db/schema";

/**
 * The jobs a company posted itself. Imported jobs are stored under one shared company, and
 * that company's recruiters must never see who applied to another employer's job.
 */
export const isOwnJob = (companyId: string) => and(eq(jobs.companyId, companyId), isNull(jobs.providerId))!;
