import type { Metadata } from "next";

import { saveAnnouncement, saveApplicationLinks, saveBadgeSettings, saveJobSettings } from "@/src/features/admin/actions/badges";
import { ActionForm, Check, Field } from "@/src/features/admin/components/action-dialog";
import { PageHeader, Panel, Pill, fieldClass } from "@/src/features/admin/components/ui";
import { getSiteSettings } from "@/src/lib/admin/settings";
import { requireStaffWith } from "@/src/lib/auth/require-staff";
import { isPaystackReady } from "@/src/lib/badges/paystack";
import { badgePlans } from "@/src/lib/badges/rules";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaffWith("settings.manage");
  const { badges, jobs, applications, announcement } = await getSiteSettings();
  return (
    <>
      <PageHeader title="Settings">Changes apply to the whole site as soon as you save.</PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Blue badge" action={isPaystackReady() ? <Pill tone="good">Paystack connected</Pill> : <Pill tone="warning">Paystack not connected</Pill>}>
          <ActionForm action={saveBadgeSettings} save="Save badge settings">
            <Check name="paidEnabled" defaultChecked={badges.paidEnabled}>Let people and companies pay for the badge. Every request is still checked before the badge goes live.</Check>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead><tr className="text-[13px] text-[#64748B]"><th scope="col" className="pb-2 font-semibold">Price</th><th scope="col" className="pb-2 pl-3 font-semibold">Person</th><th scope="col" className="pb-2 pl-3 font-semibold">Company</th></tr></thead>
                <tbody>{badgePlans.map((plan) => <tr key={plan.id}><th scope="row" className="whitespace-nowrap py-1.5 font-semibold text-[#0B1B3D]">{plan.label}</th>{(["account", "company"] as const).map((owner) => <td key={owner} className="py-1.5 pl-3"><input name={`${owner}.${plan.id}`} inputMode="decimal" aria-label={`${plan.label} price for a ${owner === "account" ? "person" : "company"}`} defaultValue={badges[owner][plan.id] ? badges[owner][plan.id]! / 100 : ""} placeholder="Not sold" className={fieldClass} /></td>)}</tr>)}</tbody>
              </table>
            </div>
            <p className="text-xs leading-5 text-[#64748B]">Leave a price empty to hide that plan. A new price applies to new payments only.</p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Currency" hint="Your Paystack account must accept it."><input name="currency" required maxLength={3} defaultValue={badges.currency} className={`${fieldClass} uppercase`} /></Field>
              <Field label="Review time (business days)" hint="Monday to Friday. Public holidays are counted."><input name="reviewDays" type="number" required min={1} max={30} defaultValue={badges.reviewDays} className={fieldClass} /></Field>
            </div>
            <Field label="Bank transfer instructions (optional)" hint="Shown to people who choose to pay by transfer. You then record the transfer on their request."><textarea name="transferInstructions" rows={4} maxLength={1000} defaultValue={badges.transferInstructions} className={fieldClass} /></Field>
          </ActionForm>
        </Panel>
        <div className="min-w-0 space-y-6">
          <Panel title="Job review">
            <ActionForm action={saveJobSettings} save="Save job review">
              <Field label="When an employer publishes a job" hint="Jobs that are already live stay live."><select name="review" defaultValue={jobs.review} className={fieldClass}><option value="off">It goes live straight away</option><option value="unverified">Staff approve it, unless the company has the blue badge</option><option value="all">Staff approve every job</option></select></Field>
            </ActionForm>
          </Panel>
          <Panel title="Applications">
            <ActionForm action={saveApplicationLinks} save="Save applications setting">
              <Check name="advertLink" defaultChecked={applications.advertLink}>When a job can&apos;t be applied for on Hireuo, link to the original advert. Untick this to send nobody to another site. Those jobs then can&apos;t be applied for at all.</Check>
            </ActionForm>
          </Panel>
          <Panel title="Announcement">
            <ActionForm action={saveAnnouncement} save="Save announcement">
              <Check name="enabled" defaultChecked={announcement.enabled}>Show it at the top of the workspace</Check>
              <Field label="Message"><textarea name="message" rows={3} maxLength={280} defaultValue={announcement.message} className={fieldClass} /></Field>
              <Field label="Who sees it"><select name="audience" defaultValue={announcement.audience} className={fieldClass}><option value="all">Job seekers and recruiters</option><option value="candidates">Job seekers</option><option value="recruiters">Recruiters</option></select></Field>
            </ActionForm>
          </Panel>
        </div>
      </div>
    </>
  );
}
