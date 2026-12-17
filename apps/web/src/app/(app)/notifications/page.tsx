"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import type { NotificationDto } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { BackLink, EmptyState, LoadError, PageTitle, SkeletonList } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

export default function NotificationsPage() {
  const { t, locale } = usePreferences();
  const { refresh } = useAuth();
  const { data, failed, reload } = useLoad<NotificationDto[]>("/notifications");

  // Sahifa ochilgach oʻqilgan deb belgilanadi; roʻyxatdagi ajratish shu koʻrishda qoladi.
  useEffect(() => {
    if (!data?.some((n) => !n.read)) return;
    api("/notifications/read", { method: "POST", body: { ids: data.filter((n) => !n.read).map((n) => n.id) } }).then(
      () => void refresh(),
      () => {},
    );
  }, [data, refresh]);

  return (
    <div className="max-w-2xl">
      <BackLink href="/profile" />
      <PageTitle>{t.nav.notifications}</PageTitle>
      {failed && <LoadError onRetry={() => void reload()} />}
      {!data && !failed && <SkeletonList rows={3} />}
      {data?.length === 0 && <EmptyState icon={Bell} text={t.notifications.empty} />}
      <ul className="space-y-2">
        {data?.map((n) => {
          const body = (
            <>
              <span className="flex items-center gap-2 font-semibold">
                {!n.read && <span className="size-2 shrink-0 rounded-full bg-accent" />}
                {n.title}
              </span>
              <span className="mt-1 block whitespace-pre-line break-words text-sm">{n.body}</span>
              <span className="mt-1 block text-xs text-muted">{new Date(n.createdAt).toLocaleString(locale === "en" ? "en-GB" : "ru-RU")}</span>
            </>
          );
          return (
            <li key={n.id} className="card animate-fade-up overflow-hidden">
              {n.link ? (
                <Link href={n.link} className="block p-4 hover:bg-surface-2">
                  {body}
                </Link>
              ) : (
                <div className="p-4">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
