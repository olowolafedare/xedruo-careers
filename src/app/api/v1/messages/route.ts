import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, or } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import {
  applications,
  candidateProfiles,
  companyMemberships,
  jobs,
  messages,
  accounts,
  recruiterProfiles,
} from "@/src/lib/db/schema";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { getVerifiedAccountIds } from "@/src/lib/badges/store";
import { createProfilePictureUrl } from "@/src/lib/storage/r2";

async function resolveNames(db: ReturnType<typeof getDb>, accountIds: string[]): Promise<Map<string, string | null>> {
  if (accountIds.length === 0) return new Map();
  const [candidateNames, recruiterNames] = await Promise.all([
    db
      .select({ accountId: candidateProfiles.accountId, fullName: candidateProfiles.fullName })
      .from(candidateProfiles)
      .where(or(...accountIds.map((id) => eq(candidateProfiles.accountId, id)))),
    db
      .select({ accountId: recruiterProfiles.accountId, fullName: recruiterProfiles.fullName })
      .from(recruiterProfiles)
      .where(or(...accountIds.map((id) => eq(recruiterProfiles.accountId, id)))),
  ]);

  const nameMap = new Map<string, string | null>();
  for (const c of candidateNames) nameMap.set(c.accountId, c.fullName);
  for (const r of recruiterNames) nameMap.set(r.accountId, r.fullName);
  return nameMap;
}

export const GET = withCentralAuthErrors(async function GET(request: NextRequest) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const audience = searchParams.get("audience") || "candidate";

    const db = getDb();

    if (audience === "candidate") {
      // Candidate view: get messages for their applications
      const candidateApplications = await db
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.candidateAccountId, auth.account.id));

      const applicationIds = candidateApplications.map((a) => a.id);

      if (applicationIds.length === 0) {
        return NextResponse.json({ messages: [], contacts: [] });
      }

      const messageRows = await db
        .select({
          id: messages.id,
          applicationId: messages.applicationId,
          senderAccountId: messages.senderAccountId,
          recipientAccountId: messages.recipientAccountId,
          body: messages.body,
          createdAt: messages.createdAt,
          jobTitle: jobs.title,
          candidateAccountId: applications.candidateAccountId,
          senderEmail: accounts.email,
          senderProfilePictureKey: candidateProfiles.profilePictureKey,
        })
        .from(messages)
        .innerJoin(applications, eq(messages.applicationId, applications.id))
        .innerJoin(jobs, eq(applications.jobId, jobs.id))
        .leftJoin(accounts, eq(messages.senderAccountId, accounts.id))
        .leftJoin(candidateProfiles, eq(messages.senderAccountId, candidateProfiles.accountId))
        .where(and(eq(applications.candidateAccountId, auth.account.id), or(...applicationIds.map((id) => eq(messages.applicationId, id)))))
        .orderBy(desc(messages.createdAt));

      const senderAccountIds = [...new Set(messageRows.map((m) => m.senderAccountId))];
      const nameMap = await resolveNames(db, senderAccountIds);

      const senderPictureUrls = new Map<string, string | null>();
      for (const row of messageRows) {
        if (row.senderProfilePictureKey && !senderPictureUrls.has(row.senderAccountId)) {
          try {
            const url = await createProfilePictureUrl(row.senderProfilePictureKey);
            senderPictureUrls.set(row.senderAccountId, url);
          } catch {
            senderPictureUrls.set(row.senderAccountId, null);
          }
        }
      }


      const contactMap = new Map<string, { applicationId: string; jobTitle: string; accountId: string; name: string | null; email: string | null }>();
      for (const msg of messageRows) {
        const key = `${msg.applicationId}:${msg.senderAccountId === auth.account.id ? msg.recipientAccountId : msg.senderAccountId}`;
        const counterpartId = msg.senderAccountId === auth.account.id ? msg.recipientAccountId : msg.senderAccountId;
        if (!contactMap.has(key)) {
          const [counterpart] = await db
            .select({ email: accounts.email })
            .from(accounts)
            .where(eq(accounts.id, counterpartId))
            .limit(1);
          const counterpartName = nameMap.get(counterpartId) ?? null;
          contactMap.set(key, {
            applicationId: msg.applicationId,
            jobTitle: msg.jobTitle,
            accountId: counterpartId,
            name: counterpartName,
            email: counterpart?.email ?? null,
          });
        }
      }

      return NextResponse.json({
        messages: messageRows.map((m) => ({
          id: m.id,
          applicationId: m.applicationId,
          senderAccountId: m.senderAccountId,
          recipientAccountId: m.recipientAccountId,
          counterpartAccountId: m.senderAccountId === auth.account.id ? m.recipientAccountId : m.senderAccountId,
          body: m.body,
          createdAt: m.createdAt,
          jobTitle: m.jobTitle,
          isOwnMessage: m.senderAccountId === auth.account.id,
          senderName: nameMap.get(m.senderAccountId) ?? null,
          senderProfilePictureUrl: senderPictureUrls.get(m.senderAccountId) ?? null,
        })),
        contacts: Array.from(contactMap.values()).map((c) => ({
          applicationId: c.applicationId,
          jobTitle: c.jobTitle,
          accountId: c.accountId,
        })),
      });
    } else {

      const [membership] = await db
        .select({ companyId: companyMemberships.companyId, role: companyMemberships.role })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.accountId, auth.account.id),
            eq(companyMemberships.status, "active"),
          ),
        )
        .limit(1);

      if (!membership || !["owner", "admin", "hr_manager", "recruiter"].includes(membership.role)) {
        return NextResponse.json(
          { error: "Not authorized" },
          { status: 403 },
        );
      }

      const companyApplications = await db
        .select({ id: applications.id })
        .from(applications)
        .innerJoin(jobs, eq(applications.jobId, jobs.id))
        .where(eq(jobs.companyId, membership.companyId));

      const applicationIds = companyApplications.map((a) => a.id);

      if (applicationIds.length === 0) {
        return NextResponse.json({ messages: [], contacts: [] });
      }

      const messageRows = await db
        .select({
          id: messages.id,
          applicationId: messages.applicationId,
          senderAccountId: messages.senderAccountId,
          recipientAccountId: messages.recipientAccountId,
          body: messages.body,
          createdAt: messages.createdAt,
          jobTitle: jobs.title,
          candidateAccountId: applications.candidateAccountId,
          senderEmail: accounts.email,
          senderProfilePictureKey: candidateProfiles.profilePictureKey,
        })
        .from(messages)
        .innerJoin(applications, eq(messages.applicationId, applications.id))
        .innerJoin(jobs, eq(applications.jobId, jobs.id))
        .leftJoin(accounts, eq(messages.senderAccountId, accounts.id))
        .leftJoin(candidateProfiles, eq(messages.senderAccountId, candidateProfiles.accountId))
        .where(or(...applicationIds.map((id) => eq(messages.applicationId, id))))
        .orderBy(desc(messages.createdAt));

      const accountIds = [...new Set(messageRows.flatMap((m) => [m.senderAccountId, m.candidateAccountId]))];
      const nameMap = await resolveNames(db, accountIds);

      const senderPictureUrls = new Map<string, string | null>();
      for (const row of messageRows) {
        if (row.senderProfilePictureKey && !senderPictureUrls.has(row.senderAccountId)) {
          try {
            const url = await createProfilePictureUrl(row.senderProfilePictureKey);
            senderPictureUrls.set(row.senderAccountId, url);
          } catch {
            senderPictureUrls.set(row.senderAccountId, null);
          }
        }
      }

      const verified = await getVerifiedAccountIds(messageRows.map((row) => row.candidateAccountId));
      const contactMap = new Map<string, { applicationId: string; jobTitle: string; accountId: string; name: string | null; email: string | null; profilePictureUrl: string | null }>();
      for (const msg of messageRows) {
        const candidateId = msg.candidateAccountId;
        const key = `${msg.applicationId}:${candidateId}`;
        if (!contactMap.has(key)) {
          const [candidate] = await db
            .select({ fullName: candidateProfiles.fullName, email: accounts.email, profilePictureKey: candidateProfiles.profilePictureKey })
            .from(candidateProfiles)
            .innerJoin(accounts, eq(candidateProfiles.accountId, accounts.id))
            .where(eq(candidateProfiles.accountId, candidateId))
            .limit(1);
          
          let profilePictureUrl: string | null = null;
          if (candidate?.profilePictureKey) {
            try {
              profilePictureUrl = await createProfilePictureUrl(candidate.profilePictureKey);
            } catch {
              profilePictureUrl = null;
            }
          }

          contactMap.set(key, {
            applicationId: msg.applicationId,
            jobTitle: msg.jobTitle,
            accountId: candidateId,
            name: candidate?.fullName ?? null,
            email: candidate?.email ?? null,
            profilePictureUrl,
          });
        }
      }

      return NextResponse.json({
        messages: messageRows.map((m) => ({
          id: m.id,
          applicationId: m.applicationId,
          senderAccountId: m.senderAccountId,
          recipientAccountId: m.recipientAccountId,
          counterpartAccountId: m.senderAccountId === auth.account.id ? m.recipientAccountId : m.senderAccountId,
          body: m.body,
          createdAt: m.createdAt,
          jobTitle: m.jobTitle,
          candidateName: nameMap.get(m.candidateAccountId) ?? null,
          candidateVerified: verified.has(m.candidateAccountId),
          isOwnMessage: m.senderAccountId === auth.account.id,
          senderName: nameMap.get(m.senderAccountId) ?? null,
          senderProfilePictureUrl: senderPictureUrls.get(m.senderAccountId) ?? null,
        })),
        contacts: Array.from(contactMap.values()).map((c) => ({
          applicationId: c.applicationId,
          jobTitle: c.jobTitle,
          accountId: c.accountId,
          name: c.name,
          profilePictureUrl: c.profilePictureUrl ?? null,
        })),
      });
    }
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Messages fetch failed:", error);
    return NextResponse.json(
      { error: "Unable to load messages" },
      { status: 500 },
    );
  }
});

export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { applicationId, recipientAccountId, body: messageBody } = body;

    if (!applicationId || !recipientAccountId || !messageBody?.trim()) {
      return NextResponse.json(
        { error: "applicationId, recipientAccountId, and body are required" },
        { status: 400 },
      );
    }

    const db = getDb();

    const [application] = await db
      .select({
        id: applications.id,
        candidateAccountId: applications.candidateAccountId,
        companyId: jobs.companyId,
        jobTitle: jobs.title,
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(eq(applications.id, applicationId))
      .limit(1);

    if (!application) {
      return NextResponse.json(
        { error: "Application not found" },
        { status: 404 },
      );
    }


    let authorized = false;

    if (application.candidateAccountId === auth.account.id) {

      authorized = true;
    } else {
      const [membership] = await db
        .select({ role: companyMemberships.role })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.companyId, application.companyId),
            eq(companyMemberships.accountId, auth.account.id),
            eq(companyMemberships.status, "active"),
          ),
        )
        .limit(1);

      if (membership && ["owner", "admin", "hr_manager", "recruiter"].includes(membership.role)) {
        if (recipientAccountId === application.candidateAccountId) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "Not authorized to send message for this application" },
        { status: 403 },
      );
    }

    if (application.candidateAccountId === auth.account.id) {
      const [recipientMembership] = await db
        .select({ role: companyMemberships.role })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.companyId, application.companyId),
            eq(companyMemberships.accountId, recipientAccountId),
            eq(companyMemberships.status, "active"),
          ),
        )
        .limit(1);

      if (!recipientMembership || !["owner", "admin", "hr_manager", "recruiter"].includes(recipientMembership.role)) {
        return NextResponse.json(
          { error: "Invalid recipient" },
          { status: 400 },
        );
      }
    } else {
      if (recipientAccountId !== application.candidateAccountId) {
        return NextResponse.json(
          { error: "Invalid recipient" },
          { status: 400 },
        );
      }
    }

    const [message] = await db
      .insert(messages)
      .values({
        applicationId,
        senderAccountId: auth.account.id,
        recipientAccountId,
        body: messageBody.trim(),
      })
      .returning();

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Message send failed:", error);
    return NextResponse.json(
      { error: "Unable to send message" },
      { status: 500 },
    );
  }
});