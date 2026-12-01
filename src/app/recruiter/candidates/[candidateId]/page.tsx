import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Metadata } from "next";

import { requireRecruiter } from "../../_lib/context";
import CandidateProfileClient from "./candidate-profile-client";

export const metadata: Metadata = {
  title: "Candidate Profile | Recruiter",
};

export default async function RecruiterCandidateProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ candidateId: string }>;
  searchParams: Promise<{ applicationId?: string; returnTo?: string }>;
}) {
  const { candidateId } = await params;
  const { applicationId, returnTo } = await searchParams;
  const { company, membership } = await requireRecruiter();

  const backUrl = returnTo && returnTo.startsWith("/recruiter") && !returnTo.startsWith("//")
    ? returnTo
    : "/recruiter/applicants";

  return (
    <div className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D]">
      <CandidateProfileClient
        candidateId={candidateId}
        applicationId={applicationId}
        backUrl={backUrl}
        companyId={company.id}
        userRole={membership.role}
      />
    </div>
  );
}