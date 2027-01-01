import type { DeliveryStatus } from "@/src/lib/db/schema";

/** Tells an applicant, in plain words, whether the employer has their application. */
export function describeDelivery({ status, inWorkspace, employer }: { status: DeliveryStatus | null; inWorkspace: boolean; employer: string }): { tone: "good" | "waiting" | "bad"; title: string; text: string } {
  if (inWorkspace) return { tone: "good", title: "The employer has it", text: `${employer} can read your application on Hireuo. Changes to your status show here.` };
  if (status === "delivered") return { tone: "good", title: "The employer has it", text: `We sent your application to ${employer}. They will contact you directly, by email or phone, if they want to talk.` };
  if (status === "failed") return { tone: "bad", title: "It hasn't reached the employer", text: `We couldn't pass your application on to ${employer}. Our team has been told. You don't need to send it again.` };
  return { tone: "waiting", title: "On its way to the employer", text: `We are sending your application to ${employer}. If their system is busy we keep trying, so this can take a while.` };
}
