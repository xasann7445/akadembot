"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isTypedDeck, slideTitle, type AnyDeck } from "@akadembot/shared";
import { Modal } from "../modal";
import { usePreferences } from "../preferences";
import { getBearer, authHeaders } from "@/lib/telegram";
import { SlideView } from "../slide-view";

export function DeckView({ jobId, deck }: { jobId: string; deck: AnyDeck }) {
  const { t } = usePreferences();
  const [open, setOpen] = useState<number | null>(null);
  // Rasm faqat eski (layout) taqdimotlarda boʻlgan.
  const imageOf = (i: number): string | null => (isTypedDeck(deck) ? null : (deck.slides[i]?.image ?? null));
  const images = useMemo(() => (isTypedDeck(deck) ? [] : [...new Set(deck.slides.map((s) => s.image).filter((i): i is string => Boolean(i)))]), [deck]);
  // Mini App: rasm cookie siz, Bearer bilan yuklanib blob manzilga aylantiriladi.
  const [blobs, setBlobs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!getBearer()) return;
    let stop = false;
    const urls: string[] = [];
    for (const image of images) {
      fetch(`/api/jobs/${jobId}/images/${image}`, { headers: authHeaders() })
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (!blob || stop) return;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          setBlobs((current) => ({ ...current, [image]: url }));
        })
        .catch(() => {});
    }
    return () => {
      stop = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [jobId, images]);
  const imageUrl = (image?: string | null) => (image ? (getBearer() ? (blobs[image] ?? null) : `/api/jobs/${jobId}/images/${image}`) : null);
  const move = (by: number) => setOpen((i) => (i === null ? i : Math.min(deck.slides.length - 1, Math.max(0, i + by))));

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (by) setOpen((i) => (i === null ? i : Math.min(deck.slides.length - 1, Math.max(0, i + by))));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, deck.slides.length]);

  const current = open === null ? null : deck.slides[open]!;

  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">{t.tasks.preview}</h2>
      <ol className="grid gap-3 sm:grid-cols-2">
        {deck.slides.map((_, i) => (
          <li key={i}>
            <button type="button" onClick={() => setOpen(i)} aria-label={`${i + 1}. ${slideTitle(deck, i)}`} data-testid="slide" className="block w-full overflow-hidden rounded-xl border border-line transition-colors hover:border-brand">
              <SlideView deck={deck} index={i} imageUrl={imageUrl(imageOf(i))} />
            </button>
          </li>
        ))}
      </ol>

      <Modal open={open !== null} wide title={open === null ? "" : `${open + 1} / ${deck.slides.length}`} onClose={() => setOpen(null)}>
        {current && (
          <>
            <div className="overflow-hidden rounded-lg border border-line">
              <SlideView deck={deck} index={open!} imageUrl={imageUrl(imageOf(open!))} />
            </div>
            <div className="mt-3 flex items-start gap-3">
              <button type="button" onClick={() => move(-1)} disabled={open === 0} className="btn border border-line px-3" aria-label={t.wizard.back}>
                <ChevronLeft className="size-4" />
              </button>
              <p className="min-w-0 flex-1 text-sm text-muted">
                {current.notes && (
                  <>
                    <span className="font-semibold">{t.tasks.notes}: </span>
                    {current.notes}
                  </>
                )}
              </p>
              <button type="button" onClick={() => move(1)} disabled={open === deck.slides.length - 1} className="btn border border-line px-3" aria-label={t.wizard.next}>
                <ChevronRight className="size-4" />
              </button>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}
