"use client";

import { RotateCcw } from "lucide-react";
import {
  SLIDE_FIELDS,
  SLIDE_TYPE_LABELS,
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  type AdminTemplateDto,
  type PlaceholderLimit,
  type SlideType,
  type TypePlaceholders,
} from "@akadembot/shared";

// Admin panel faqat oʻzbek tilida (DECISIONS.md).

export const CATEGORY_OPTIONS = TEMPLATE_CATEGORIES.map((c) => ({ value: c, label: TEMPLATE_CATEGORY_LABELS[c].uz }));
export const categoryLabel = (value: string | null) => (value && value in TEMPLATE_CATEGORY_LABELS ? TEMPLATE_CATEGORY_LABELS[value as keyof typeof TEMPLATE_CATEGORY_LABELS].uz : "—");

export const TIER_LABEL: Record<string, string> = { standard: "Standart", premium: "Premium", both: "Standart + Premium" };

/** Jadvaldagi holat: faol/nofaol, import jarayoni yoki xato. */
export function statusOf(t: Pick<AdminTemplateDto, "status" | "enabled">): { label: string; className: string } {
  if (t.status === "processing") return { label: "Import qilinmoqda…", className: "bg-surface-2 text-muted" };
  if (t.status === "failed") return { label: "Xato", className: "bg-red-100 text-red-700" };
  return t.enabled ? { label: "Faol", className: "bg-brand-soft text-brand-strong" } : { label: "Nofaol", className: "bg-surface-2 text-muted" };
}

export function StatusBadge({ template }: { template: Pick<AdminTemplateDto, "status" | "enabled"> }) {
  const s = statusOf(template);
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.className}`}>{s.label}</span>;
}

export const dateOf = (iso: string) => new Date(iso).toLocaleDateString("ru-RU");

function NumField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <label className="block space-y-0.5 text-xs text-muted">
      {label}
      <input
        type="number"
        inputMode="numeric"
        className="field w-full min-w-[4.5rem] py-1.5 text-sm"
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))));
        }}
      />
    </label>
  );
}

const KIND_NOTE: Record<string, string> = {
  line: "bitta matn",
  list: "bandlar roʻyxati",
  row: "ustun nomlari",
  cells: "jadval kataklari",
};

/** Bitta tur uchun maydon limitlari: qoʻlda tahrirlanadi, "Standartga qaytarish" hisoblangan qiymatni tiklaydi. */
export function LimitsEditor({ type, value, defaults, onChange }: { type: SlideType; value: TypePlaceholders; defaults: TypePlaceholders; onChange: (next: TypePlaceholders) => void }) {
  const set = (name: string, patch: Partial<PlaceholderLimit>) => onChange({ ...value, [name]: { ...value[name]!, ...patch } });
  return (
    <div className="space-y-3" data-testid={`limits-${type}`}>
      {SLIDE_FIELDS[type].map((spec) => {
        const limit = value[spec.name];
        if (!limit) return null;
        return (
          <fieldset key={spec.name} className="rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-semibold">
              {spec.label} <code className="font-normal text-muted">{`{{${spec.name}}}`}</code>
            </legend>
            <p className="mb-2 text-xs text-muted">
              {KIND_NOTE[spec.kind]} · quti {limit.width}×{limit.height} dyuym · hisob shrifti {limit.fontSize} pt
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <NumField label="Belgi (har biri)" value={limit.maxChars} min={1} max={2000} onChange={(n) => set(spec.name, { maxChars: n })} />
              <NumField label="Qator (jami)" value={limit.maxLines} min={1} max={40} onChange={(n) => set(spec.name, { maxLines: n })} />
              <NumField label="Eng koʻp band" value={limit.maxItems} min={1} max={20} onChange={(n) => set(spec.name, { maxItems: n })} />
              <NumField label="Eng kam band" value={limit.minItems} min={0} max={20} onChange={(n) => set(spec.name, { minItems: n })} />
              <NumField label="Min. shrift (pt)" value={limit.minFontSize} min={14} max={60} onChange={(n) => set(spec.name, { minFontSize: n })} />
            </div>
          </fieldset>
        );
      })}
      <button type="button" className="btn border border-line" onClick={() => onChange(defaults)}>
        <RotateCcw className="size-4" aria-hidden="true" /> Standart limitlarga qaytarish
      </button>
    </div>
  );
}

export const TYPE_ORDER = Object.keys(SLIDE_TYPE_LABELS) as SlideType[];
export { SLIDE_TYPE_LABELS };
