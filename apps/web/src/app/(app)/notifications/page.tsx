"use client";

import { Bell } from "lucide-react";
import { usePreferences } from "@/components/preferences";
import { PageTitle } from "@/components/ui";

export default function Page() {
  const { t } = usePreferences();
  return (
    <>
      <PageTitle>{t.nav.notifications}</PageTitle>
      <div className="card flex flex-col items-center gap-3 px-6 py-14 text-muted">
        <Bell className="size-8" aria-hidden="true" />
        <p>{t.notifications.empty}</p>
      </div>
    </>
  );
}
