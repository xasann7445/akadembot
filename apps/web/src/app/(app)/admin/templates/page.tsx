"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, RotateCcw, Trash2, Upload } from "lucide-react";
import type { AdminTemplateDto } from "@akadembot/shared";
import { api } from "@/lib/api";
import { authHeaders } from "@/lib/telegram";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { Modal } from "@/components/modal";
import { ErrorNote, LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

interface Data {
  items: AdminTemplateDto[];
  limits: { maxMb: number };
}

const STATUS: Record<string, [string, string]> = {
  processing: ["Import qilinmoqda…", "bg-surface-2 text-muted"],
  ready: ["Tayyor", "bg-brand-soft text-brand-strong"],
  failed: ["Xato", "bg-red-100 text-red-700"],
};

const baseName = (file: string) => file.replace(/\.pptx$/i, "").replace(/[_-]+/g, " ").trim();

/** Yuklash: XHR (progress uchun). Oqim /api/admin/template-upload orqali API ga boradi. */
function sendFile(form: FormData, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/template-upload");
    for (const [k, v] of Object.entries(authHeaders())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let code = "server_error";
      try {
        code = JSON.parse(xhr.responseText).error ?? code;
      } catch {
        // javob JSON emas: umumiy xato
      }
      reject(new Error(code));
    };
    xhr.onerror = () => reject(new Error("server_error"));
    xhr.send(form);
  });
}

const TIER: Record<string, string> = { standard: "Standart", premium: "Premium", both: "Standart + Premium" };

export default function TemplatesAdmin() {
  const { data, failed, reload } = useLoad<Data>("/admin/templates");
  const { busy, error, run } = useAction(reload);
  const [edit, setEdit] = useState<AdminTemplateDto | null>(null);
  const [remove, setRemove] = useState<AdminTemplateDto | null>(null);

  // Import tugaguncha holat avtomatik yangilanadi.
  const processing = data?.items.some((t) => t.status === "processing") ?? false;
  const refresh = useCallback(() => void reload(), [reload]);
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(refresh, 2500);
    return () => clearInterval(timer);
  }, [processing, refresh]);

  if (failed) return <LoadError onRetry={refresh} />;
  if (!data) return <SkeletonList rows={4} />;

  return (
    <div className="max-w-4xl space-y-5">
      <PageTitle>Shablonlar</PageTitle>
      <UploadForm maxMb={data.limits.maxMb} onDone={refresh} />
      <ActionError code={error} />
      <section className="space-y-3" aria-label="Shablonlar roʻyxati">
        {data.items.map((t, i) => (
          <article key={t.id} className="card flex flex-wrap items-center gap-4 p-4" data-testid="template-row" data-slug={t.slug}>
            <div className="flex w-full max-w-[300px] gap-1 sm:w-[300px]" aria-hidden={t.previews ? undefined : true}>
              {t.previews ? (
                t.previews.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={src} alt="" loading="lazy" className="h-auto w-1/3 rounded border border-line" />
                ))
              ) : (
                <span className="flex h-12 w-full items-center justify-center rounded border border-dashed border-line text-xs text-muted">{t.status === "failed" ? "Preview yoʻq" : t.builtin ? "Kod bilan chiziladi" : "Preview tayyorlanmoqda"}</span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words font-semibold">
                {t.name} <span className="text-sm font-normal text-muted">({t.slug})</span>
              </p>
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[t.status]![1]}`}>{STATUS[t.status]![0]}</span>
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{TIER[t.tier]}</span>
                {t.builtin && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">Ichki</span>}
                {t.status === "ready" && <span className={t.enabled ? "text-brand-strong" : "text-muted"}>{t.enabled ? "Saytda koʻrinadi" : "Yashirin"}</span>}
              </p>
              {(t.source || t.license || t.author) && (
                <p className="break-words text-sm text-muted">{[t.source && `Manba: ${t.source}`, t.license && `Litsenziya: ${t.license}`, t.author && `Muallif: ${t.author}`].filter(Boolean).join(" · ")}</p>
              )}
              {t.status === "failed" && t.error && (
                <p role="alert" className="text-sm text-red-600">
                  {t.error}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {t.status === "ready" && (
                <button type="button" disabled={busy} className="btn border border-line" onClick={() => void run(() => api(`/admin/templates/${t.id}`, { method: "PATCH", body: { enabled: !t.enabled } }))}>
                  {t.enabled ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  {t.enabled ? "Yashirish" : "Saytda koʻrsatish"}
                </button>
              )}
              {t.status === "failed" && (
                <button type="button" disabled={busy} className="btn border border-line" onClick={() => void run(() => api(`/admin/templates/${t.id}/retry`, { method: "POST", body: {} }))}>
                  <RotateCcw className="size-4" aria-hidden="true" /> Qayta urinish
                </button>
              )}
              <button type="button" disabled={busy || i === 0} aria-label="Yuqoriga" className="btn border border-line" onClick={() => void run(() => api(`/admin/templates/${t.id}/move`, { method: "POST", body: { direction: "up" } }))}>
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
              <button type="button" disabled={busy || i === data.items.length - 1} aria-label="Pastga" className="btn border border-line" onClick={() => void run(() => api(`/admin/templates/${t.id}/move`, { method: "POST", body: { direction: "down" } }))}>
                <ArrowDown className="size-4" aria-hidden="true" />
              </button>
              <button type="button" className="btn border border-line" onClick={() => setEdit(t)}>
                <Pencil className="size-4" aria-hidden="true" /> Tahrirlash
              </button>
              {!t.builtin && (
                <button type="button" disabled={busy || t.status === "processing"} className="btn border border-line text-red-600" onClick={() => setRemove(t)}>
                  <Trash2 className="size-4" aria-hidden="true" /> Oʻchirish
                </button>
              )}
            </div>
          </article>
        ))}
        {data.items.length === 0 && <p className="card p-5 text-muted">Hali shablon yoʻq.</p>}
      </section>

      <EditModal template={edit} busy={busy} onClose={() => setEdit(null)} onSave={(body) => void run(() => api(`/admin/templates/${edit!.id}`, { method: "PATCH", body })).then((ok) => ok && setEdit(null))} />
      <Modal open={remove !== null} title="Shablonni oʻchirish" onClose={() => setRemove(null)}>
        {remove && remove.usedBy > 0 ? (
          <p className="mb-4">
            <b>«{remove.name}» shabloni {remove.usedBy} ta ishda ishlatilgan.</b> Shablon roʻyxatdan va wizarddan olib tashlanadi, lekin bezak rasmlari saqlanadi — oldin yaratilgan taqdimotlar buzilmaydi.
          </p>
        ) : (
          <p className="mb-4">«{remove?.name}» shabloni va uning fayllari butunlay oʻchiriladi (hech qaysi ishda ishlatilmagan). Bu amalni qaytarib boʻlmaydi.</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn border border-line" onClick={() => setRemove(null)}>
            Bekor qilish
          </button>
          <button type="button" disabled={busy} className="btn bg-red-600 text-white" onClick={() => void run(() => api(`/admin/templates/${remove!.id}`, { method: "DELETE" })).then(() => setRemove(null))}>
            {busy && <Spinner />}
            Ha, oʻchirish
          </button>
        </div>
      </Modal>
    </div>
  );
}

function UploadForm({ maxMb, onDone }: { maxMb: number; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [tier, setTier] = useState("both");
  const [source, setSource] = useState("");
  const [license, setLicense] = useState("");
  const [author, setAuthor] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const pick = (f: File | undefined) => {
    setError(null);
    if (!f) return;
    if (!/\.pptx$/i.test(f.name)) return setError("template_not_pptx");
    if (f.size > maxMb * 1024 * 1024) return setError("file_too_large");
    setFile(f);
    setName(baseName(f.name));
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files[0]);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.set("name", name);
    form.set("tier", tier);
    form.set("source", source);
    form.set("license", license);
    form.set("author", author);
    form.set("file", file);
    setError(null);
    setProgress(0);
    try {
      await sendFile(form, setProgress);
      setFile(null);
      setName("");
      setSource("");
      setLicense("");
      setAuthor("");
      if (input.current) input.current.value = "";
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="card space-y-3 p-5" aria-label="Shablon yuklash">
      <h2 className="font-semibold">Shablon yuklash</h2>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center ${over ? "border-brand bg-brand-soft" : "border-line"}`}
      >
        <Upload className="size-6 text-brand" aria-hidden="true" />
        <p className="text-sm text-muted">{file ? `${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)` : `.pptx faylni shu yerga tashlang yoki tanlang (${maxMb} MB gacha)`}</p>
        <button type="button" className="btn border border-line" onClick={() => input.current?.click()}>
          Fayl tanlash
        </button>
        <input ref={input} type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" className="sr-only" aria-label="PPTX fayl" data-testid="template-file" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          Nomi
          <input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="space-y-1 text-sm">
          Daraja
          <select className="field" value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="both">Ikkalasi (Standart va Premium)</option>
            <option value="premium">Premium</option>
            <option value="standard">Standart</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          Manba (havola)
          <input className="field" value={source} maxLength={300} onChange={(e) => setSource(e.target.value)} />
        </label>
        <label className="space-y-1 text-sm">
          Litsenziya
          <input className="field" value={license} maxLength={200} onChange={(e) => setLicense(e.target.value)} />
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          Muallif
          <input className="field" value={author} maxLength={120} onChange={(e) => setAuthor(e.target.value)} />
        </label>
      </div>
      {progress !== null && (
        <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      <ErrorNote code={error} />
      <button type="submit" disabled={!file || !name.trim() || progress !== null} className="btn bg-brand text-on-brand">
        {progress !== null && <Spinner />}
        {progress !== null ? `Yuklanmoqda… ${progress}%` : "Yuklash"}
      </button>
      <p className="text-sm text-muted">Yuklangach shablon avtomatik import qilinadi (bir necha soniyadan daqiqagacha). Tayyor boʻlgach u yashirin turadi: previewni koʻrib, «Saytda koʻrsatish» ni bosing.</p>
    </form>
  );
}

function EditModal({ template, busy, onClose, onSave }: { template: AdminTemplateDto | null; busy: boolean; onClose: () => void; onSave: (body: object) => void }) {
  const [form, setForm] = useState({ name: "", tier: "both", source: "", license: "", author: "" });
  useEffect(() => {
    if (template) setForm({ name: template.name, tier: template.tier, source: template.source ?? "", license: template.license ?? "", author: template.author ?? "" });
  }, [template]);
  const set = (k: string) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <Modal open={template !== null} title="Shablonni tahrirlash" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(template?.builtin ? { tier: form.tier, source: form.source || null, license: form.license || null, author: form.author || null } : { ...form, source: form.source || null, license: form.license || null, author: form.author || null });
        }}
      >
        {!template?.builtin && (
          <label className="block space-y-1 text-sm">
            Nomi
            <input className="field" value={form.name} maxLength={80} onChange={set("name")} required />
          </label>
        )}
        <label className="block space-y-1 text-sm">
          Daraja
          <select className="field" data-testid="tier-select" value={form.tier} onChange={set("tier")}>
            <option value="both">Ikkalasi (Standart va Premium)</option>
            <option value="premium">Premium</option>
            <option value="standard">Standart</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          Manba
          <input className="field" value={form.source} maxLength={300} onChange={set("source")} />
        </label>
        <label className="block space-y-1 text-sm">
          Litsenziya
          <input className="field" value={form.license} maxLength={200} onChange={set("license")} />
        </label>
        <label className="block space-y-1 text-sm">
          Muallif
          <input className="field" value={form.author} maxLength={120} onChange={set("author")} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn border border-line" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" disabled={busy} className="btn bg-brand text-on-brand">
            Saqlash
          </button>
        </div>
      </form>
    </Modal>
  );
}
