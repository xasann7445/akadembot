"use client";

import { Referral } from "@/components/referral";
import { usePreferences } from "@/components/preferences";
import { BackLink, PageTitle } from "@/components/ui";

export default function ReferalPage() {
  const { t } = usePreferences();
  return (
    <div className="max-w-2xl">
      <BackLink href="/profile" />
      <PageTitle>{t.nav.referral}</PageTitle>
      <Referral />
    </div>
  );
}
