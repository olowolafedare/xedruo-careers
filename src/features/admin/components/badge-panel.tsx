import Link from "next/link";

import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { badgePlans, badgeStatusLabels, openBadgeStatuses, planLabel } from "@/src/lib/badges/rules";
import type { getCurrentBadge, getLatestApplication } from "@/src/lib/badges/store";
import { grantBadge, inviteToBadge, removeBadge } from "../actions/badges";
import { formatDate } from "../format";
import { ActionDialog, Field } from "./action-dialog";
import { Facts, Panel, StatusPill, fieldClass } from "./ui";

export const routeLabels = { invited: "Invited by staff", paid: "Paid plan", granted: "Given by staff" };

/** The badge controls on a user's or a company's page. */
export function BadgePanel({ subject, id, name, badge, application, canManage }: {
  subject: "account" | "company";
  id: string;
  name: string;
  badge: Awaited<ReturnType<typeof getCurrentBadge>>;
  application: Awaited<ReturnType<typeof getLatestApplication>>;
  canManage: boolean;
}) {
  const isOpen = application && (openBadgeStatuses as readonly string[]).includes(application.status);
  return (
    <Panel title={<span className="flex items-center gap-2">Blue badge {badge && <VerifiedBadge size="md" />}</span>}>
      {badge ? (
        <Facts items={[["How they got it", routeLabels[badge.route]], ["Since", formatDate(badge.startsAt)], ["Ends", badge.expiresAt ? formatDate(badge.expiresAt) : "No end date"], ...(badge.plan ? [["Plan", planLabel(badge.plan)] as [string, string]] : [])]} />
      ) : (
        <p className="text-sm leading-6 text-[#64748B]">{isOpen ? "There is an open badge request." : `${name} doesn’t have the badge.`}</p>
      )}
      {application && (
        <Link href={`/admin/badges/${application.id}`} className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-semibold text-[#0B1B3D] hover:bg-slate-50">
          Latest request <StatusPill status={application.status} label={badgeStatusLabels[application.status]} />
        </Link>
      )}
      {canManage && (
        <div className="mt-4 flex flex-wrap gap-2">
          {badge ? (
            <ActionDialog action={removeBadge} fields={{ id, subject }} label="Remove badge" tone="danger" title="Remove the blue badge?" description={`The tick disappears from beside ${name} straight away. A paid plan is not refunded by itself.`} confirm="Remove badge" reason="required" reasonHint="They will see this." />
          ) : (
            <>
              {!isOpen && (
                <ActionDialog action={inviteToBadge} fields={{ id, subject }} label="Invite to get badge" tone="primary" title={`Invite ${name}`} description="They get a notification, fill in a form and send proof. You review it before the badge goes live." confirm="Send invitation">
                  <Field label="Message (optional)" hint="Shown with the invitation."><textarea name="message" rows={3} maxLength={600} className={fieldClass} /></Field>
                </ActionDialog>
              )}
              <ActionDialog action={grantBadge} fields={{ id, subject }} label="Give badge now" title={`Give ${name} the badge?`} description="This skips the form and the ID check. Use it only when you have already checked who they are." confirm="Give badge" reason="required" reasonHint="Kept in the activity log.">
                <Field label="How long"><select name="length" defaultValue="" className={fieldClass}><option value="">No end date</option>{badgePlans.map((plan) => <option key={plan.id} value={plan.id}>{plan.months === 1 ? "1 month" : `${plan.months} months`}</option>)}</select></Field>
              </ActionDialog>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
