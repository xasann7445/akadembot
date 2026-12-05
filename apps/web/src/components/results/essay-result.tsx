"use client";

import type { EssayResult } from "@akadembot/shared";
import { fill } from "@/lib/i18n";
import { usePreferences } from "../preferences";

export function EssayView({ result }: { result: EssayResult }) {
  const { t } = usePreferences();
  return (
    <article className="card p-5 sm:p-8">
      <h2 className="text-center text-xl font-bold">{result.title}</h2>
      <p className="mt-1 text-center text-xs text-muted">{fill(t.tasks.words, { n: String(result.words) })}</p>
      <div className="mt-5 space-y-4 leading-relaxed">
        {result.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </article>
  );
}
