"use client";

import { Check } from "lucide-react";
import { PREVIEW_KINDS, sampleSlides, type DeckTheme, type TemplateDto } from "@akadembot/shared";
import { usePreferences } from "../preferences";
import { Modal } from "../modal";
import { SlideView } from "../slide-view";

const PREVIEW_SLIDES = sampleSlides(PREVIEW_KINDS);

/**
 * Shablonning katta koʻrinishi: titul va 2 ta namuna slayd. Rasmlar admin shablonni saqlaganda serverda bir marta
 * yasalgan (keshlangan JPEG); rasm yoʻq boʻlsa brauzer shu shablon dizayni bilan chizadi. Telefonda ustma-ust.
 */
export function TemplatePreview({ item, theme, onChoose, onClose }: { item: TemplateDto | null; theme: DeckTheme | null; onChoose: (id: string) => void; onClose: () => void }) {
  const { t, locale } = usePreferences();
  const name = item ? item.name[locale] : "";
  return (
    <Modal open={item !== null} wide title={name} onClose={onClose}>
      {item && (
        <div className="space-y-3" data-testid="template-preview">
          {item.description && <p className="text-sm text-muted">{item.description}</p>}
          <p className="text-xs font-semibold text-muted">{t.wizard.previewSlides}</p>
          <ul className="grid max-h-[62vh] gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {PREVIEW_SLIDES.map((_, i) => (
              <li key={i} className="overflow-hidden rounded-lg border border-line">
                {item.previews?.[i] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.previews[i]} alt={`${name} — ${i + 1}`} className="block aspect-video h-auto w-full bg-surface-2 object-cover" data-testid="template-preview-image" />
                ) : theme ? (
                  <SlideView deck={{ version: 2, title: "", theme: theme.id, themeData: theme, slides: PREVIEW_SLIDES }} index={i} label={`${name} — ${i + 1}`} />
                ) : null}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn border border-line" data-testid="template-preview-close">
              {t.wizard.closePreview}
            </button>
            <button type="button" onClick={() => onChoose(item.id)} className="btn bg-brand text-on-brand hover:bg-brand-strong" data-testid="template-preview-choose">
              <Check className="size-4" aria-hidden="true" />
              {t.wizard.choose}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
