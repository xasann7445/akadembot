"use client";

import type { SummaryResult } from "@akadembot/shared";
import { fill } from "@/lib/i18n";
import { usePreferences } from "../preferences";

export function SummaryView({ result }: { result: SummaryResult }) {
  const { t } = usePreferences();
  return (
    <article className="card p-5 sm:p-8" data-testid="summary-result">
      <h2 className="text-center text-xl font-bold">{result.title}</h2>
      <p className="mt-1 text-center text-xs text-muted">{fill(t.tasks.words, { n: String(result.words) })}</p>
      {result.sections.map((section, i) => (
        <section key={i} className="mt-6">
          <h3 className="mb-2 text-lg font-bold">{section.heading}</h3>
          <ul className="list-disc space-y-1 pl-5 leading-relaxed">
            {section.points.map((point, j) => (
              <li key={j}>{point}</li>
            ))}
          </ul>
        </section>
      ))}
      {result.terms.length > 0 && (
        <section className="mt-6">
          <h3 className="mb-2 text-lg font-bold">{result.termsLabel}</h3>
          <ul className="list-disc space-y-1 pl-5 leading-relaxed">
            {result.terms.map((item, i) => (
              <li key={i}>
                <strong>{item.term}</strong> — {item.definition}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-6">
        <h3 className="mb-2 text-lg font-bold">{result.conclusionLabel}</h3>
        <div className="space-y-2 leading-relaxed">
          {result.conclusion.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      </section>
    </article>
  );
}
