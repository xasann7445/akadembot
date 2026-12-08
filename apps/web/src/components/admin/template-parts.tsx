"use client";

import { TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABELS, type AdminTemplateDto } from "@akadembot/shared";

// Admin panel faqat oʻzbek tilida (DECISIONS.md).

export const CATEGORY_OPTIONS = TEMPLATE_CATEGORIES.map((c) => ({ value: c, label: TEMPLATE_CATEGORY_LABELS[c].uz }));
export const categoryLabel = (value: string | null) => (value && value in TEMPLATE_CATEGORY_LABELS ? TEMPLATE_CATEGORY_LABELS[value as keyof typeof TEMPLATE_CATEGORY_LABELS].uz : "—");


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

/** Oʻchirish oynasi matni: shablon butunlay oʻchadi; eski taqdimotlar fayllari qoladi. */
export function DeleteNote({ name, usedBy }: { name: string; usedBy: number }) {
  return (
    <div className="mb-4 space-y-2" data-testid="delete-note">
      <p>
        <b>«{name}»</b> shabloni roʻyxatdan, bazadan va serverdagi fayllari (asl .pptx, rasmlar, previewlar) bilan butunlay oʻchiriladi. Bu amalni qaytarib boʻlmaydi.
      </p>
      {usedBy > 0 && (
        <p className="text-sm text-muted">
          U {usedBy} ta taqdimotda ishlatilgan: ularning .pptx va .pdf fayllari yuklab olinadi, saytda esa neytral dizaynda koʻrinadi.
        </p>
      )}
    </div>
  );
}
