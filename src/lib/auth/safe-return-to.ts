const FIXED_DESTINATIONS = new Set([
  "/admin",
  "/start",
  "/applicant",
  "/candidate-onboarding",
  "/recruiter",
  "/recruiter/dashboard",
  "/candidate/dashboard",
  "/candidate/applications",
  "/candidate/profile",
  "/candidate/jobs",
  "/candidate/interviews",
  "/candidate/assessments",
  "/candidate/saved-jobs",
  "/candidate/notifications",
  "/candidate/messages",
  "/candidate/verification",
  "/recruiter/verification",
  "/recruiter/messages",
  "/jobs",
]);

const JOB_DESTINATION = /^\/jobs\/[A-Za-z0-9-]+(?:\/apply|\?apply=1)?$/;

function isAllowedDestination(value: string) {
  return FIXED_DESTINATIONS.has(value) || JOB_DESTINATION.test(value);
}

export function getSafeAuthReturnTo(
  value: unknown,
  fallback = "/start",
): string {
  if (typeof value !== "string" || value.length > 500) return fallback;
  if (value === "/portal-selection" || value === "/start") return "/start";
  if (isAllowedDestination(value)) {
    return value;
  }

  const applicantMatch = /^\/applicant\?next=(.+)$/.exec(value);
  if (applicantMatch) {
    try {
      const nested = decodeURIComponent(applicantMatch[1]);
      if (nested !== "/applicant" && isAllowedDestination(nested)) {
        return `/applicant?next=${encodeURIComponent(nested)}`;
      }
    } catch {
      return fallback;
    }
  }

  return fallback;
}
