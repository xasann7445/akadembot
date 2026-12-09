"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { findDeckTheme, type DeckTheme, type JobDetailDto, type TypedDeck } from "@akadembot/shared";
import { api } from "@/lib/api";
import { usePreferences } from "../preferences";
import { SlideView } from "../slide-view";

/** Matn tayyor boʻlgach (generator 45%) slaydlar chiziladi */
const DRAWING_FROM = 45;

/**
 * Tayyorlanayotgan taqdimot: boʻsh yuklanish belgisi oʻrniga tanlangan shablonning titul foni, mavzu nomi va holat.
 * Tayyor boʻlgach shu joyda slaydlar paydo boʻladi (sahifa almashmaydi). Shablon oʻchirilgan boʻlsa neytral dizayn.
 */
export function PendingCover({ job }: { job: JobDetailDto }) {
  const { t } = usePreferences();
  const slug = String(job.input.template ?? "");
  const [theme, setTheme] = useState<DeckTheme | null>(null);
  useEffect(() => {
    let stop = false;
    // Shablon hali tanlanmagan (yangi oqim): birinchi faol shablon, yoʻq boʻlsa neytral dizayn
    const first = slug ? Promise.resolve(slug) : api<{ items: { id: string }[] }>("/templates").then((r) => r.items[0]?.id ?? "");
    first
      .then((id) => api<DeckTheme>(`/templates/${encodeURIComponent(id)}/theme`))
      .then((x) => !stop && setTheme(x))
      .catch(() => !stop && setTheme(findDeckTheme(slug)));
    return () => {
      stop = true;
    };
  }, [slug]);

  const topic = String(job.input.topic ?? job.title);
  const subject = job.input.subject ? String(job.input.subject) : undefined;
  const deck = useMemo(
    (): TypedDeck | null => (theme ? { version: 2, title: topic, theme: theme.id, themeData: theme, slides: [{ kind: "title", data: { title: topic, ...(subject ? { subtitle: subject } : {}), meta: [] } }] } : null),
    [theme, topic, subject],
  );
  const status = job.status === "queued" ? t.tasks.status.queued : job.progress >= DRAWING_FROM ? t.tasks.drawing : t.tasks.writing;

  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-surface-2" data-testid="pending-cover">
      {deck ? <SlideView deck={deck} index={0} label={topic} /> : <div className="aspect-video w-full animate-pulse" />}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/55 px-3 py-2 text-sm text-white" role="status" aria-live="polite" data-testid="pending-status">
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        <span>{status}</span>
      </div>
    </div>
  );
}
