"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Download, Eye, EyeOff, RefreshCw, RotateCcw, Save, Trash2, Upload } from "lucide-react";
import {
  COLOR_ROLES,
  FONT_OPTIONS,
  MIN_SAFE,
  PREVIEW_KINDS,
  AI_BODY_KINDS,
  MIN_ENABLED_KINDS,
  SLIDE_DEFS,
  SLIDE_H,
  SLIDE_W,
  layoutToSvg,
  SLIDE_KINDS,
  fitLimits,
  contrast,
  editableOf,
  fromHsl,
  paletteFor,
  renderDeckSlide,
  safeFor,
  safeProblem,
  sampleSlides,
  toHsl,
  type ColorMap,
  type DeckTheme,
  type ElementOverride,
  type TemplateColors,
  type AdminTemplateDetailDto,
  type AdminTemplateDto,
  type SafeArea,
  type SlideKind,
  type StoredTemplateDesign,
  type TypedDeck,
} from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { downloadFile, sendFile } from "@/lib/upload";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { CATEGORY_OPTIONS, DeleteNote, StatusBadge } from "@/components/admin/template-parts";
import { Modal } from "@/components/modal";
import { ColorPanel, ColorPickArea, type Picked } from "@/components/admin/color-picker";
import { SafeAreaEditor } from "@/components/admin/safe-area-editor";
import { DesktopEditor } from "@/components/results/desktop-editor";
import { assetUrl } from "@/components/slide-view";
import { patched, useOverrides } from "@/components/results/slide-editor";
import { SlideView } from "@/components/slide-view";
import { ErrorNote, LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

type Detail = AdminTemplateDto & AdminTemplateDetailDto;

export default function TemplatePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: d, failed, reload } = useLoad<Detail>(`/admin/templates/${id}`);
  const { busy, error, run } = useAction(reload);
  const [remove, setRemove] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const refresh = useCallback(() => void reload(), [reload]);

  // Import tugaguncha holat avtomatik yangilanadi.
  const processing = d?.status === "processing";
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, [processing, refresh]);

  if (failed) return <LoadError onRetry={refresh} />;
  if (!d) return <SkeletonList rows={4} />;

  return (
    <div className="max-w-5xl space-y-5">
      <Link href="/admin/templates" className="inline-flex items-center gap-1 text-sm text-muted hover:text-brand">
        <ArrowLeft className="size-4" aria-hidden="true" /> Barcha shablonlar
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>{d.name}</PageTitle>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge template={d} />
          {d.status === "ready" && (
            <button
              type="button"
              disabled={busy}
              className="btn border border-line"
              data-testid="toggle-enabled"
              onClick={() => void run(() => api(`/admin/templates/${d.id}`, { method: "PATCH", body: { enabled: !d.enabled } }))}
            >
              {d.enabled ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
              {d.enabled ? "Nofaol qilish" : "Faollashtirish"}
            </button>
          )}
        </div>
      </div>
      <ActionError code={error} />

      {d.status === "processing" && (
        <p className="card flex items-center gap-2 p-4 text-sm" role="status" data-testid="processing">
          <Spinner /> Fayl tahlil qilinmoqda: fon slaydlari va ranglar olinmoqda…
        </p>
      )}
      {d.status === "failed" && (
        <div className="card space-y-2 p-4" role="alert">
          <p className="text-red-600">{d.error ?? "Import xatosi."}</p>
          <button type="button" disabled={busy} className="btn border border-line" onClick={() => void run(() => api(`/admin/templates/${d.id}/retry`, { method: "POST", body: {} }))}>
            <RefreshCw className="size-4" aria-hidden="true" /> Qayta urinish
          </button>
        </div>
      )}

      <MetaForm d={d} busy={busy} onSave={(body) => run(() => api(`/admin/templates/${d.id}`, { method: "PATCH", body }))} />

      <FileSection d={d} onDone={refresh} />

      {d.status === "ready" && <DesignSection d={d} onSaved={refresh} />}

      <section className="card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-semibold">Shablonni oʻchirish</h2>
          <p className="text-sm text-muted">Shablon fayllari bilan butunlay oʻchadi. Faqat yashirish uchun «Nofaol qilish» tugmasidan foydalaning.</p>
        </div>
        <button type="button" disabled={busy || d.status === "processing"} className="btn border border-line text-red-600" data-testid="delete-template" onClick={() => setRemove(true)}>
          <Trash2 className="size-4" aria-hidden="true" /> Oʻchirish
        </button>
      </section>

      <Modal open={remove} title="Shablonni oʻchirish" onClose={() => setRemove(false)}>
        <DeleteNote name={d.name} usedBy={d.usedBy} />
        <ErrorNote code={deleteError} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn border border-line" onClick={() => setRemove(false)}>
            Bekor qilish
          </button>
          <button
            type="button"
            disabled={deleting}
            className="btn bg-red-600 text-white"
            data-testid="confirm-delete"
            onClick={() => {
              setDeleting(true);
              setDeleteError(null);
              api(`/admin/templates/${d.id}`, { method: "DELETE" })
                .then(() => router.push("/admin/templates"))
                .catch((e: unknown) => setDeleteError(errorCode(e)))
                .finally(() => setDeleting(false));
            }}
          >
            {deleting && <Spinner />}
            Ha, butunlay oʻchirish
          </button>
        </div>
      </Modal>
    </div>
  );
}

function MetaForm({ d, busy, onSave }: { d: Detail; busy: boolean; onSave: (body: object) => Promise<boolean> }) {
  const initial = useMemo(
    () => ({ name: d.name, description: d.description ?? "", category: d.category ?? "minimal", position: String(d.position), source: d.source ?? "", license: d.license ?? "", author: d.author ?? "" }),
    [d],
  );
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(false);
  useEffect(() => setForm(initial), [initial]);
  const set = (k: string) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = {
      name: form.name,
      description: form.description || null,
      category: form.category,
      position: Number(form.position) || 0,
      source: form.source || null,
      license: form.license || null,
      author: form.author || null,
    };
    setSaved(await onSave(body));
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="card space-y-3 p-5" aria-label="Asosiy maʼlumotlar">
      <h2 className="font-semibold">Asosiy maʼlumotlar</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          Nomi
          <input className="field" value={form.name} maxLength={80} onChange={set("name")} required data-testid="meta-name" />
        </label>
        <label className="space-y-1 text-sm">
          Kategoriya
          <select className="field" value={form.category} onChange={set("category")} data-testid="meta-category">
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          Tartib raqami (kichigi birinchi)
          <input className="field" type="number" min={0} max={100000} value={form.position} onChange={set("position")} data-testid="meta-position" />
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          Tavsif
          <input className="field" value={form.description} maxLength={500} onChange={set("description")} data-testid="meta-description" />
        </label>
        <label className="space-y-1 text-sm">
          Manba (havola)
          <input className="field" value={form.source} maxLength={300} onChange={set("source")} />
        </label>
        <label className="space-y-1 text-sm">
          Litsenziya
          <input className="field" value={form.license} maxLength={200} onChange={set("license")} />
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          Muallif
          <input className="field" value={form.author} maxLength={120} onChange={set("author")} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="btn bg-brand text-on-brand" data-testid="meta-save">
          <Save className="size-4" aria-hidden="true" /> Saqlash
        </button>
        {saved && (
          <span role="status" className="text-sm text-brand-strong">
            Saqlandi
          </span>
        )}
      </div>
    </form>
  );
}

function FileSection({ d, onDone }: { d: Detail; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!/\.pptx$/i.test(file.name)) return setError("template_not_pptx");
    if (!window.confirm("Fayl almashtirilsa fonlar qayta olinadi (ranglar va xavfsiz hudud saqlanadi), shablon nofaol boʻladi. Davom etasizmi?")) return;
    const form = new FormData();
    form.set("file", file);
    setProgress(0);
    try {
      await sendFile(`/api/admin/template-upload/${d.id}`, "PUT", form, setProgress);
      onDone();
    } catch (e) {
      setError(errorCode(e) === "server_error" ? (e as Error).message : errorCode(e));
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <section className="card space-y-3 p-5" aria-label="Fayl">
      <h2 className="font-semibold">Fayl</h2>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={progress !== null || d.status === "processing"} className="btn border border-line" onClick={() => input.current?.click()} data-testid="replace-file">
          {progress !== null ? <Spinner /> : <Upload className="size-4" aria-hidden="true" />}
          {progress !== null ? `Yuklanmoqda… ${progress}%` : "Faylni almashtirish"}
        </button>
        <input ref={input} type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" className="sr-only" aria-label="Yangi PPTX fayl" data-testid="replace-input" onChange={(e) => void pick(e.target.files?.[0])} />
        {d.status === "ready" && (
          <button type="button" disabled={d.status !== "ready"} className="btn border border-line" onClick={() => void api(`/admin/templates/${d.id}/reanalyze`, { method: "POST", body: {} }).then(onDone)}>
            <RefreshCw className="size-4" aria-hidden="true" /> Qayta tahlil
          </button>
        )}
      </div>
      <ErrorNote code={error} />
      <p className="text-sm text-muted">Faylda faqat fon kerak: 1-slayd titul (va «Rahmat») foni, 2-slayd oddiy fon. Boshqa slayd tanlash mumkin (pastda).</p>
    </section>
  );
}

type ColorKey = "text" | "title" | "accent" | "accent2" | "accent3";
type FontKey = "headFont" | "bodyFont";
type AreaKey = "safe" | "coverSafe";
interface DesignForm {
  text: string | null;
  title: string | null;
  accent: string | null;
  accent2: string | null;
  accent3: string | null;
  headFont: string | null;
  bodyFont: string | null;
  panel: boolean;
  colors: TemplateColors;
  /** Har slayd turi uchun element sozlamalari */
  elements: Record<string, Record<string, ElementOverride>>;
  /** Shablon bezaklari (titul/kontent maketi): { decor-N: override } */
  /** Shu shablonda oʻchirilgan slayd turlari */
  disabledTypes: string[];
  decor: { cover?: Record<string, ElementOverride>; content?: Record<string, ElementOverride> };
  safe: SafeArea | null;
  coverSafe: SafeArea | null;
  coverSlide: number | null;
  contentSlide: number | null;
}

const COLORS: { key: ColorKey; label: string }[] = [
  { key: "title", label: "Sarlavha rangi" },
  { key: "text", label: "Matn rangi" },
  { key: "accent", label: "1-urgʻu rangi" },
  { key: "accent2", label: "2-urgʻu rangi" },
  { key: "accent3", label: "3-urgʻu rangi" },
];
const FONTS: { key: FontKey; label: string }[] = [
  { key: "headFont", label: "Sarlavha shrifti" },
  { key: "bodyFont", label: "Matn shrifti" },
];
/** Amaldagi (avtomatik) qiymat: urgʻu ranglari fondan, shriftlar shablondan. */
const effectiveColor = (d: Detail, key: ColorKey): string =>
  key === "accent2" ? (d.effective.accents[1] ?? d.effective.accent) : key === "accent3" ? (d.effective.accents[2] ?? d.effective.accents[1] ?? d.effective.accent) : d.effective[key];
const AREAS: { key: AreaKey; label: string; note: string }[] = [
  { key: "safe", label: "Kontent slaydlari", note: "Bezaklar (ramka, rasm) ustiga matn chiqmasligi uchun" },
  { key: "coverSafe", label: "Titul va «Rahmat»", note: "Berilmasa kontentniki ishlatiladi" },
];
const AREA_FIELDS: { k: keyof SafeArea; label: string }[] = [
  { k: "x", label: "Chapdan %" },
  { k: "y", label: "Yuqoridan %" },
  { k: "w", label: `Kenglik % (≥${MIN_SAFE.w})` },
  { k: "h", label: `Balandlik % (≥${MIN_SAFE.h})` },
];

const formOf = (design: StoredTemplateDesign): DesignForm => ({
  text: design.text ?? null,
  title: design.title ?? null,
  accent: design.accent ?? null,
  accent2: design.accent2 ?? null,
  accent3: design.accent3 ?? null,
  headFont: design.headFont ?? null,
  bodyFont: design.bodyFont ?? null,
  panel: design.panel ?? false,
  colors: design.colors ?? {},
  elements: design.elements ?? {},
  decor: design.decor ?? {},
  disabledTypes: design.disabledTypes ?? [],
  safe: design.safe ?? null,
  coverSafe: design.coverSafe ?? null,
  coverSlide: design.coverSlide ?? null,
  contentSlide: design.contentSlide ?? null,
});

const kindLabel = (kind: SlideKind) => SLIDE_DEFS[kind].label;
const isCover = (kind: SlideKind) => kind === "title" || kind === "thanks";
/** Ranglar titul («Rahmat» bilan) va kontent slaydlari uchun alohida saqlanadi */
type Scope = "cover" | "content";
const scopeOf = (kind: SlideKind): Scope => (isCover(kind) ? "cover" : "content");

/** Admin sozlamalari: matn ranglari, xavfsiz hudud (foizda), fon slaydlari; namuna slaydlarda darhol koʻrinadi. */
const TEXT_ROLES = ["title", "subhead", "text", "badgeText"];
const SHAPE_ROLES = ["titleRule", "badge", "cardLine", "divider", "bullet", "table", "chart"];
/** Aksent ranglardan kelib chiqmaydigan (oʻzi alohida hisoblanadigan) belgi rollari */
const SHAPE_ROLES_OWN = ["divider", "bullet"];
const roleOf = (key: string) => key.split(".")[0]!;
const stripRoles = (m: ColorMap | undefined, roles: string[]): ColorMap => Object.fromEntries(Object.entries(m ?? {}).filter(([k]) => !roles.includes(roleOf(k))));
type BulkKeys = "text" | "title" | "accent" | "accent2" | "accent3" | "colors" | "elements";

/**
 * Ommaviy rang: hamma matn (A) yoki hamma belgi/shakl (B) bir rangga. Faqat shablon darajasi (design) oʻzgaradi;
 * foydalanuvchi taqdimotlaridagi override larga tegilmaydi. Saqlanmagan formada: «Saqlash» bilan yoziladi, «Bekor qilish» qaytaradi.
 */
function BulkColors({ form, d, theme, kind, change, onApplied }: { form: DesignForm; d: Detail; theme: DeckTheme; kind: SlideKind; change: (p: Partial<DesignForm>) => void; onApplied: () => void }) {
  const [textHex, setTextHex] = useState("#333333");
  const [shapeHex, setShapeHex] = useState("#0E6E5C");
  const [scope, setScope] = useState<"all" | "kind">("all");
  const [tones, setTones] = useState(false);
  const [ask, setAsk] = useState<"text" | "shape" | null>(null);
  const [undo, setUndo] = useState<Pick<DesignForm, BulkKeys> | null>(null);
  const hexOf = (v: string) => v.replace("#", "").toUpperCase();
  const bg = theme.premium?.content.bg ?? theme.bg;
  const weak = (v: string) => contrast(hexOf(v), bg) < 4.5;

  // Tanlangan tur elementlari (faqat «tanlangan turga» doirasi uchun)
  const kindEls = useMemo(() => editableOf(renderDeckSlide({ version: 2, title: "", theme: theme.id, themeData: theme, slides: sampleSlides([kind]) }, 0)), [theme, kind]);

  const countText = () =>
    scope === "all"
      ? (["cover", "content"] as const).reduce((n, s) => n + Object.keys(form.colors[s] ?? {}).filter((k) => TEXT_ROLES.includes(roleOf(k))).length, 0) + Object.values(form.elements).reduce((n, m) => n + Object.values(m).filter((o) => o.color).length, 0)
      : Object.values(form.elements[kind] ?? {}).filter((o) => o.color).length;

  const snapshot = (): Pick<DesignForm, BulkKeys> => ({ text: form.text, title: form.title, accent: form.accent, accent2: form.accent2, accent3: form.accent3, colors: form.colors, elements: form.elements });
  const setRoles = (colors: TemplateColors, roles: string[], hex: string): TemplateColors => {
    const out: TemplateColors = {};
    for (const s of ["cover", "content"] as const) out[s] = { ...stripRoles(colors[s], roles), ...Object.fromEntries(roles.map((r) => [r, hex])) };
    return out;
  };
  const patchEls = (els: DesignForm["elements"], k: string, fn: (o: ElementOverride, id: string) => ElementOverride | undefined, ids?: string[]) => {
    const cur = { ...(els[k] ?? {}) };
    for (const id of ids ?? Object.keys(cur)) {
      const n = fn(cur[id] ?? {}, id);
      if (n && Object.keys(n).length) cur[id] = n;
      else delete cur[id];
    }
    const next = { ...els };
    if (Object.keys(cur).length) next[k] = cur;
    else delete next[k];
    return next;
  };

  const applyText = () => {
    const hex = hexOf(textHex);
    setUndo(snapshot());
    if (scope === "all") {
      let elements = form.elements;
      for (const k of Object.keys(form.elements)) elements = patchEls(elements, k, ({ color: _c, ...o }) => o);
      change({ text: hex, title: hex, colors: setRoles(form.colors, TEXT_ROLES, hex), elements });
    } else {
      const ids = kindEls.filter((e) => e.kind === "text").map((e) => e.id!);
      change({ elements: patchEls(form.elements, kind, (o) => ({ ...o, color: hex }), ids) });
    }
    setAsk(null);
    onApplied();
  };

  const applyShapes = () => {
    const hex = hexOf(shapeHex);
    setUndo(snapshot());
    if (scope === "all") {
      let elements = form.elements;
      for (const k of Object.keys(form.elements)) elements = patchEls(elements, k, ({ fill: _f, lineColor: _l, ...o }) => o);
      // Panel (admin yoqqan boʻlsa) ham shu rangda
      if (form.panel) for (const k of SLIDE_KINDS) elements = patchEls(elements, k, (o) => ({ ...o, fill: hex }), ["panel"]);
      const cur = [0, 1, 2].map((i) => hexOf(effectiveColor(d, (["accent", "accent2", "accent3"] as const)[i]!)));
      const [h, s, l] = toHsl(hex);
      const l0 = toHsl(cur[0]!)[2];
      // «Tonlar saqlansin»: tus almashadi, har accent ning yorqinlik farqi saqlanadi
      const tone = (i: number) => (tones ? fromHsl(h, s, Math.min(0.95, Math.max(0.05, l + (toHsl(cur[i]!)[2] - l0)))) : hex);
      // Tonlarda aksentga bogʻliq rollar aksentni kuzatadi; faqat oʻz rangi bor rollar (chiziq, bullet) tenglanadi
      const roles = tones ? SHAPE_ROLES_OWN : SHAPE_ROLES;
      const colors: TemplateColors = {};
      for (const s of ["cover", "content"] as const) colors[s] = { ...stripRoles(form.colors[s], SHAPE_ROLES), ...Object.fromEntries(roles.map((r) => [r, hex])) };
      change({ accent: tone(0), accent2: tone(1), accent3: tone(2), colors, elements });
    } else {
      const shapes = kindEls.filter((e) => e.kind === "rect" || e.kind === "ellipse" || e.kind === "poly" || e.kind === "line");
      change({
        elements: patchEls(
          form.elements,
          kind,
          (o, id) => {
            const el = shapes.find((e) => e.id === id)!;
            return el.kind === "line" ? { ...o, lineColor: hex } : { ...o, fill: hex, ...(el.kind !== "poly" && el.stroke ? { lineColor: hex } : {}) };
          },
          shapes.map((e) => e.id!),
        ),
      });
    }
    setAsk(null);
    onApplied();
  };

  const row = "flex flex-wrap items-center gap-3 text-sm";
  const pick = (label: string, value: string, set: (v: string) => void, testId: string) => (
    <label className="flex items-center gap-2">
      {label}
      <input type="color" value={value} onChange={(e) => set(e.target.value)} className="size-8 cursor-pointer rounded border border-line p-0" data-testid={testId} />
    </label>
  );
  const warn = (v: string) => weak(v) && <span className="text-amber-700 dark:text-amber-300">Fonga kontrasti 4.5:1 dan past ({contrast(hexOf(v), bg).toFixed(1)}:1)</span>;

  return (
    <section className="space-y-2 rounded-lg border border-line p-3" aria-label="Ommaviy rang" data-testid="bulk-colors">
      <div className={row}>
        <span className="font-semibold">Ommaviy rang</span>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="bulk-scope" checked={scope === "all"} onChange={() => setScope("all")} /> Barcha slayd turlariga
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="bulk-scope" checked={scope === "kind"} onChange={() => setScope("kind")} /> Faqat tanlangan turga ({kindLabel(kind)})
        </label>
        <button type="button" className="btn border border-line" disabled={!undo} onClick={() => { if (undo) { change(undo); setUndo(null); onApplied(); } }} data-testid="bulk-undo">
          <RotateCcw className="size-4" aria-hidden="true" /> Bekor qilish
        </button>
      </div>
      <div className={row}>
        {pick("Hamma matn rangi", textHex, setTextHex, "bulk-text-color")}
        <button type="button" className="btn bg-brand text-on-brand" onClick={() => setAsk("text")} data-testid="bulk-text-apply">
          Qoʻllash
        </button>
        {warn(textHex)}
      </div>
      <div className={row}>
        {pick("Hamma belgi rangi", shapeHex, setShapeHex, "bulk-shape-color")}
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={tones} onChange={(e) => setTones(e.target.checked)} disabled={scope === "kind"} /> Tonlar saqlansin
        </label>
        <button type="button" className="btn bg-brand text-on-brand" onClick={() => setAsk("shape")} data-testid="bulk-shape-apply">
          Qoʻllash
        </button>
        {warn(shapeHex)}
      </div>
      <Modal open={ask !== null} title={ask === "text" ? "Hamma matn rangini almashtirish" : "Hamma belgi rangini almashtirish"} onClose={() => setAsk(null)}>
        <div className="space-y-3 text-sm">
          {ask === "text" ? (
            <p>
              {scope === "all" ? "Shablondagi barcha matnlar (sarlavha, oddiy matn, karta matnlari)" : `«${kindLabel(kind)}» turidagi barcha matnlar`} bitta rangga oʻtadi. Alohida sozlangan <b>{countText()} ta</b> matn rangi ham almashtiriladi.
            </p>
          ) : (
            <p>
              {scope === "all" ? (tones ? "Barcha belgi va shakllar rangi tusi almashadi, aksent yorqinlik farqlari saqlanadi." : "1–3-aksent ranglar, doira, chiziq, bullet, diagramma va jadval ranglari bitta rangga oʻtadi: 3 xil rang bitta rangga birlashadi.") : `«${kindLabel(kind)}» turidagi barcha belgi va shakllar bitta rangga oʻtadi.`}
            </p>
          )}
          {ask && warn(ask === "text" ? textHex : shapeHex) && <p role="alert">{warn(ask === "text" ? textHex : shapeHex)}</p>}
          <p className="text-muted">Oʻzgarish «Saqlash» bosilganda shablonga yoziladi; taqdimotlardagi foydalanuvchi tahrirlariga tegilmaydi.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn border border-line" onClick={() => setAsk(null)}>
              Bekor qilish
            </button>
            <button type="button" className="btn bg-brand text-on-brand" onClick={ask === "text" ? applyText : applyShapes} data-testid="bulk-confirm">
              Qoʻllash
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

/**
 * Element sozlamalari (bitta slayd turi): har bir element qizil punktir ramkada, surish/oʻlcham/aylantirish/rang.
 * Tahrir asosi — shu turning shablon sozlamalarisiz maketi; natija `design.elements[tur]` ga yoziladi (Saqlash tugmasi bilan).
 */
/** Shu shablonda tur yoqiq/oʻchirilgan: oʻchirilgan tur foydalanuvchida oddiy roʻyxat slaydiga oʻtadi. */
function TypeToggles({ off, kind, onKind, onChange }: { off: string[]; kind: SlideKind; onKind: (k: SlideKind) => void; onChange: (next: string[]) => void }) {
  const body = AI_BODY_KINDS;
  const enabled = body.filter((k) => !off.includes(k)).length;
  const atMin = enabled <= MIN_ENABLED_KINDS;
  return (
    <section className="space-y-2 rounded-lg border border-line p-3" aria-label="Shablonda slayd turlari" data-testid="type-toggles">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Shablonda slayd turlari</span>
        <span className="text-muted">Yoqiq: {enabled} / {body.length}</span>
        <button type="button" className="btn border border-line" disabled={off.length === 0} onClick={() => onChange([])} data-testid="types-restore-all">
          Hammasini qaytarish
        </button>
      </div>
      {atMin && <p className="text-sm text-amber-700 dark:text-amber-300">Kamida {MIN_ENABLED_KINDS} ta tur yoqiq qolishi kerak: boshqa turni oʻchirib boʻlmaydi.</p>}
      <ul className="flex flex-wrap gap-1.5">
        {body.map((k) => {
          const isOff = off.includes(k);
          return (
            <li key={k} className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs ${k === kind ? "border-brand" : "border-line"} ${isOff ? "opacity-50" : ""}`} data-testid={`tt-${k}`}>
              <button type="button" onClick={() => onKind(k)} className="font-medium">
                {SLIDE_DEFS[k].label}
              </button>
              <span className="text-muted">{isOff ? "Oʻchirilgan" : "Yoqiq"}</span>
              {isOff ? (
                <button type="button" className="text-brand-strong underline" onClick={() => onChange(off.filter((x) => x !== k))}>
                  Qaytarish
                </button>
              ) : (
                <button type="button" className="text-red-700 underline disabled:no-underline disabled:opacity-40 dark:text-red-300" disabled={atMin} title={atMin ? `Kamida ${MIN_ENABLED_KINDS} ta tur yoqiq qolishi kerak` : "Bu shablonda ishlatilmasin"} onClick={() => onChange([...off, k])}>
                  Bu shablonda ishlatilmasin
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Maketdagi (titul/kontent) alohida bezaklar: miniatura + koʻz belgisi. Katta fon rasmi sanalmaydi. */
function DecorList({ theme, layout, ov, onToggle }: { theme: DeckTheme; layout: "cover" | "content"; ov: Record<string, ElementOverride>; onToggle: (id: string, hidden: boolean) => void }) {
  const role = layout === "cover" ? theme.premium?.cover : theme.premium?.content;
  const items = (role?.deco ?? []).flatMap((e, i) => ((e.w * e.h) / (SLIDE_W * SLIDE_H) >= 0.7 ? [] : [{ e, id: `decor-${i}` }]));
  const title = layout === "cover" ? "Titul bezaklari" : "Kontent bezaklari";
  if (!role) return null;
  if (items.length === 0)
    return (
      <p className="rounded-lg border border-line p-3 text-sm text-muted" data-testid={`decor-${layout}-flat`}>
        {title}: bu shablonda bezaklar fon rasmiga qoʻshilgan, alohida olib boʻlmaydi.
      </p>
    );
  return (
    <section className="space-y-1 rounded-lg border border-line p-3" aria-label={title} data-testid={`decor-${layout}`}>
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="flex flex-wrap gap-2">
        {items.map(({ e, id }) => {
          const hidden = Boolean(ov[id]?.hidden);
          const svg = layoutToSvg({ background: role.bg, elements: [e] }, { scale: 14, asset: assetUrl });
          return (
            <li key={id} className="w-24 text-xs">
              <div className={`overflow-hidden rounded border border-line ${hidden ? "opacity-40" : ""}`} dangerouslySetInnerHTML={{ __html: svg }} />
              <button type="button" className="mt-1 flex w-full items-center justify-center gap-1 rounded border border-line py-1" aria-pressed={hidden} aria-label={`${id} ${hidden ? "koʻrsatish" : "yashirish"}`} onClick={() => onToggle(id, !hidden)} data-testid={`decor-eye-${id}`}>
                {hidden ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />} {e.kind === "picture" ? "rasm" : "shakl"} {id.slice(6)}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ElementsMode({ theme, kind, saved, decorSaved, layout, onChange }: { theme: DeckTheme; kind: SlideKind; saved: Record<string, ElementOverride> | undefined; decorSaved: Record<string, ElementOverride> | undefined; layout: "cover" | "content"; onChange: (ov: Record<string, ElementOverride> | undefined, decor: Record<string, ElementOverride> | undefined) => void }) {
  // Asos: shu tur uchun admin sozlamalarisiz (ular tahrirlanayotgan override sifatida alohida turadi)
  const base = useMemo((): TypedDeck => {
    const { [kind]: _own, ...others } = theme.design?.elements ?? {};
    // Bezaklar ham shu maketning sozlamalarisiz: ular ham tahrirlanayotgan override sifatida turadi
    const { [layout]: _dec, ...decorOthers } = theme.design?.decor ?? {};
    // Admin namunani oʻchirilgan turda ham koʻra olsin
    const t: DeckTheme = { ...theme, design: { ...theme.design, elements: others, decor: decorOthers, disabledTypes: undefined } };
    return { version: 2, title: "", theme: t.id, themeData: t, slides: sampleSlides([kind]) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.id, kind]);
  const merged = { ...(decorSaved ?? {}), ...(saved ?? {}) };
  const state = useOverrides("admin", Object.keys(merged).length ? { "0": merged } : undefined, {
    save: async () => {},
    onChange: (ov) => {
      // `decor-N` — shablon bezagi (butun maket uchun), qolgani shu tur elementlari
      const all = Object.entries(ov["0"] ?? {});
      const pick = (decor: boolean) => Object.fromEntries(all.filter(([id]) => id.startsWith("decor-") === decor));
      onChange(pick(false), pick(true));
    },
  });
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">
        Har bir element qizil punktir ramkada. Bosing — tanlanadi (tutqichlar, aylantirish); sudrab suring; Ctrl/Shift bilan koʻp tanlash, boʻsh joyda toʻrtburchak chizing; strelkalar 0.5% (Shift — 2%); Alt — yopishmasdan. «Slaydni asliga qaytarish» shu tur sozlamalarini oʻchiradi. Oʻzgarishlar «Saqlash» bilan shablonga yoziladi; foydalanuvchi oʻz tahririda ustun turadi.
      </p>
      <DecorList theme={theme} layout={layout} ov={state.ov["0"] ?? {}} onToggle={(id, hidden) => state.commit(patched(state.ov, 0, [id], (o) => ({ ...o, hidden: hidden ? true : undefined })), `decor:${id}`)} />
      <DesktopEditor deck={base} state={state} start={0} variant="admin" />
    </div>
  );
}

function DesignSection({ d, onSaved }: { d: Detail; onSaved: () => void }) {
  const initial = useMemo(() => formOf(d.design), [d.design]);
  const [form, setForm] = useState<DesignForm>(initial);
  // Saqlangandan (yoki qayta yuklangandan) keyin forma yangi qiymatlarga oʻtadi; boʻlim qayta yaratilmaydi
  // («Saqlandi» yozuvi va ramka joyida qoladi).
  const [synced, setSynced] = useState(initial);
  if (synced !== initial) {
    setSynced(initial);
    setForm(initial);
  }
  const [state, setState] = useState<{ busy: boolean; error: string | null; saved: boolean }>({ busy: false, error: null, saved: false });
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [kind, setKind] = useState<SlideKind>("cards_3");
  const [showSafe, setShowSafe] = useState(true);
  const [mode, setMode] = useState<"safe" | "elements">("safe");
  // Ommaviy rang elementlar tahrirlagichini qayta yaratadi (uning ichki holati eskirmasligi uchun)
  const [bulkNonce, setBulkNonce] = useState(0);
  const [target, setTarget] = useState<AreaKey>("safe");
  // Element rangi: preview da 3 marta bosilgan (telefonda uzoq bosilgan) element
  const [sel, setSel] = useState<(Picked & { scope: Scope }) | null>(null);
  const [onlyItem, setOnlyItem] = useState(true);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const rolesChanged = form.coverSlide !== initial.coverSlide || form.contentSlide !== initial.contentSlide;
  const change = (patch: Partial<DesignForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setState((s) => ({ ...s, saved: false }));
  };

  const save = async () => {
    setState({ busy: true, error: null, saved: false });
    try {
      // Faqat oʻzgargan maydonlar: fon slaydi oʻzgarmasa qayta import boʻlmaydi.
      const body = Object.fromEntries((Object.keys(form) as (keyof DesignForm)[]).filter((k) => JSON.stringify(form[k]) !== JSON.stringify(initial[k])).map((k) => [k, form[k]]));
      await api(`/admin/templates/${d.id}/design`, { method: "PUT", body });
      setState({ busy: false, error: null, saved: true });
      onSaved();
    } catch (e) {
      setState({ busy: false, error: errorCode(e), saved: false });
    }
  };
  const test = async () => {
    setTesting(true);
    setTestError(null);
    try {
      await downloadFile(`/api/admin/templates/${d.id}/test`, `${d.slug}-sinov.pptx`);
    } catch (e) {
      setTestError((e as Error).message);
    } finally {
      setTesting(false);
    }
  };

  // Koʻrish: saqlanmagan sozlamalar bilan (formulalar faqat sinov faylida chiziladi).
  const previewTheme = useMemo((): DeckTheme | null => {
    if (!d.theme) return null;
    const { coverSlide: _c, contentSlide: _s, ...rest } = form;
    const design = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null && v !== false));
    return { ...d.theme, design };
  }, [d.theme, form]);
  const preview = useMemo((): TypedDeck | null => {
    if (!previewTheme) return null;
    const kinds = [...new Set<SlideKind>([...PREVIEW_KINDS, kind])];
    return { version: 2, title: "", theme: previewTheme.id, themeData: previewTheme, slides: sampleSlides(kinds) };
  }, [previewTheme, kind]);
  // Katta tahrir slaydi: titul hududi uchun titul, kontent uchun tanlangan tur.
  const editKind: SlideKind = target === "coverSafe" ? "title" : isCover(kind) ? "cards_3" : kind;
  const editDeck = useMemo((): TypedDeck | null => (previewTheme ? { version: 2, title: "", theme: previewTheme.id, themeData: previewTheme, slides: sampleSlides([editKind]) } : null), [previewTheme, editKind]);
  // Amaldagi hudud (avtomatik boʻlsa bezaklardan; titul berilmasa kontentniki) — botdagi bilan bir xil hisob.
  const editArea = previewTheme ? safeFor(previewTheme, target === "coverSafe") : d.effective[target];
  const areaProblem = form[target] ? safeProblem(form[target]!) : null;
  const pick = (scope: Scope) => (p: Picked) => {
    setSel({ ...p, scope });
    setOnlyItem(true);
  };
  const colorKey = sel ? (sel.item && onlyItem ? `${sel.role}.${sel.item}` : sel.role) : "";
  const scopeColors = sel ? (form.colors[sel.scope] ?? {}) : {};
  const setScopeColors = (map: ColorMap) => {
    if (!sel) return;
    const { [sel.scope]: _old, ...others } = form.colors;
    change({ colors: Object.keys(map).length ? { ...others, [sel.scope]: map } : others });
  };
  // Hamma kartaga berilsa, shu rolning alohida karta ranglari olib tashlanadi
  const withoutItems = (map: ColorMap, role: string) => Object.fromEntries(Object.entries(map).filter(([k]) => !k.startsWith(`${role}.`)));
  const setColor = (hex: string) => sel && setScopeColors({ ...(colorKey === sel.role ? withoutItems(scopeColors, sel.role) : scopeColors), [colorKey]: hex });
  const resetColor = () => {
    if (!sel) return;
    const { [colorKey]: _gone, ...rest } = scopeColors;
    setScopeColors(colorKey === sel.role ? withoutItems(rest, sel.role) : rest);
  };
  const highlight = (scope: Scope) => (sel && sel.scope === scope ? { role: sel.role, ...(sel.item && onlyItem ? { item: sel.item } : {}) } : null);
  const bgColors = useMemo(() => {
    if (!previewTheme || !sel) return [];
    const p = paletteFor(previewTheme, sel.scope === "cover");
    return [...new Set([...(previewTheme.palette ?? []), ...p.accents, p.title, p.text].map((c) => c.toUpperCase()))].slice(0, 12);
  }, [previewTheme, sel]);

  // Sigʻish tekshiruvi (botdagi bilan bir xil): har tur eng uzun matn bilan; sudrash paytida kechiktirib.
  const lagging = useDeferredValue(previewTheme);
  const limits = useMemo(() => (lagging ? fitLimits(lagging) : null), [lagging]);
  const scaled = limits ? (Object.entries(limits.scale) as [SlideKind, number][]).filter(([k]) => !limits.tight.includes(k)) : [];

  const roleLabel = sel ? (COLOR_ROLES.find((r) => r.role === sel.role)?.label ?? sel.role) : "";
  return (
    <>
      {sel && (
        <ColorPanel
          title={roleLabel}
          item={sel.item}
          scopeLabel={sel.scope === "cover" ? "Titul va «Rahmat» slaydlari" : "Kontent slaydlari"}
          value={scopeColors[colorKey] ?? (sel.item ? scopeColors[sel.role] : undefined) ?? sel.color ?? "000000"}
          fromBackground={bgColors}
          onlyItem={onlyItem}
          setOnlyItem={setOnlyItem}
          onChange={setColor}
          onReset={resetColor}
          onResetAll={() => change({ colors: {} })}
          onClose={() => setSel(null)}
        />
      )}
      <section className="card space-y-4 p-5" aria-label="Dizayn">
        <div>
          <h2 className="font-semibold">Dizayn</h2>
          <p className="text-sm text-muted">
            Shablondan faqat fon olinadi; matnni dastur 37 xil slayd turi boʻyicha joylaydi. «Avtomatik» — qiymat fon ranglaridan hisoblanadi. Urgʻu ranglari ustun va kartalarda navbat bilan ishlatiladi. Xavfsiz hudud — matn va kartalar chiqadigan joy: pastdagi koʻrishda ramkani surib oʻzgartiring.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLORS.map(({ key, label }) => {
            const value = form[key];
            const auto = effectiveColor(d, key);
            return (
              <fieldset key={key} className="rounded-xl border border-line p-3">
                <legend className="px-1 text-sm font-semibold">{label}</legend>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={label}
                    className="h-9 w-12 cursor-pointer rounded border border-line"
                    value={`#${value ?? auto}`}
                    onChange={(e) => change({ [key]: e.target.value.slice(1).toUpperCase() })}
                    data-testid={`color-${key}`}
                  />
                  <code className="text-xs">#{value ?? auto}</code>
                  <label className="ml-auto flex items-center gap-1 text-xs text-muted">
                    <input type="checkbox" checked={value === null} onChange={(e) => change({ [key]: e.target.checked ? null : auto })} />
                    Avtomatik
                  </label>
                </div>
              </fieldset>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {FONTS.map(({ key, label }) => (
            <label key={key} className="space-y-1 text-sm">
              <span className="font-semibold">{label}</span>
              <select className="field" value={form[key] ?? ""} onChange={(e) => change({ [key]: e.target.value || null })} data-testid={`font-${key}`}>
                <option value="">Avtomatik ({key === "headFont" ? d.effective.head : d.effective.body})</option>
                {FONT_OPTIONS.map((f) => (
                  <option key={f.name} value={f.name} style={{ fontFamily: f.name }}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="flex items-start gap-2 rounded-xl border border-line p-3 text-sm">
            <input type="checkbox" className="mt-1" checked={form.panel} onChange={(e) => change({ panel: e.target.checked })} data-testid="design-panel" />
            <span>
              <span className="font-semibold">Matn ortida panel</span>
              <span className="block text-xs text-muted">Fon juda rang-barang boʻlsa yoqing: matn yarim shaffof panel ustida turadi.</span>
            </span>
          </label>
        </div>
        <p className="text-xs text-muted">Shriftlar Windows va Office bilan birga keladi (oʻzbek va kirill harflari bor): .pptx boshqa kompyuterda ham shunday ochiladi.</p>

        {d.slides.length > 1 && (
          <fieldset className="rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-semibold">Fon slaydlari</legend>
            {d.roles?.source === "layouts" && (
              <p className="mb-2 text-sm text-muted" data-testid="roles-layouts">
                Fon .pptx dagi maketlardan olindi: «{d.roles.layouts?.[0]}» (titul) va «{d.roles.layouts?.[1]}» (kontent). Slayd tanlansa, fon shu slayddan olinadi.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["coverSlide", "Titul va «Rahmat» foni", d.roles?.cover ?? 0, d.roles?.layouts?.[0]],
                  ["contentSlide", "Kontent foni", d.roles?.content ?? 1, d.roles?.layouts?.[1]],
                ] as const
              ).map(([key, label, current, layout]) => (
                <label key={key} className="space-y-1 text-sm">
                  {label}
                  <select
                    className="field"
                    value={form[key] ?? (d.roles?.source === "layouts" ? "" : current)}
                    onChange={(e) => change({ [key]: e.target.value === "" ? null : Number(e.target.value) })}
                    data-testid={`role-${key}`}
                  >
                    {d.roles?.source === "layouts" && <option value="">«{layout}» maketi</option>}
                    {d.slides.map((s) => (
                      <option key={s.index} value={s.index}>
                        {s.index + 1}-slayd{s.summary ? ` — ${s.summary.slice(0, 40)}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {rolesChanged && <p className="mt-2 text-sm text-muted">Fon slaydi oʻzgardi: saqlaganda shablon qayta import qilinadi.</p>}
          </fieldset>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={state.busy || !dirty} className="btn bg-brand text-on-brand" data-testid="save-design" onClick={() => void save()}>
            {state.busy ? <Spinner /> : <Save className="size-4" aria-hidden="true" />} Dizaynni saqlash
          </button>
          <button type="button" disabled={state.busy || !dirty} className="btn border border-line" onClick={() => setForm(initial)}>
            <RotateCcw className="size-4" aria-hidden="true" /> Bekor qilish
          </button>
          {state.saved && (
            <span role="status" className="text-sm text-brand-strong" data-testid="design-saved">
              Saqlandi
            </span>
          )}
        </div>
        <ErrorNote code={state.error} />
      </section>

      <section className="card space-y-3 p-5" aria-label="Koʻrish">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Koʻrish</h2>
            <p className="text-sm text-muted">Namuna slaydlar joriy (saqlanmagan) sozlamalar bilan. Sinov fayli har bir turdan bittadan slaydli toʻliq prezentatsiya.</p>
          </div>
          <button type="button" disabled={testing || dirty} className="btn border border-line" data-testid="test-template" title={dirty ? "Avval oʻzgarishlarni saqlang" : undefined} onClick={() => void test()}>
            {testing ? <Spinner /> : <Download className="size-4" aria-hidden="true" />} Sinov prezentatsiyasi
          </button>
        </div>
        <ErrorNote code={testError} />
        {preview && previewTheme ? (
          <>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div role="tablist" aria-label="Qaysi hudud" className="flex overflow-hidden rounded-lg border border-line">
                {AREAS.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={target === key}
                    className={`px-3 py-1.5 ${target === key ? "bg-brand text-on-brand" : ""}`}
                    onClick={() => setTarget(key)}
                    data-testid={`safe-target-${key}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div role="tablist" aria-label="Rejim" className="flex overflow-hidden rounded-lg border border-line">
                {([["safe", "Xavfsiz zona"], ["elements", "Elementlar"]] as const).map(([m, label]) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} className={`px-3 py-1.5 ${mode === m ? "bg-brand text-on-brand" : ""}`} onClick={() => setMode(m)} data-testid={`mode-${m}`}>
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2">
                Tur
                <select className="field py-1.5" value={kind} onChange={(e) => setKind(e.target.value as SlideKind)} data-testid="preview-kind">
                  {SLIDE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {kindLabel(k)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <BulkColors form={form} d={d} theme={previewTheme} kind={kind} change={change} onApplied={() => setBulkNonce((n) => n + 1)} />
            {mode === "elements" && previewTheme ? (
              <>
              <TypeToggles off={form.disabledTypes} kind={kind} onKind={setKind} onChange={(next) => change({ disabledTypes: next })} />
              <ElementsMode
                key={`${kind}-${d.id}-${bulkNonce}`}
                theme={previewTheme}
                kind={kind}
                saved={form.elements[kind]}
                layout={SLIDE_DEFS[kind].cover ? "cover" : "content"}
                decorSaved={form.decor[SLIDE_DEFS[kind].cover ? "cover" : "content"]}
                onChange={(ov, decor) =>
                  change({
                    elements: (() => {
                      const { [kind]: _drop, ...others } = form.elements;
                      return ov && Object.keys(ov).length ? { ...others, [kind]: ov } : others;
                    })(),
                    decor: (() => {
                      const key = SLIDE_DEFS[kind].cover ? "cover" : "content";
                      const { [key]: _d, ...rest } = form.decor;
                      return decor && Object.keys(decor).length ? { ...rest, [key]: decor } : rest;
                    })(),
                  })
                }
              />
              </>
            ) : (
            <>
            <p className="text-sm text-muted">
              {AREAS.find((a) => a.key === target)!.note}. Qizil ramkani ichidan ushlab suring, burchak va tomonlardagi tutqichlardan kattalashtiring yoki kichraytiring (sensorli ekranda ham). Ramka slayddan chiqmaydi va {MIN_SAFE.w}×{MIN_SAFE.h}% dan kichrayamaydi.
            </p>
            <ColorPickArea onPick={pick(scopeOf(editKind))} selected={highlight(scopeOf(editKind))} testId="color-pick-main">
              <SafeAreaEditor area={editArea} label={`Xavfsiz hudud: ${AREAS.find((a) => a.key === target)!.label}`} onChange={(a) => change({ [target]: a })}>
                <SlideView deck={editDeck!} index={0} label={kindLabel(editDeck!.slides[0]!.kind)} />
              </SafeAreaEditor>
            </ColorPickArea>
            <p className="text-xs text-muted">Element rangini oʻzgartirish: slayddagi element ustiga 3 marta tez bosing (telefonda uzoq bosib turing).</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {AREA_FIELDS.map(({ k, label: l }) => (
                <label key={k} className="block space-y-0.5 text-xs text-muted">
                  {l}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    className="field w-full py-1.5 text-sm"
                    value={editArea[k]}
                    onChange={(e) => Number.isFinite(Number(e.target.value)) && change({ [target]: { ...editArea, [k]: Math.min(100, Math.max(0, Math.round(Number(e.target.value)))) } })}
                    data-testid={`${target}-${k}`}
                  />
                </label>
              ))}
            </div>
            </>
            )}
            {areaProblem && (
              <p role="alert" className="text-sm text-red-600" data-testid="safe-problem">
                {areaProblem === "safe_too_small" ? `Hudud juda kichik: kamida ${MIN_SAFE.w}×${MIN_SAFE.h}%.` : "Hudud slayddan chiqib ketdi: chap + kenglik va yuqori + balandlik 100 dan oshmasin."}
              </p>
            )}
            {limits && (limits.excluded.length > 0 || limits.tight.length > 0 || scaled.length > 0) && (
              <div role="status" className="space-y-1 rounded-lg bg-amber-500/10 p-2 text-sm text-amber-800 dark:text-amber-300" data-testid="safe-overflow">
                <p>Hudud tor: ba'zi turlarga eng uzun matn sigʻmaydi. Ramka oʻzi kattalashmaydi; bot bu shablonda quyidagicha ishlaydi:</p>
                {limits.excluded.length > 0 && (
                  <p data-testid="safe-excluded">
                    <b>Ishlatilmaydi:</b> {limits.excluded.map(kindLabel).join(", ")}
                  </p>
                )}
                {limits.tight.length > 0 && (
                  <p data-testid="safe-tight">
                    <b>Eng qisqa matnda ham sigʻmaydi:</b> {limits.tight.map(kindLabel).join(", ")} — hududni kattalashtiring.
                  </p>
                )}
                {scaled.length > 0 && (
                  <p data-testid="safe-scaled">
                    <b>Matn qisqaroq yoziladi:</b> {scaled.map(([k, s]) => `${kindLabel(k)} (${Math.round(s * 100)}%)`).join(", ")}
                  </p>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-muted" data-testid="safe-mode">
                {form[target] === null ? "Avtomatik (bezaklardan hisoblanadi)" : "Admin bergan hudud"}
              </span>
              <button type="button" disabled={state.busy || !dirty || Boolean(areaProblem)} className="btn bg-brand text-on-brand" data-testid="safe-save" onClick={() => void save()}>
                {state.busy ? <Spinner /> : <Save className="size-4" aria-hidden="true" />} Saqlash
              </button>
              <button type="button" disabled={state.busy || JSON.stringify(form[target]) === JSON.stringify(initial[target])} className="btn border border-line" data-testid="safe-cancel" onClick={() => change({ [target]: initial[target] })}>
                <RotateCcw className="size-4" aria-hidden="true" /> Bekor qilish
              </button>
              <button type="button" disabled={state.busy || form[target] === null} className="btn border border-line" data-testid="safe-auto" onClick={() => change({ [target]: null })}>
                <RefreshCw className="size-4" aria-hidden="true" /> Avtomatikka qaytarish
              </button>
              <button
                type="button"
                disabled={state.busy || !d.accentsManual}
                className="btn border border-line"
                data-testid="auto-accents"
                title={d.accentsManual ? "Qoʻlda berilgan urgʻu ranglarini avtomatik hisobga qaytaradi" : "Urgʻu ranglari allaqachon avtomatik"}
                onClick={() => {
                  setState({ busy: true, error: null, saved: false });
                  api(`/admin/templates/${d.id}/auto-accents`, { method: "POST", body: {} })
                    .then(() => {
                      setState({ busy: false, error: null, saved: true });
                      onSaved();
                    })
                    .catch((e) => setState({ busy: false, error: errorCode(e), saved: false }));
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" /> Avtomatik ranglar
              </button>
              {state.saved && !dirty && <span className="text-sm text-brand-strong">Saqlandi</span>}
            </div>
            <ErrorNote code={state.error} />

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
              <span className="font-semibold">Namuna slaydlar</span>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={showSafe} onChange={(e) => setShowSafe(e.target.checked)} /> Xavfsiz hududni koʻrsatish
              </label>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2" data-testid="type-previews">
              {preview.slides.map((s, i) => {
                const area = safeFor(previewTheme, isCover(s.kind));
                return (
                  <li key={`${s.kind}-${i}`}>
                    <ColorPickArea onPick={pick(scopeOf(s.kind))} selected={highlight(scopeOf(s.kind))}>
                    <div className="relative overflow-hidden rounded-lg border border-line">
                      <SlideView deck={preview} index={i} label={kindLabel(s.kind)} />
                      {showSafe && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute border-2 border-dashed border-red-500/70"
                          style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%` }}
                        />
                      )}
                    </div>
                    </ColorPickArea>
                    <p className="mt-1 text-center text-xs text-muted">{kindLabel(s.kind)}</p>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted">Dizayn tayyor emas.</p>
        )}
      </section>
    </>
  );
}
