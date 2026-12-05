"use client";

import { usePreferences } from "@/components/preferences";
import { ComingSoon } from "@/components/ui";

export default function Page() {
  const { t } = usePreferences();
  return <ComingSoon title={t.nav.tasks} />;
}
