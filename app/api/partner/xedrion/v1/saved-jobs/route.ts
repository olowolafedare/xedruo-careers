import { listSavedJobs, saveJob, unsaveJob } from "@/src/plugins/xedrion/partner/handlers";

// Xedrion AI partner API: the signed-in person's saved jobs.
export const GET = listSavedJobs;
export const POST = saveJob;
export const DELETE = unsaveJob;
