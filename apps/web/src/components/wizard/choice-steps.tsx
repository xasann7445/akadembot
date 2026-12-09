"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, Shuffle } from "lucide-react";
import {
  formatSom,
  CONTENT_LANGUAGES,
  DOC_THEMES,
  findDeckTheme,
  RANDOM_TEMPLATE,
  PREVIEW_KINDS,
  sampleSlides,
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  type TemplateCategory,
  type DocTheme,
  type TemplateDto,
  type Settings,
  type SettingKey,
  type WizardStep,
} from "@akadembot/shared";
import { api } from "@/lib/api";
import { usePreferences } from "../preferences";
import { SlideView } from "../slide-view";
import { SoonBadge } from "../ui";
import { TemplatePreview } from "./template-preview";

/** Rasmsiz shablon uchun namunaviy slaydlar (titul, kartalar, taqqoslash). */
const PREVIEW_SLIDES = sampleSlides(PREVIEW_KINDS);

const tile = (active: boolean) =>
  `relative rounded-xl border text-left transition-colors ${active ? "border-brand bg-brand-soft" : "border-line hover:border-brand"}`;

export function Choices({
  step,
  value,
  onChange,
  prices,
}: {
  step: WizardStep;
  value: string | string[] | undefined;
  onChange: (value: string | string[]) => void;
  prices?: Settings | null;
}) {
  const { locale, t } = usePreferences();
  const multi = step.type === "multi-choice";
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const pick = (v: string) => {
    if (!multi) return onChange(v);
    onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  };
  const compare = step.options!.some((o) => o.features);
  const options = step.options!;
  return (
    <div className={`grid gap-2 ${compare ? "sm:grid-cols-2 sm:items-stretch" : "sm:grid-cols-2"}`} role={multi ? "group" : "radiogroup"}>
      {options.map((option) => {
        const active = selected.includes(option.value);
        const price = option.priceKey && prices ? prices[option.priceKey as SettingKey] : null;
        return (
          <button
            key={option.value}
            type="button"
            role={multi ? "checkbox" : "radio"}
            aria-checked={active}
            disabled={option.soon}
            onClick={() => pick(option.value)}
            className={`${tile(active)} min-h-14 p-4 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-line`}
          >
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {option.label[locale]}
              {option.soon && <SoonBadge />}
              {price != null && (
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-sm font-bold text-brand tabular-nums" data-testid={`option-price-${option.value}`}>
                  {formatSom(price)} {t.common.som}
                </span>
              )}
            </span>
            {option.hint && <span className="mt-0.5 block text-sm text-muted">{option.hint[locale]}</span>}
            {option.features && (
              <ul className="mt-2 space-y-1.5 text-sm">
                {option.features.map((feature) => (
                  <li key={feature[locale]} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                    <span>{feature[locale]}</span>
                  </li>
                ))}
              </ul>
            )}
            {active && <Check className="absolute right-3 top-3 size-4 text-brand" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

export function Languages({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = usePreferences();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const list = CONTENT_LANGUAGES.filter(
    (l) => !q || l.native.toLowerCase().includes(q) || l.english.toLowerCase().includes(q),
  );
  return (
    <>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-4 size-4 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.wizard.searchLanguage}
          aria-label={t.wizard.searchLanguage}
          className="field pl-9!"
        />
      </div>
      {list.length === 0 && <p className="p-4 text-center text-muted">{t.wizard.nothingFound}</p>}
      <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3" role="radiogroup">
        {list.map((l) => (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={l.code === value}
            onClick={() => onChange(l.code)}
            className={`${tile(l.code === value)} min-h-11 px-3 py-2 text-sm font-medium`}
          >
            {l.native}
          </button>
        ))}
      </div>
    </>
  );
}

function DocPreview({ theme }: { theme: DocTheme }) {
  const color = `#${theme.headingColor}`;
  const lines = (widths: string[]) =>
    widths.map((width, i) => <span key={i} className="block h-1 rounded bg-gray-300" style={{ width }} />);
  return (
    <span className="block aspect-[3/4] w-full rounded-md bg-white p-2 shadow-sm" aria-hidden="true">
      <span className={`flex h-full flex-col gap-1 p-2 ${theme.frame ? "border-4 border-double border-gray-700" : ""}`}>
        <span
          className={`block text-[9px] font-bold leading-tight ${theme.centeredHeadings ? "text-center" : "text-left"}`}
          style={{ color, fontFamily: "Times New Roman, serif" }}
        >
          {theme.upperHeadings ? "KIRISH" : "Kirish"}
        </span>
        {theme.rule && <span className="block h-0.5" style={{ background: color }} />}
        {lines(["100%", "94%", "98%", "70%"])}
        <span className="mt-2 block h-1.5 w-1/2 rounded" style={{ background: color, alignSelf: theme.centeredHeadings ? "center" : "flex-start" }} />
        {lines(["96%", "100%", "88%", "92%", "60%"])}
      </span>
    </span>
  );
}

export function Templates({ step, value, onChange }: { step: WizardStep; value: string; onChange: (value: string) => void }) {
  const { locale } = usePreferences();

  if (step.templates === "document") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup">
        {DOC_THEMES.map((theme) => (
          <button key={theme.id} type="button" role="radio" aria-checked={value === theme.id} onClick={() => onChange(theme.id)} className={`${tile(value === theme.id)} p-2`}>
            <DocPreview theme={theme} />
            <span className="mt-2 block text-sm font-semibold">{theme.name[locale]}</span>
            <span className="block text-xs text-muted">{theme.text[locale]}</span>
          </button>
        ))}
      </div>
    );
  }

  return <DeckTemplates value={value} onChange={onChange} />;
}

/** Taqdimot shablonlari serverdan: faqat admin yuklagan, tayyor va yoqilganlar. */
export function DeckTemplates({ value, onChange, random = true, hide }: { value: string; onChange: (value: string) => void; random?: boolean; hide?: string }) {
  const { t, locale } = usePreferences();
  const [items, setItems] = useState<TemplateDto[] | null>(null);
  // Karta bosilsa katta koʻrinish ochiladi; «Tanlash» bosilgandagina tanlanadi.
  const [viewing, setViewing] = useState<TemplateDto | null>(null);
  useEffect(() => {
    let stop = false;
    api<{ items: TemplateDto[] }>("/templates")
      .then((r) => !stop && setItems(r.items))
      .catch(() => !stop && setItems([]));
    return () => {
      stop = true;
    };
  }, []);
  const groups = useMemo(() => {
    const by = new Map<string, TemplateDto[]>();
    for (const item of items ?? []) {
      if (item.id === hide) continue;
      const key = item.category && item.category in TEMPLATE_CATEGORY_LABELS ? item.category : "other";
      by.set(key, [...(by.get(key) ?? []), item]);
    }
    const order = [...TEMPLATE_CATEGORIES, "other"] as string[];
    return [...by.entries()].sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
  }, [items, hide]);
  // Admin hali shablon qoʻshmagan: tanlov oʻrniga tushunarli xabar (ish yaratilmaydi, pul yechilmaydi).
  if (items && items.length === 0) {
    return (
      <p role="status" className="rounded-xl border border-line bg-surface-2 p-4 text-sm" data-testid="no-templates">
        {t.wizard.noTemplates}
      </p>
    );
  }
  const viewingTheme = viewing ? { ...findDeckTheme(viewing.id), name: viewing.name, previews: viewing.previews ?? undefined } : null;
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
      <TemplatePreview
        item={viewing}
        theme={viewingTheme}
        onClose={() => setViewing(null)}
        onChoose={(id) => {
          setViewing(null);
          onChange(id);
        }}
      />
      {random && (
        <button
          type="button"
          role="radio"
          aria-checked={value === RANDOM_TEMPLATE}
          onClick={() => onChange(RANDOM_TEMPLATE)}
          className={`${tile(value === RANDOM_TEMPLATE)} flex items-center gap-3 p-4 sm:col-span-2`}
        >
          <Shuffle className="size-6 text-brand" aria-hidden="true" />
          <span>
            <span className="block font-semibold">{t.wizard.random}</span>
            <span className="block text-sm text-muted">{t.wizard.randomText}</span>
          </span>
        </button>
      )}
      {groups.map(([category, list]) => (
        <div key={category} className="sm:col-span-2" role="group" aria-label={category === "other" ? undefined : TEMPLATE_CATEGORY_LABELS[category as TemplateCategory][locale]} data-category={category}>
          {groups.length > 1 && <h3 className="mb-2 mt-2 text-sm font-semibold text-muted">{category === "other" ? "…" : TEMPLATE_CATEGORY_LABELS[category as TemplateCategory][locale]}</h3>}
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((item) => {
              const theme = { ...findDeckTheme(item.id), name: item.name, previews: item.previews ?? undefined };
              return (
                <button key={item.id} type="button" role="radio" aria-checked={value === item.id} aria-label={theme.name[locale]} aria-haspopup="dialog" onClick={() => setViewing(item)} className={`${tile(value === item.id)} p-2`}>
                  <span className="grid grid-cols-3 gap-1">
                    {theme.previews
                      ? theme.previews.map((src) => (
                          <span key={src} className="overflow-hidden rounded border border-line">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={src} alt="" loading="lazy" className="block h-auto w-full" />
                          </span>
                        ))
                      : PREVIEW_SLIDES.map((_, i) => (
                          <span key={i} className="overflow-hidden rounded border border-line">
                            <SlideView deck={{ version: 2, title: "", theme: theme.id, themeData: theme, slides: PREVIEW_SLIDES }} index={i} label="" />
                          </span>
                        ))}
                  </span>
                  <span className="mt-2 block text-sm font-semibold">{theme.name[locale]}</span>
                  {item.description && <span className="block text-xs text-muted">{item.description}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
