"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { usePreferences } from "@/components/preferences";
import { ComingSoon } from "@/components/ui";

function Assistant() {
  const { t } = usePreferences();
  const query = useSearchParams().get("q");
  return <ComingSoon title={t.nav.assistant} note={query ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense>
      <Assistant />
    </Suspense>
  );
}
