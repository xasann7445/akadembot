"use client";

import { useState } from "react";
import { Check, Search, Shuffle } from "lucide-react";
import {
  CONTENT_LANGUAGES,
  DECK_THEMES,
  DOC_THEMES,
  RANDOM_TEMPLATE,
  SAMPLE_SLIDES,
  type DocTheme,
  type WizardStep,
} from "@akadembot/shared";
import { usePreferences } from "../preferences";
import { SlideView } from "../slide-view";
import { SoonBadge } from "../ui";

const tile = (active: boolean) =>
  `relative rounded-xl border text-left transition-colors ${active ? "border-brand bg-brand-soft" : "border-line hover:border-brand"}`;

export function Choices({
  step,
  value,
  onChange,
}: {
  step: WizardStep;
  value: string | string[] | undefined;
  onChange: (value: string | string[]) => void;
}) {
  const { locale } = usePreferences();
  const multi = step.type === "multi-choice";
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const pick = (v: string) => {
    if (!multi) return onChange(v);
    onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  };
  return (
    <div className="grid gap-2 sm:grid-cols-2" role={multi ? "group" : "radiogroup"}>
      {step.options!.map((option) => {
        const active = selected.includes(option.value);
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
            </span>
            {option.hint && <span className="mt-0.5 block text-sm text-muted">{option.hint[locale]}</span>}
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
  const { t, locale } = usePreferences();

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

  return (
    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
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
      {DECK_THEMES.map((theme) => (
        <button key={theme.id} type="button" role="radio" aria-checked={value === theme.id} aria-label={theme.name[locale]} onClick={() => onChange(theme.id)} className={`${tile(value === theme.id)} p-2`}>
          <span className="grid grid-cols-3 gap-1">
            {SAMPLE_SLIDES.map((slide, i) => (
              <span key={i} className="overflow-hidden rounded border border-line">
                <SlideView slide={slide} theme={theme} index={i + 1} label="" />
              </span>
            ))}
          </span>
          <span className="mt-2 block text-sm font-semibold">{theme.name[locale]}</span>
        </button>
      ))}
    </div>
  );
}
