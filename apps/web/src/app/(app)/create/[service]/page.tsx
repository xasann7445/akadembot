"use client";

import { notFound, useParams } from "next/navigation";
import { findService, findWizard } from "@akadembot/shared";
import { Wizard } from "@/components/wizard/wizard";

export default function Page() {
  const { service } = useParams<{ service: string }>();
  const config = findWizard(service);
  if (!config || !findService(service)?.available) notFound();
  return <Wizard key={service} config={config} />;
}
