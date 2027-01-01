import Link from "next/link";

import { formatDateTime, timeAgo } from "../format";
import { Empty } from "./ui";

export type ActivityRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown> | null;
  actor: string | null;
  createdAt: Date;
};

const sentences: Record<string, string> = {
  "user.suspended": "suspended an account",
  "user.reinstated": "reinstated an account",
  "user.signed_out": "signed an account out everywhere",
  "user.notified": "sent a notification",
  "staff.role_set": "changed a staff role",
  "staff.removed": "removed staff access",
  "company.approved": "approved a company",
  "company.rejected": "rejected a company",
  "company.suspended": "suspended a company",
  "company.under_review": "started reviewing a company",
  "company.information_requested": "asked a company for more information",
  "company.edited": "edited a company",
  "company.renamed": "renamed their verified company",
  "profile.renamed": "changed the name on their verified profile",
  "job.approved": "approved a job",
  "feed.updated": "updated a job feed",
  "job.rejected": "sent a job back",
  "job.taken_down": "took down a job",
  "submission.published": "published a submitted job",
  "application.resent": "sent an application again",
  "integration.connected": "connected a recruitment system",
  "integration.removed": "disconnected a recruitment system",
  "integration.approved": "approved a company's job board",
  "integration.rejected": "refused a company's job board",
  "job.application_email": "changed where a job's applications go",
  "settings.applications": "changed the applications setting",
  "submission.rejected": "rejected a submitted job",
  "submission.under_review": "started reviewing a submitted job",
  "badge.invited": "sent a badge invitation",
  "badge.invite_cancelled": "cancelled a badge invitation",
  "badge.requested": "sent in a badge request",
  "badge.approved": "approved a badge request",
  "badge.rejected": "rejected a badge request",
  "badge.information_requested": "asked for more badge details",
  "badge.granted": "granted a badge",
  "badge.removed": "removed a badge",
  "badge.document_opened": "opened an ID document",
  "payment.recorded": "recorded a bank transfer",
  "payment.refunded": "marked a payment as refunded",
  "settings.badges": "changed badge settings",
  "settings.jobs": "changed job review settings",
  "settings.announcement": "changed the site announcement",
  "data.exported": "exported data",
};

function linkFor(row: ActivityRow) {
  switch (row.entityType) {
    case "account": return `/admin/users/${row.entityId}`;
    case "company": return `/admin/companies/${row.entityId}`;
    case "job": return `/admin/jobs/${row.entityId}`;
    case "submission": return `/admin/job-submissions/${row.entityId}`;
    case "badge_application": return `/admin/badges/${row.entityId}`;
    default: return null;
  }
}

function detailFor({ details, action }: ActivityRow) {
  if (!details) return "";
  if (action.endsWith("renamed") || (action === "company.edited" && details.name)) return `${details.was} is now ${details.name}`;
  if (action === "staff.role_set") return String(details.role).replaceAll("_", " ");
  const text = details.reason ?? details.note ?? details.title ?? details.message ?? details.reference ?? details.file;
  return typeof text === "string" ? text : "";
}

export function ActivityList({ rows, exact = false }: { rows: ActivityRow[]; exact?: boolean }) {
  if (!rows.length) return <Empty title="No activity yet">Decisions made by staff are listed here, with who made them and when.</Empty>;
  return (
    <ul className="divide-y divide-[#E2E8F0]">
      {rows.map((row) => {
        const href = linkFor(row);
        const detail = detailFor(row);
        return (
          <li key={row.id} className="flex items-start justify-between gap-5 border-[#E2E8F0] px-5 py-3 text-sm">
            <div className="min-w-0">
              <p className="text-[#475569]">
                <span className="font-semibold text-[#0B1B3D]">{row.actor ?? "Someone"}</span>{" "}
                {sentences[row.action] ?? row.action.replace(/[._]/g, " ")}
              </p>
              {detail && <p className="mt-0.5 line-clamp-2 break-words text-xs text-[#64748B]">{detail}</p>}
            </div>
            <div className="shrink-0 text-right text-xs text-[#64748B]">
              <time dateTime={row.createdAt.toISOString()} title={formatDateTime(row.createdAt)}>{exact ? formatDateTime(row.createdAt) : timeAgo(row.createdAt)}</time>
              {href && <Link href={href} className="mt-0.5 block font-semibold text-[#1746D1] hover:underline">Open</Link>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
