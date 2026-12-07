"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Download, Eye, EyeOff, RefreshCw, Save, Trash2, Upload } from "lucide-react";
import {
  SAMPLE_DRAFTS,
  draftToSlide,
  fixDraft,
  type AdminTemplateDetailDto,
  type AdminTemplateDto,
  type SlideType,
  type TypePlaceholders,
} from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { downloadFile, sendFile } from "@/lib/upload";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { CATEGORY_OPTIONS, LimitsEditor, SLIDE_TYPE_LABELS, StatusBadge, TIER_LABEL, TYPE_ORDER } from "@/components/admin/template-parts";
import { Modal } from "@/components/modal";
import { SlideView } from "@/components/slide-view";
import { ErrorNote, LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

type Detail = AdminTemplateDto & AdminTemplateDetailDto;
type Edit = Partial<Record<SlideType, { slideIndex: number; placeholders: TypePlaceholders }>>;

const REQUIRED: SlideType[] = ["title", "content", "conclusion"];
/** Dizayn shu namuna slaydlardan olinadi; oʻzgarsa shablon qayta import qilinadi. */
const DESIGN_TYPES: SlideType[] = ["title", "content", "thanks"];

export default function TemplatePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: d, failed, reload } = useLoad<Detail>(`/admin/templates/${id}`);
  const { busy, error, run } = useAction(reload);
  const [remove, setRemove] = useState(false);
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
          <Spinner /> Fayl tahlil qilinmoqda: slaydlar, belgilar va limitlar hisoblanmoqda…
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

      {!d.builtin && <FileSection d={d} onDone={refresh} />}

      {d.status === "ready" && <LayoutsSection key={`${d.updatedAt}:${d.layouts.length}`} d={d} onSaved={refresh} />}

      {!d.builtin && (
        <section className="card flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="font-semibold">Shablonni oʻchirish</h2>
            <p className="text-sm text-muted">Ishlatilgan shablon nofaol qilinadi, ishlatilmagani butunlay oʻchadi.</p>
          </div>
          <button type="button" disabled={busy || d.status === "processing"} className="btn border border-line text-red-600" data-testid="delete-template" onClick={() => setRemove(true)}>
            <Trash2 className="size-4" aria-hidden="true" /> Oʻchirish
          </button>
        </section>
      )}

      <Modal open={remove} title="Shablonni oʻchirish" onClose={() => setRemove(false)}>
        {d.usedBy > 0 ? (
          <p className="mb-4">
            <b>«{d.name}» shabloni {d.usedBy} ta ishda ishlatilgan.</b> U oʻchirilmaydi, balki nofaol qilinadi: saytda koʻrinmaydi, lekin eski taqdimotlar buzilmaydi.
          </p>
        ) : (
          <p className="mb-4">«{d.name}» shabloni va uning fayllari butunlay oʻchiriladi. Bu amalni qaytarib boʻlmaydi.</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn border border-line" onClick={() => setRemove(false)}>
            Bekor qilish
          </button>
          <button
            type="button"
            disabled={busy}
            className="btn bg-red-600 text-white"
            data-testid="confirm-delete"
            onClick={() =>
              void run(async () => {
                await api(`/admin/templates/${d.id}`, { method: "DELETE" });
                if (d.usedBy === 0) router.push("/admin/templates");
              }).then(() => setRemove(false))
            }
          >
            {busy && <Spinner />}
            {d.usedBy > 0 ? "Nofaol qilish" : "Ha, oʻchirish"}
          </button>
        </div>
      </Modal>
    </div>
  );
}

function MetaForm({ d, busy, onSave }: { d: Detail; busy: boolean; onSave: (body: object) => Promise<boolean> }) {
  const initial = useMemo(
    () => ({ name: d.name, description: d.description ?? "", category: d.category ?? "minimal", tier: d.tier, position: String(d.position), source: d.source ?? "", license: d.license ?? "", author: d.author ?? "" }),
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
      ...(d.builtin ? {} : { name: form.name }),
      description: form.description || null,
      category: form.category,
      tier: form.tier,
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
        {!d.builtin && (
          <label className="space-y-1 text-sm">
            Nomi
            <input className="field" value={form.name} maxLength={80} onChange={set("name")} required data-testid="meta-name" />
          </label>
        )}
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
          Daraja
          <select className="field" value={form.tier} onChange={set("tier")} data-testid="tier-select">
            {Object.entries(TIER_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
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
    if (!window.confirm("Fayl almashtirilsa slayd turlari va limitlar qayta hisoblanadi, shablon nofaol boʻladi. Davom etasizmi?")) return;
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
      <p className="text-sm text-muted">Yangi fayl yuklansa u qayta tahlil qilinadi; slayd turlari va limitlar yangidan hisoblanadi.</p>
    </section>
  );
}

function LayoutsSection({ d, onSaved }: { d: Detail; onSaved: () => void }) {
  const toEdit = (): Edit => Object.fromEntries(d.layouts.map((l) => [l.slideType, { slideIndex: l.slideIndex, placeholders: l.placeholders }]));
  const [edit, setEdit] = useState<Edit>(toEdit);
  const [open, setOpen] = useState<SlideType | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null; saved: boolean }>({ busy: false, error: null, saved: false });
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  const dirty = JSON.stringify(edit) !== JSON.stringify(toEdit());
  const missing = REQUIRED.filter((t) => !edit[t]);
  const change = (next: Edit) => {
    setEdit(next);
    setState((s) => ({ ...s, saved: false }));
  };
  const assign = (type: SlideType, slideIndex: number | null) => {
    const next = { ...edit };
    if (slideIndex === null) delete next[type];
    else next[type] = { slideIndex, placeholders: edit[type]?.placeholders ?? d.defaults[type] };
    change(next);
  };
  const save = async () => {
    setState({ busy: true, error: null, saved: false });
    try {
      const layouts = (Object.entries(edit) as [SlideType, NonNullable<Edit[SlideType]>][]).map(([slideType, v]) => ({ slideType, slideIndex: v.slideIndex, placeholders: v.placeholders }));
      await api(`/admin/templates/${d.id}/layouts`, { method: "PUT", body: { layouts } });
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

  const preview = (type: SlideType) => {
    const slide = draftToSlide(fixDraft(SAMPLE_DRAFTS[type], edit[type]!.placeholders));
    if (type === "title") slide.bullets = ["Tayyorladi: A. Karimova"];
    return slide;
  };
  const types = TYPE_ORDER.filter((t) => edit[t]);

  return (
    <>
      <section className="card space-y-4 p-5" aria-label="Slayd turlari">
        <div>
          <h2 className="font-semibold">Slayd turlari va namuna slaydlar</h2>
          <p className="text-sm text-muted">
            AI faqat shu yerda belgilangan turlardan foydalanadi. Titul, «Sarlavha + bandlar» va «Rahmat» turlari dizaynni biriktirilgan namuna slayddan oladi (oʻzgartirilsa shablon qayta import qilinadi va shu turlarning limitlari qayta hisoblanadi); qolgan turlar kontent dizaynidan foydalanadi.
          </p>
        </div>

        {d.slides.length > 0 ? (
          <ol className="space-y-2" data-testid="sample-slides">
            {d.slides.map((s) => (
              <li key={s.index} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-baseline gap-2">
                  <b className="text-sm">Slayd {s.index + 1}</b>
                  {s.guess && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">taxmin: {SLIDE_TYPE_LABELS[s.guess]}</span>}
                  {s.hasTable && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">jadval bor</span>}
                  {s.markers.map((m) => (
                    <code key={m} className="rounded bg-brand-soft px-1.5 py-0.5 text-xs text-brand-strong">{`{{${m}}}`}</code>
                  ))}
                </div>
                <p className="mt-1 break-words text-xs text-muted">{s.summary || "Matnsiz slayd"}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  {TYPE_ORDER.map((type) => (
                    <label key={type} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={edit[type]?.slideIndex === s.index} onChange={(e) => assign(type, e.target.checked ? s.index : null)} data-testid={`assign-${s.index}-${type}`} />
                      {SLIDE_TYPE_LABELS[type]}
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-2" data-testid="type-toggles">
            {TYPE_ORDER.map((type) => (
              <label key={type} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={Boolean(edit[type])} onChange={(e) => assign(type, e.target.checked ? (d.layouts.find((l) => l.slideType === type)?.slideIndex ?? 0) : null)} data-testid={`use-${type}`} />
                {SLIDE_TYPE_LABELS[type]}
              </label>
            ))}
          </div>
        )}

        {missing.length > 0 && (
          <p role="alert" className="rounded-xl bg-accent-soft p-3 text-sm" data-testid="missing-required">
            Majburiy turlar biriktirilmagan: {missing.map((t) => SLIDE_TYPE_LABELS[t]).join(", ")}. Ular boʻlmaguncha shablonni faollashtirib boʻlmaydi.
          </p>
        )}
        {types.some((t) => DESIGN_TYPES.includes(t) && edit[t]!.slideIndex !== d.layouts.find((l) => l.slideType === t)?.slideIndex) && (
          <p className="text-sm text-muted">Dizayn manbai oʻzgardi: saqlaganda shablon qayta import qilinadi.</p>
        )}
      </section>

      <section className="card space-y-3 p-5" aria-label="Limitlar">
        <div>
          <h2 className="font-semibold">Maydon limitlari</h2>
          <p className="text-sm text-muted">
            Limitlar shablon maketidagi matn qutisining oʻlchami va shriftidan hisoblangan. AI ga promptda beriladi; AI limitdan oshirsa slayd qayta soʻraladi, keyin matn soʻz chegarasida qisqartiriladi. Minimal shrift 14 pt dan past boʻlmaydi.
          </p>
        </div>
        {types.length === 0 && <p className="text-sm text-muted">Hech qaysi tur biriktirilmagan.</p>}
        {types.map((type) => (
          <details key={type} open={open === type} onToggle={(e) => (e.currentTarget.open ? setOpen(type) : open === type && setOpen(null))} className="rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-sm font-semibold">
              {SLIDE_TYPE_LABELS[type]} <span className="font-normal text-muted">({type})</span>
            </summary>
            <div className="mt-3">
              <LimitsEditor type={type} value={edit[type]!.placeholders} defaults={d.defaults[type]} onChange={(next) => change({ ...edit, [type]: { ...edit[type]!, placeholders: next } })} />
            </div>
          </details>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={state.busy || !dirty} className="btn bg-brand text-on-brand" data-testid="save-layouts" onClick={() => void save()}>
            {state.busy ? <Spinner /> : <Save className="size-4" aria-hidden="true" />} Turlar va limitlarni saqlash
          </button>
          {state.saved && (
            <span role="status" className="text-sm text-brand-strong" data-testid="layouts-saved">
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
            <p className="text-sm text-muted">Har bir tur uchun namuna slayd (joriy limitlar bilan). Test tugmasi namunaviy mavzuda toʻliq prezentatsiya yasab yuklab beradi.</p>
          </div>
          <button type="button" disabled={testing || dirty} className="btn border border-line" data-testid="test-template" title={dirty ? "Avval oʻzgarishlarni saqlang" : undefined} onClick={() => void test()}>
            {testing ? <Spinner /> : <Download className="size-4" aria-hidden="true" />} Sinov prezentatsiyasi
          </button>
        </div>
        <ErrorNote code={testError} />
        {d.theme ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="type-previews">
            {types.map((type) => (
              <li key={type}>
                <div className="overflow-hidden rounded-lg border border-line">
                  <SlideView slide={preview(type)} theme={d.theme!} index={3} label={SLIDE_TYPE_LABELS[type]} />
                </div>
                <p className="mt-1 text-center text-xs text-muted">{SLIDE_TYPE_LABELS[type]}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Dizayn tayyor emas.</p>
        )}
      </section>
    </>
  );
}
