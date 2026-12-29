import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { FileText, Lock } from "lucide-react";

import { cancelInvite, recordTransfer, reviewBadge } from "@/src/features/admin/actions/badges";
import { ActionDialog, Check, Field } from "@/src/features/admin/components/action-dialog";
import { Facts, Notice, PageHeader, Panel, StatusPill, fieldClass } from "@/src/features/admin/components/ui";
import { formatDateTime, isUuid, timeAgo } from "@/src/features/admin/format";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getSiteSettings } from "@/src/lib/admin/settings";
import { badgeStatusLabels, formatMoney, planLabel } from "@/src/lib/badges/rules";
import { getDb } from "@/src/lib/db";
import { accounts, badgeApplications, badgeDocuments, badgePayments, candidateProfiles, companies, recruiterProfiles } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Badge request" };
const documentLabels = { id_front: "ID card, front", id_back: "ID card, back", business_certificate: "CAC certificate", supporting: "Other proof" };

export default async function BadgeRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { can }] = await Promise.all([params, requireStaff()]);
  if (!isUuid(id)) notFound();
  const db = getDb();
  const [[request], documents, payments, settings] = await Promise.all([
    db.select().from(badgeApplications).where(eq(badgeApplications.id, id)).limit(1),
    db.select().from(badgeDocuments).where(eq(badgeDocuments.applicationId, id)).orderBy(badgeDocuments.createdAt),
    db.select().from(badgePayments).where(eq(badgePayments.applicationId, id)).orderBy(desc(badgePayments.createdAt)),
    getSiteSettings(),
  ]);
  if (!request) notFound();
  const personId = request.accountId ?? request.submittedBy;
  const [[company], [person], [reviewer]] = await Promise.all([
    request.companyId ? db.select().from(companies).where(eq(companies.id, request.companyId)).limit(1) : [],
    personId ? db.select({ email: accounts.email, seeker: candidateProfiles.fullName, recruiter: recruiterProfiles.fullName, phone: candidateProfiles.phone }).from(accounts).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(eq(accounts.id, personId)).limit(1) : [],
    request.reviewedBy ? db.select({ email: accounts.email }).from(accounts).where(eq(accounts.id, request.reviewedBy)).limit(1) : [],
  ]);
  const personLabel = person?.seeker || person?.recruiter || person?.email || "Unnamed";
  const name = company?.name ?? personLabel;
  const canManage = can("badges.manage");
  const due = request.status === "submitted" ? request.reviewDueAt : null;
  const price = request.plan ? settings.badges[request.companyId ? "company" : "account"][request.plan] : null;

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2.5 break-words">{name}<StatusPill status={request.status} label={badgeStatusLabels[request.status]} /></span>}
        actions={canManage && (
          <>
            {request.status === "invited" && <ActionDialog action={cancelInvite} fields={{ id }} label="Cancel invitation" tone="danger" title="Cancel this invitation?" confirm="Cancel invitation" />}
            {request.status === "awaiting_payment" && can("payments.manage") && (
              <ActionDialog action={recordTransfer} fields={{ id }} label="Record bank transfer" tone="primary" title="Record a bank transfer" description="Do this only after the money is in your account. The request then moves to review." confirm="Record payment">
                <Field label={`Amount received (${settings.badges.currency})`}><input name="amount" required inputMode="decimal" defaultValue={price ? price / 100 : ""} className={fieldClass} /></Field>
                <Field label="Bank reference"><input name="reference" required maxLength={100} className={fieldClass} /></Field>
              </ActionDialog>
            )}
            {request.status === "submitted" && (
              <>
                <ActionDialog action={reviewBadge} fields={{ id, decision: "information_requested" }} label="Ask for details" title="Ask for more details" description="They can change the form and send it again." confirm="Send request" reason="required" reasonHint="They see this. Say exactly what is missing." />
                <ActionDialog action={reviewBadge} fields={{ id, decision: "rejected" }} label="Reject" tone="danger" title={`Reject ${name}?`} description={request.route === "paid" ? "Their payment is marked for a refund, which you make in Paystack or at your bank." : "They can be invited again later."} confirm="Reject request" reason="required" reasonHint="They see this." />
                <ActionDialog action={reviewBadge} fields={{ id, decision: "approved" }} label="Approve" tone="primary" title={`Give ${name} the blue badge?`} description={request.route === "paid" ? `The ${planLabel(request.plan).toLowerCase()} plan starts today.` : "The badge has no end date. You can remove it at any time."} confirm="Approve and give badge">
                  <Check name="idGenuine">The ID card is real and I can read it</Check>
                  <Check name="idCurrent">The ID card has not expired</Check>
                  <Check name="nameMatches">{request.companyId ? "The business details match the company, and the ID belongs to someone who runs it" : "The name on the ID matches this account"}</Check>
                </ActionDialog>
              </>
            )}
          </>
        )}
      >
        {request.companyId ? "Company" : "Person"} request, {request.route === "paid" ? `paid ${planLabel(request.plan).toLowerCase()} plan` : "invited by staff"}
      </PageHeader>
      {due && <Notice tone={due < new Date() ? "bad" : "info"}>{due < new Date() ? "This is overdue. A decision was promised" : "Decide"} by <strong>{formatDateTime(due)}</strong> ({timeAgo(due)}).</Notice>}
      {request.reviewNote && request.status !== "submitted" && <Notice tone="warning"><strong>{reviewer?.email ?? "Staff"} wrote:</strong> {request.reviewNote}</Notice>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Proof">
          {documents.length ? (
            <ul className="space-y-2.5">
              {documents.map((file) => {
                const content = <><FileText size={20} aria-hidden="true" className="shrink-0 text-[#1746D1]" /><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-[#0B1B3D]">{documentLabels[file.kind]}</span><span className="block truncate text-xs text-[#64748B]">{file.originalName}, {Math.max(1, Math.round(file.sizeBytes / 1024))} KB</span></span></>;
                return <li key={file.id}>{canManage ? <a href={`/api/v1/admin/badge-documents/${file.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg border border-[#CBD5E1] px-4 py-3 hover:bg-slate-50">{content}<span className="text-[13px] font-semibold text-[#1746D1]">Open</span></a> : <div className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] px-4 py-3">{content}<Lock size={16} aria-label="Only admins can open this" className="text-[#94A3B8]" /></div>}</li>;
              })}
            </ul>
          ) : <p className="text-sm text-[#64748B]">Nothing has been uploaded yet.</p>}
          <p className="mt-4 text-xs leading-5 text-[#64748B]">Files open through a private link that stops working after 5 minutes. Each time one is opened, it goes in the activity log.</p>
        </Panel>
        <Panel title="Compare with the form">
          <Facts items={[
            [request.companyId ? "Registered name" : "Legal name", request.legalName],
            [request.companyId ? "Name on the site" : "Name on the account", <Link key="subject" href={request.companyId ? `/admin/companies/${request.companyId}` : `/admin/users/${request.accountId}`} className="text-[#1746D1] hover:underline">{name}</Link>],
            ...(request.companyId ? ([["CAC number", request.registrationNumber], ["Business address", request.address], ["Sent by", request.submittedBy && <Link key="sender" href={`/admin/users/${request.submittedBy}`} className="text-[#1746D1] hover:underline">{personLabel}</Link>]] as [string, React.ReactNode][]) : ([["Account email", person?.email], ["Phone", person?.phone]] as [string, React.ReactNode][])),
            ["Contact email", request.contactEmail],
            ["Website or social link", request.link && /^https?:\/\//i.test(request.link) ? <a key="link" href={request.link} target="_blank" rel="noreferrer noopener" className="text-[#1746D1] hover:underline">{request.link}</a> : request.link],
            ["Sent", request.submittedAt ? formatDateTime(request.submittedAt) : "Not yet"],
          ]} />
          {request.statement && <p className="mt-5 whitespace-pre-wrap break-words border-t border-[#E2E8F0] pt-4 text-sm leading-6 text-[#475569]">{request.statement}</p>}
        </Panel>
      </div>
      {payments.length > 0 && <Panel title="Payments" flush><ul className="divide-y divide-[#E2E8F0]">{payments.map((payment) => <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 border-[#E2E8F0] px-5 py-3 text-sm"><span className="font-bold text-[#0B1B3D]">{formatMoney(payment.amount, payment.currency)}</span><span className="text-[#64748B]">{payment.provider === "paystack" ? "Paystack" : "Bank transfer"}, {payment.reference.replace("transfer:", "")}</span><span className="text-[#64748B]">{formatDateTime(payment.paidAt ?? payment.createdAt)}</span><StatusPill status={payment.status} /></li>)}</ul></Panel>}
    </>
  );
}
