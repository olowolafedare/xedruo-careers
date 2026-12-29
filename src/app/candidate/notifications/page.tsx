import { revalidatePath } from "next/cache";
import {
  Bell,
  CheckCheck,
} from "lucide-react";
import { and, desc, eq } from "drizzle-orm";
import { EmptyState } from "@/src/components/candidate/empty-state";
import { BoxGrid, JobBox, type NewsIcon } from "@/src/components/candidate/job-box";
import { PageHeader } from "@/src/components/candidate/page-header";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { notifications } from "@/src/lib/db/schema";

export default async function CandidateNotificationsPage() {
  const { account } = await requireUser("/candidate/notifications");
  const db = getDb();

  async function markAsRead(formData: FormData) {
    "use server";

    const notificationId = formData.get("notificationId");

    if (
      typeof notificationId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        notificationId,
      )
    ) {
      return;
    }

    const { account } = await requireUser("/candidate/notifications");
    const db = getDb();

    await db
      .update(notifications)
      .set({
        readAt: new Date(),
      })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.accountId, account.id),
        ),
      );

    revalidatePath("/candidate/notifications");
    revalidatePath("/candidate/dashboard");
  }

  let notificationsList: {
    id: string;
    title: string;
    message: string;
    notificationType: string;
    actionUrl: string | null;
    isRead: Date | null;
    createdAt: Date;
  }[] = [];

  let loadError = false;

  try {
    notificationsList = await db
      .select({
        id: notifications.id,
        title: notifications.title,
        message: notifications.message,
        notificationType: notifications.type,
        actionUrl: notifications.actionUrl,
        isRead: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.accountId, account.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  } catch (error) {
    console.error("Failed to load candidate notifications:", error);
    loadError = true;
  }

  const unreadCount = notificationsList.filter(
    (notification) => !notification.isRead,
  ).length;

  const iconForType = (type: string): NewsIcon => {
    switch (type) {
      case "application_update":
        return "application";
      case "interview_invitation":
      case "interview_reminder":
      case "interview_scheduled":
        return "interview";
      case "assessment_assigned":
      case "assessment_result":
        return "assessment";
      default:
        return "other";
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Notifications">{unreadCount ? `${unreadCount} unread` : "News about your applications, interviews and assessments"}</PageHeader>

      {loadError ? (
        <section className="rounded-2xl border border-red-200 bg-red-50 p-6">
          <h2 className="font-bold text-red-900">
            Notifications could not be loaded
          </h2>
          <p className="mt-2 text-sm leading-6 text-red-800">
            Please try again later, and if this continues, check your connection
            and try again.
          </p>
        </section>
      ) : !notificationsList.length ? (
        <EmptyState icon={Bell} title="You're all caught up" description="Updates about your applications, interviews and assessments will show here." action="Find jobs" href="/candidate/jobs" />
      ) : (
        <BoxGrid label="Your notifications">
          {notificationsList.map((notification) => {
            const url = notification.actionUrl;
            return (
              <JobBox
                key={notification.id}
                href={url?.startsWith("/") && !url.startsWith("//") ? url : undefined}
                title={notification.title}
                icon={iconForType(notification.notificationType)}
                tint={notification.isRead ? "grey" : "blue"}
                lines={[notification.message]}
                status={`${notification.isRead ? "" : "New, "}${notification.createdAt.toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}`}
              >
                {!notification.isRead && (
                  <form action={markAsRead}>
                    <input type="hidden" name="notificationId" value={notification.id} />
                    <button type="submit" className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-50 text-[13px] font-bold text-[#1746D1] transition hover:bg-blue-100">
                      <CheckCheck size={15} aria-hidden="true" />Mark as read
                    </button>
                  </form>
                )}
              </JobBox>
            );
          })}
        </BoxGrid>
      )}
    </div>
  );
}
