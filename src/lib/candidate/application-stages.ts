/** The road from applying to an offer. Every open application is at one of these stops. */
export const APPLICATION_STAGES = [
  { label: "Applied", statuses: ["submitted"] },
  { label: "In review", statuses: ["under_review", "shortlisted", "assessment"] },
  { label: "Interview", statuses: ["interview"] },
  { label: "Offer", statuses: ["offered", "hired"] },
];

/** Where an application is on that road, or -1 when it has ended without an offer. */
export function getStageIndex(status: string) {
  return APPLICATION_STAGES.findIndex(({ statuses }) => statuses.includes(status));
}

const statuses: Record<string, { label: string; next: string }> = {
  submitted: { label: "Applied", next: "Your application is with the employer" },
  under_review: { label: "In review", next: "The employer is reading your application" },
  shortlisted: { label: "Shortlisted", next: "You are on the employer's shortlist" },
  assessment: { label: "Assessment", next: "The employer wants to test your skills. Look for instructions in Messages" },
  interview: { label: "Interview", next: "The employer wants to meet you. Check Interviews for the time" },
  offered: { label: "Offer received", next: "You have an offer. Look for the details in Messages" },
  hired: { label: "Hired", next: "You got the job" },
  rejected: { label: "Not selected", next: "The employer chose someone else" },
  withdrawn: { label: "Withdrawn", next: "You took back this application" },
};

export function describeStatus(status: string) {
  return statuses[status] ?? { label: status.replaceAll("_", " "), next: "" };
}
