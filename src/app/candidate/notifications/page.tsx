import Link from "next/link";
import { revalidatePath } from "next/cache";
import {
  Bell,
  CheckCheck,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardCheck,
} from "lucide-react";
import { and, desc, eq } from "drizzle-orm";
import { EmptyState } from "@/src/components/candidate/empty-state";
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

  const iconForType = (type: string) => {
    switch (type) {
      case "application_update":
        return BriefcaseBusiness;
      case "interview_invitation":
      case "interview_reminder":
        return CalendarDays;
      case "assessment_assigned":
      case "assessment_result":
        return ClipboardCheck;
      default:
        return Bell;
    }
  };

  return (
    <div className="space-y-6">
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
        <section className="divide-y divide-[#E2E8F0] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white" aria-label="Your notifications">
          {notificationsList.map((notification) => {
            const Icon = iconForType(notification.notificationType);

            return (
              <article
                key={notification.id}
                className={`p-4 sm:p-5 ${notification.isRead ? "" : "bg-blue-50/50"}`}
              >
                <div className="flex items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                    <Icon size={20} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-[#0B1B3D]">{notification.title}</h2>
                      {!notification.isRead && (
                        <span className="size-2 rounded-full bg-[#1746D1]" />
                      )}
                    </div>

                    <p className="mt-1 text-sm leading-6 text-[#475569]">
                      {notification.message}
                    </p>

                    <p className="mt-1.5 text-[13px] text-[#64748B]">
                      {new Date(notification.createdAt).toLocaleString(
                        "en-NG",
                        {
                          dateStyle: "medium",
                          timeStyle: "short",
                        },
                      )}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-5">
                      {notification.actionUrl?.startsWith("/") &&
                        !notification.actionUrl.startsWith("//") && (
                          <Link
                            href={notification.actionUrl}
                            className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-[#1746D1] hover:underline"
                          >
                            View details <ArrowUpRight size={15} />
                          </Link>
                        )}

                      {!notification.isRead && (
                        <form action={markAsRead}>
                          <input
                            type="hidden"
                            name="notificationId"
                            value={notification.id}
                          />
                          <button
                            type="submit"
                            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#64748B] hover:text-[#0B1B3D]"
                          >
                            <CheckCheck size={15} />
                            Mark as read
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
