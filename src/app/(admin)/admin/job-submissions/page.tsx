import { connection } from "next/server";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { Metadata } from "next";
import JobSubmissionsClient from "./job-submissions-client";

export const metadata: Metadata = {
  title: "Job Submissions | Xedruo Career Admin",
};

export default async function JobSubmissionsPage() {
  await connection();
  await requireStaff();

  return <JobSubmissionsClient />;
}