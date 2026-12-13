"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AlertTriangle } from "lucide-react";
import { KIND_OFF, deckWarnings, isTypedDeck, slideTitle, type AnyDeck } from "@akadembot/shared";
import { fill } from "@/lib/i18n";
import { Modal } from "../modal";
import { usePreferences } from "../preferences";
import { getBearer, authHeaders } from "@/lib/telegram";
import { SlideView } from "../slide-view";
import { SlideEditor, useOverrides } from "./slide-editor";
import { DesktopEditor } from "./desktop-editor";

export function DeckView({ jobId, deck: given, locked = false }: { jobId: string; deck: AnyDeck; locked?: boolean }) {
  const { t } = usePreferences();
  // Qoʻlda tahrir (override) faqat yangi turdagi taqdimotlarda; eski taqdimotlar avvalgidek.
  const typed = isTypedDeck(given);
  const ovs = useOverrides(jobId, typed ? given.overrides : undefined);
  const deck = useMemo((): AnyDeck => (typed ? { ...given, overrides: ovs.ov } : given), [given, typed, ovs.ov]);
  // Keng ekran + sichqoncha: toʻliq ekran tahrirlagich; telefon va Mini App: oddiy modal tahrirlagich
  const [wide, setWide] = useState(false);
  const [pro, setPro] = useState<number | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (pointer: fine)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const close = () => {
    setOpen(null);
    void ovs.flush();
  };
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
  // Matn shablon hududiga sigʻmagan slaydlar (shablon almashtirilganda yoki tor hududli shablonda)
  const warned = useMemo(() => deckWarnings(deck), [deck]);
  const overflow = useMemo(() => new Set(warned.map((w) => w.index)), [warned]);
  // Shablon bu turni oʻchirgan: slayd oddiy roʻyxat koʻrinishida
  const kindOff = useMemo(() => new Set(warned.filter((w) => w.warnings.includes(KIND_OFF)).map((w) => w.index)), [warned]);

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{t.tasks.preview}</h2>
        {wide && !locked && isTypedDeck(given) && (
          <button type="button" className="btn border border-line" onClick={() => setPro(open ?? 0)} data-testid="open-editor">
            {t.tasks.ed.open}
          </button>
        )}
      </div>
      {pro !== null && isTypedDeck(given) && <DesktopEditor deck={given} state={ovs} start={pro} onClose={() => setPro(null)} />}
      {overflow.size > 0 && (
        <p role="status" className="mb-3 flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300" data-testid="deck-overflow">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {fill(t.tasks.overflowNote, { n: String(overflow.size) })}
        </p>
      )}
      <ol className="grid gap-3 sm:grid-cols-2">
        {deck.slides.map((_, i) => (
          <li key={i}>
            <button type="button" onClick={() => setOpen(i)} aria-label={`${i + 1}. ${slideTitle(deck, i)}`} data-testid="slide" className={`relative block w-full overflow-hidden rounded-xl border transition-colors hover:border-brand ${overflow.has(i) ? "border-amber-500" : "border-line"}`}>
              <SlideView deck={deck} index={i} imageUrl={imageUrl(imageOf(i))} />
              {overflow.has(i) && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-0.5 text-xs font-semibold text-black" data-testid="slide-overflow">
                  <AlertTriangle className="size-3" aria-hidden="true" />
                  {kindOff.has(i) ? "Bu shablonda bu tur yoʻq, oddiy roʻyxat koʻrinishida" : t.tasks.overflowBadge}
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>

      <Modal open={open !== null} wide title={open === null ? "" : `${open + 1} / ${deck.slides.length}`} onClose={close}>
        {current && (
          <>
            {isTypedDeck(given) && !locked ? (
              <SlideEditor deck={given} index={open!} state={ovs} imageUrl={null} />
            ) : (
              <div className="overflow-hidden rounded-lg border border-line">
                <SlideView deck={deck} index={open!} imageUrl={imageUrl(imageOf(open!))} />
              </div>
            )}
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
