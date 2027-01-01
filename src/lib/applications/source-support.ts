import type { DeliveryChannel } from "@/src/lib/db/schema";

export const channelNames: Record<DeliveryChannel, string> = {
  greenhouse: "Their Greenhouse",
  lever: "Their Lever",
  webhook: "Their own system",
  email: "Their email",
};

/** What each place jobs come from allows. Checked against each provider's own documents in January 2027. */
export const sourceSupport: { name: string; tone: "good" | "warning" | "bad"; answer: string; detail: string }[] = [
  { name: "Employers on Hireuo", tone: "good", answer: "Yes", detail: "The employer reads applications in their workspace. They can also connect Greenhouse, Lever or their own system to get a copy there." },
  { name: "Job submissions", tone: "warning", answer: "With an email", detail: "When the company has nobody on Hireuo, applications go to the application email in the submission. Email must be set up first." },
  { name: "Headcount Labs", tone: "warning", answer: "Employer by employer", detail: "The feed only lists jobs, with a link to the employer's page. It has no way to send an application. Jobs on a Greenhouse or Lever board open up here once that employer connects the board and you approve it under Delivery." },
  { name: "WhatJobs", tone: "bad", answer: "No", detail: "Its publisher terms pay for clicks to its own adverts and require its links to be kept as they are. It has no way to send an application." },
  { name: "Jobberman", tone: "bad", answer: "No", detail: "The code for this feed has no key, is not run by any timer, and was written for an address we could not find public documents for. It would need an agreement with Jobberman." },
];
