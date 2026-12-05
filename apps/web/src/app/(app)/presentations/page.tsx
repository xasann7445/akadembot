"use client";

import { usePreferences } from "@/components/preferences";
import { ServiceGrid } from "@/components/services";
import { PageTitle } from "@/components/ui";

export default function Page() {
  const { t } = usePreferences();
  return (
    <>
      <PageTitle>{t.nav.presentations}</PageTitle>
      <ServiceGrid category="presentations" />
    </>
  );
}
