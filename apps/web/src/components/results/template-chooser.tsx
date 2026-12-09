"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { type AnyDeck, type DeckTheme, type JobDetailDto, type JobTemplateOptionDto, type TypedDeck } from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { fill } from "@/lib/i18n";
import { usePreferences } from "../preferences";
import { DeckView } from "./deck-result";

/**
 * Matn tayyor, shablon hali tasdiqlanmagan: slaydlar saytda koʻrinadi, foydalanuvchi shablonlarni almashtirib koʻradi
 * (brauzerda chiziladi: server, AI va pul ishtirok etmaydi) va «Tasdiqlash» ni bosadi — shundan keyin .pptx yasaladi.
 */
export function TemplateChooser({ job, onDone }: { job: JobDetailDto; onDone: () => void }) {
  const { t, locale } = usePreferences();
  const base = job.result as unknown as TypedDeck;
  const [options, setOptions] = useState<JobTemplateOptionDto[] | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [themes, setThemes] = useState<Record<string, DeckTheme>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    api<{ items: JobTemplateOptionDto[] }>(`/jobs/${job.id}/templates`)
      .then((r) => {
        if (stop) return;
        setOptions(r.items);
      })
      .catch(() => !stop && setOptions([]));
    return () => {
      stop = true;
    };
  }, [job.id]);

  // Tanlangan shablonning toʻliq dizayni (bir marta yuklanadi)
  useEffect(() => {
    if (!slug || themes[slug]) return;
    let stop = false;
    api<DeckTheme>(`/templates/${encodeURIComponent(slug)}/theme`)
      .then((theme) => !stop && setThemes((m) => ({ ...m, [slug]: theme })))
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [slug, themes]);

  const theme = slug ? themes[slug] : undefined;
  // Tanlashdan oldin slaydlar neytral dizaynda
  const deck = useMemo((): AnyDeck => (theme ? { ...base, theme: theme.id, themeData: theme } : { ...base, theme: "", themeData: undefined }), [base, theme]);

  const confirm = async () => {
    if (!slug) {
      setError(t.tasks.pickFirst);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/jobs/${job.id}/confirm`, { method: "POST", body: { template: slug } });
      onDone();
    } catch (e) {
      setError(errorCode(e) === "template_unavailable" ? t.tasks.switchUnavailable : t.tasks.confirmFailed);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="template-chooser">
      <section className="card space-y-3 p-4">
        <h2 className="text-lg font-bold">{t.tasks.pickTitle}</h2>
        <p className="text-sm text-muted">{t.tasks.pickNote}</p>
        {options && options.length === 0 && (
          <p role="status" className="rounded-lg bg-surface-2 p-3 text-sm" data-testid="pick-none">
            {t.tasks.pickNone}
          </p>
        )}
        <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2" role="radiogroup" aria-label={t.tasks.pickTitle}>
          {options?.map((o) => {
            const active = o.id === slug;
            return (
              <li key={o.id} className="w-40 shrink-0 snap-start">
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid="pick-template"
                  data-template={o.id}
                  onClick={() => (setError(null), setSlug((cur) => (cur === o.id ? null : o.id)))}
                  className={`block w-full overflow-hidden rounded-xl border-2 text-left transition-colors ${active ? "border-brand" : "border-line hover:border-brand/60"}`}
                >
                  {o.previews?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={o.previews[0]} alt="" loading="lazy" className="aspect-video w-full bg-surface-2 object-cover" />
                  ) : (
                    <span className="block aspect-video w-full bg-surface-2" />
                  )}
                  <span className="flex items-center gap-1 px-2 pt-1 text-sm font-semibold">
                    {active && <Check className="size-4 shrink-0 text-brand" aria-hidden="true" />}
                    <span className="truncate">{o.name[locale]}</span>
                  </span>
                  <span className={`block px-2 pb-2 text-xs ${o.overflow.length ? "text-amber-700 dark:text-amber-300" : "text-muted"}`} data-testid={o.overflow.length ? "pick-overflow" : "pick-fits"}>
                    {o.overflow.length ? (
                      <span className="inline-flex items-center gap-1">
                        <AlertTriangle className="size-3" aria-hidden="true" />
                        {fill(t.tasks.pickOverflow, { n: String(o.overflow.length) })}
                      </span>
                    ) : (
                      t.tasks.pickFits
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="text-xs text-muted">{t.tasks.zoomHint}</p>
      {!slug && (
        <p role="status" className="rounded-lg bg-brand/10 p-3 text-center font-semibold" data-testid="pick-first">
          {t.tasks.pickFirst}
        </p>
      )}
      <DeckView jobId={job.id} deck={deck} />

      {error && (
        <p role="alert" className="rounded-lg bg-accent/10 p-3 text-sm text-accent" data-testid="confirm-error">
          {error}
        </p>
      )}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 shadow-lg">
        <p className="min-w-0 flex-1 text-xs text-muted">{t.tasks.confirmHint}</p>
        <button type="button" onClick={() => void confirm()} disabled={busy || (!!slug && !theme)} className="btn bg-brand text-on-brand hover:bg-brand-strong" data-testid="confirm-template">
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {busy ? t.tasks.confirming : t.tasks.confirm}
        </button>
      </div>
    </div>
  );
}
