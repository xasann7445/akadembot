"use client";

import type { ReferatResult } from "@akadembot/shared";
import { fill } from "@/lib/i18n";
import { usePreferences } from "../preferences";

export function ReferatView({ result }: { result: ReferatResult }) {
  const { t } = usePreferences();
  const titles = [...result.sections.map((s) => s.title), result.referencesLabel];
  return (
    <article className="card p-5 sm:p-8">
      <h2 className="text-center text-xl font-bold">{result.title}</h2>
      <p className="mt-1 text-center text-xs text-muted">{fill(t.tasks.words, { n: String(result.words) })}</p>

      <nav className="mt-5 rounded-xl bg-surface-2 p-4" data-testid="toc">
        <h3 className="mb-2 font-semibold">{result.contentsLabel}</h3>
        <ul className="space-y-1 text-sm">
          {titles.map((title, i) => (
            <li key={i}>
              <a href={`#section-${i}`} className="hover:text-brand">
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {result.sections.map((section, i) => (
        <section key={i} id={`section-${i}`} className="mt-6 scroll-mt-20">
          <h3 className="mb-3 text-lg font-bold">{section.title}</h3>
          <div className="space-y-4 leading-relaxed">
            {section.paragraphs.map((p, n) => (
              <p key={n}>{p}</p>
            ))}
          </div>
        </section>
      ))}

      <section id={`section-${result.sections.length}`} className="mt-6 scroll-mt-20">
        <h3 className="mb-3 text-lg font-bold">{result.referencesLabel}</h3>
        <ol className="list-decimal space-y-2 pl-5">
          {result.references.map((entry, i) => (
            <li key={i} className="break-words">
              {entry}
            </li>
          ))}
        </ol>
        {result.referencesNote && <p className="mt-3 text-xs italic text-muted">{result.referencesNote}</p>}
      </section>
    </article>
  );
}
