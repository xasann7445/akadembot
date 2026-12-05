"use client";

import { TriangleAlert } from "lucide-react";
import { useAuth } from "./auth";
import { usePreferences } from "./preferences";

/** AI sozlanmagan boʻlsa, hamma sahifa tepasida koʻrinadi. */
export function ServiceNotice() {
  const { me } = useAuth();
  const { t } = usePreferences();
  if (me.generationAvailable) return null;
  return (
    <p role="alert" className="mb-5 flex items-center gap-2 rounded-xl bg-accent-soft p-3 text-sm font-medium">
      <TriangleAlert className="size-5 shrink-0 text-accent" aria-hidden="true" />
      {(t.errors as Record<string, string>).generation_unavailable}
    </p>
  );
}
