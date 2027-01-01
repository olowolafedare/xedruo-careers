/** Whether a job can be applied for. Used on the job page, the form and when an application is sent. */
export type JobState = "open" | "closed" | "paused" | "hidden";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A deadline is picked as a day, so the whole of that day still counts. */
export function getDeadlineEnd(deadline: Date) {
  return deadline.getTime() % DAY_MS === 0 ? new Date(deadline.getTime() + DAY_MS) : deadline;
}

export function getJobState(
  job: { status: string; publishedAt: Date | null; expiresAt: Date | null; applicationDeadline: Date | null },
  now = new Date(),
): JobState {
  // Jobs that were never live, or that staff took down, are not shown to anyone.
  if (!["published", "paused", "closed"].includes(job.status)) return "hidden";
  if (job.status !== "published" && !job.publishedAt) return "hidden";
  if (job.status === "paused") return "paused";
  if (job.status === "closed") return "closed";
  if (job.expiresAt && job.expiresAt <= now) return "closed";
  if (job.applicationDeadline && getDeadlineEnd(job.applicationDeadline) <= now) return "closed";
  return "open";
}
