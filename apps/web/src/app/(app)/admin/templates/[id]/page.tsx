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
  SLIDE_DEFS,
  SLIDE_KINDS,
  fitLimits,
  paletteFor,
  safeFor,
  safeProblem,
  sampleSlides,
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
import { useOverrides } from "@/components/results/slide-editor";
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
/**
 * Element sozlamalari (bitta slayd turi): har bir element qizil punktir ramkada, surish/oʻlcham/aylantirish/rang.
 * Tahrir asosi — shu turning shablon sozlamalarisiz maketi; natija `design.elements[tur]` ga yoziladi (Saqlash tugmasi bilan).
 */
function ElementsMode({ theme, kind, saved, onChange }: { theme: DeckTheme; kind: SlideKind; saved: Record<string, ElementOverride> | undefined; onChange: (ov: Record<string, ElementOverride> | undefined) => void }) {
  // Asos: shu tur uchun admin sozlamalarisiz (ular tahrirlanayotgan override sifatida alohida turadi)
  const base = useMemo((): TypedDeck => {
    const { [kind]: _own, ...others } = theme.design?.elements ?? {};
    const t: DeckTheme = { ...theme, design: { ...theme.design, elements: others } };
    return { version: 2, title: "", theme: t.id, themeData: t, slides: sampleSlides([kind]) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.id, kind]);
  const state = useOverrides("admin", saved ? { "0": saved } : undefined, { save: async () => {}, onChange: (ov) => onChange(ov["0"]) });
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">
        Har bir element qizil punktir ramkada. Bosing — tanlanadi (tutqichlar, aylantirish); sudrab suring; Ctrl/Shift bilan koʻp tanlash, boʻsh joyda toʻrtburchak chizing; strelkalar 0.5% (Shift — 2%); Alt — yopishmasdan. «Slaydni asliga qaytarish» shu tur sozlamalarini oʻchiradi. Oʻzgarishlar «Saqlash» bilan shablonga yoziladi; foydalanuvchi oʻz tahririda ustun turadi.
      </p>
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
            {mode === "elements" && previewTheme ? (
              <ElementsMode
                key={`${kind}-${d.id}`}
                theme={previewTheme}
                kind={kind}
                saved={form.elements[kind]}
                onChange={(ov) =>
                  change({
                    elements: (() => {
                      const { [kind]: _drop, ...others } = form.elements;
                      return ov && Object.keys(ov).length ? { ...others, [kind]: ov } : others;
                    })(),
                  })
                }
              />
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
