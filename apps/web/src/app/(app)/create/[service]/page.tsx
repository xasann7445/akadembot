"use client";

import { notFound, useParams } from "next/navigation";
import { findService } from "@akadembot/shared";
import { usePreferences } from "@/components/preferences";
import { ComingSoon } from "@/components/ui";

export default function Page() {
  const { t } = usePreferences();
  const { service } = useParams<{ service: string }>();
  const info = findService(service);
  if (!info?.available) notFound();
  return <ComingSoon title={t.services[info.id].name} />;
}
