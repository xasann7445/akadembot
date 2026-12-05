"use client";

import { HelpPanel } from "@/components/help";
import { usePreferences } from "@/components/preferences";
import { PageTitle } from "@/components/ui";

export default function Page() {
  const { t } = usePreferences();
  return (
    <div className="max-w-xl">
      <PageTitle>{t.nav.help}</PageTitle>
      <div className="card p-5">
        <HelpPanel />
      </div>
    </div>
  );
}
