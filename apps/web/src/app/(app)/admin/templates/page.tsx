"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import type { AdminTemplateDto } from "@akadembot/shared";
import { api } from "@/lib/api";
import { sendFile } from "@/lib/upload";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { CATEGORY_OPTIONS, DeleteNote, StatusBadge, categoryLabel, dateOf } from "@/components/admin/template-parts";
import { Modal } from "@/components/modal";
import { ErrorNote, LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

interface Data {
  items: AdminTemplateDto[];
  total: number;
  page: number;
  pageSize: number;
  limits: { maxMb: number };
}

const PAGE_SIZE = 15;
const baseName = (file: string) => file.replace(/\.pptx$/i, "").replace(/[_-]+/g, " ").trim();

interface AccentReport {
  changed: { id: string; name: string }[];
  untouched: { id: string; name: string; weak: string[] }[];
}

/** Hamma shablonning avtomatik urgʻu ranglarini qayta hisoblash (qoʻlda berilganlarga tegmaydi). */
function RecomputeAccents({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<AccentReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setReport(await api<AccentReport>("/admin/templates/recompute-accents", { method: "POST", body: {} }));
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    if (busy) return;
    setOpen(false);
    setReport(null);
  };
  return (
    <>
      <button type="button" className="btn border border-line" onClick={() => setOpen(true)} data-testid="recompute-accents">
        Barcha accent ranglarni qayta hisoblash
      </button>
      <Modal open={open} title="Accent ranglarni qayta hisoblash" onClose={close}>
        {report ? (
          <div className="space-y-3 text-sm" data-testid="accents-report">
            <p>
              <b>{report.changed.length} ta</b> shablon yangilandi{report.changed.length > 0 && `: ${report.changed.map((t) => t.name).join(", ")}`}.
            </p>
            <p>
              <b>{report.untouched.length} ta</b> shablonga tegilmadi (accent ranglari qoʻlda berilgan){report.untouched.length > 0 && `: ${report.untouched.map((t) => t.name + (t.weak.length ? ` — kontrasti past: ${t.weak.join(", ")}` : "")).join("; ")}`}.
            </p>
            <div className="flex justify-end">
              <button type="button" className="btn border border-line" onClick={close}>
                Yopish
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p>Avtomatik hisoblangan accent ranglar yangi qoidalar bilan qayta hisoblanadi (fonga kontrasti kamida 4.5:1, bir-biridan farqli). Qoʻlda oʻzgartirilgan shablonlarga tegilmaydi. Davom etasizmi?</p>
            <ErrorNote code={error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn border border-line" onClick={close}>
                Bekor qilish
              </button>
              <button type="button" disabled={busy} className="btn bg-brand text-on-brand" onClick={() => void run()} data-testid="confirm-recompute">
                {busy && <Spinner />}
                Ha, qayta hisoblash
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export default function TemplatesAdmin() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [remove, setRemove] = useState<AdminTemplateDto | null>(null);

  // Qidiruv yozib boʻlingach (300 ms) yuboriladi.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (search) params.set("q", search);
  if (category) params.set("category", category);
  if (status) params.set("status", status);
  const { data, failed, reload } = useLoad<Data>(`/admin/templates?${params}`);
  const { busy, error, run } = useAction(reload);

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

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const from = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const filter = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setPage(1);
  };

  return (
    <div className="max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Shablonlar</PageTitle>
        <div className="flex flex-wrap gap-2">
          <RecomputeAccents onDone={reload} />
          <button type="button" className="btn bg-brand text-on-brand" onClick={() => setCreating((v) => !v)} aria-expanded={creating} data-testid="new-template">
            <Plus className="size-4" aria-hidden="true" /> Yangi shablon
          </button>
        </div>
      </div>

      {creating && <CreateForm maxMb={data.limits.maxMb} />}

      <section className="card space-y-3 p-4" aria-label="Filtrlar">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative block text-sm">
            <span className="sr-only">Nom boʻyicha qidirish</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input className="field w-full pl-9" placeholder="Nom boʻyicha qidirish" value={q} onChange={(e) => setQ(e.target.value)} data-testid="template-search" />
          </label>
          <select className="field" aria-label="Kategoriya" value={category} onChange={filter(setCategory)} data-testid="filter-category">
            <option value="">Barcha kategoriyalar</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select className="field" aria-label="Holat" value={status} onChange={filter(setStatus)} data-testid="filter-status">
            <option value="">Barcha holatlar</option>
            <option value="active">Faol</option>
            <option value="inactive">Nofaol</option>
            <option value="processing">Import qilinmoqda</option>
            <option value="failed">Xato</option>
          </select>
        </div>
      </section>

      <ActionError code={error} />

      <section className="card overflow-x-auto" aria-label="Shablonlar roʻyxati">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-muted">
            <tr>
              <th className="p-3">Preview</th>
              <th className="p-3">Nomi</th>
              <th className="p-3">Kategoriya</th>
              <th className="p-3">Holat</th>
              <th className="p-3">Yaratilgan</th>
              <th className="p-3 text-right">Amallar</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((t) => (
              <tr key={t.id} className="border-b border-line last:border-0" data-testid="template-row" data-slug={t.slug}>
                <td className="p-3">
                  {t.previews?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.previews[0]} alt="" loading="lazy" className="h-14 w-24 rounded border border-line object-cover" />
                  ) : (
                    <span className="flex h-14 w-24 items-center justify-center rounded border border-dashed border-line text-xs text-muted">{t.status === "failed" ? "Yoʻq" : "Tayyorlanmoqda"}</span>
                  )}
                </td>
                <td className="max-w-[260px] p-3">
                  <Link href={`/admin/templates/${t.id}`} className="break-words font-semibold hover:text-brand">
                    {t.name}
                  </Link>
                  <p className="text-xs text-muted">
                    {t.slug}
                    {t.usedBy > 0 ? ` · ${t.usedBy} ta ish` : ""}
                  </p>
                  {t.status === "failed" && t.error && (
                    <p role="alert" className="mt-1 text-xs text-red-600">
                      {t.error}
                    </p>
                  )}
                </td>
                <td className="p-3">{categoryLabel(t.category)}</td>
                <td className="p-3">
                  <StatusBadge template={t} />
                </td>
                <td className="p-3 whitespace-nowrap">{dateOf(t.createdAt)}</td>
                <td className="p-3">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {t.status === "ready" && (
                      <button
                        type="button"
                        disabled={busy}
                        className="btn border border-line"
                        aria-label={t.enabled ? `${t.name}: nofaol qilish` : `${t.name}: faollashtirish`}
                        onClick={() => void run(() => api(`/admin/templates/${t.id}`, { method: "PATCH", body: { enabled: !t.enabled } }))}
                      >
                        {t.enabled ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                        <span className="hidden xl:inline">{t.enabled ? "Nofaol qilish" : "Faollashtirish"}</span>
                      </button>
                    )}
                    <Link href={`/admin/templates/${t.id}`} className="btn border border-line" aria-label={`${t.name}: koʻrish va tahrirlash`}>
                      <Pencil className="size-4" aria-hidden="true" /> <span className="hidden xl:inline">Koʻrish / tahrirlash</span>
                    </Link>
                    <button type="button" disabled={busy || t.status === "processing"} className="btn border border-line text-red-600" aria-label={`${t.name}: oʻchirish`} onClick={() => setRemove(t)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {data.items.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted">
                  Shablon topilmadi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-3 text-sm">
          <span className="text-muted" data-testid="template-count">
            {from}–{Math.min(data.total, data.page * data.pageSize)} / {data.total}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" className="btn border border-line" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Oldingi sahifa">
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span>
              {data.page} / {pages}
            </span>
            <button type="button" className="btn border border-line" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Keyingi sahifa">
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <Modal open={remove !== null} title="Shablonni oʻchirish" onClose={() => setRemove(null)}>
        <DeleteNote name={remove?.name ?? ""} usedBy={remove?.usedBy ?? 0} />
        {remove && <ErrorNote code={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn border border-line" onClick={() => setRemove(null)}>
            Bekor qilish
          </button>
          <button type="button" disabled={busy} className="btn bg-red-600 text-white" data-testid="confirm-delete" onClick={() => void run(() => api(`/admin/templates/${remove!.id}`, { method: "DELETE" })).then((ok) => ok && setRemove(null))}>
            {busy && <Spinner />}
            Ha, butunlay oʻchirish
          </button>
        </div>
      </Modal>
    </div>
  );
}

/** 1-qadam: fayl va asosiy maʼlumotlar. Yuklangach server tahlil qiladi; turlarni biriktirish shablon sahifasida. */
function CreateForm({ maxMb }: { maxMb: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("minimal");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const pick = (f: File | undefined) => {
    setError(null);
    if (!f) return;
    if (!/\.pptx$/i.test(f.name)) return setError("template_not_pptx");
    if (f.size > maxMb * 1024 * 1024) return setError("file_too_large");
    setFile(f);
    setName((n) => n || baseName(f.name));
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
    form.set("description", description);
    form.set("category", category);
    form.set("file", file);
    setError(null);
    setProgress(0);
    try {
      const created = await sendFile<AdminTemplateDto>("/api/admin/template-upload", "POST", form, setProgress);
      router.push(`/admin/templates/${created.id}`);
    } catch (err) {
      setError((err as Error).message);
      setProgress(null);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="card space-y-3 p-5" aria-label="Yangi shablon">
      <h2 className="font-semibold">1. Fayl va maʼlumotlar</h2>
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
          Kategoriya
          <select className="field" value={category} onChange={(e) => setCategory(e.target.value)} data-testid="new-category">
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          Tavsif
          <input className="field" value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />
        </label>
      </div>
      {progress !== null && (
        <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      <ErrorNote code={error} />
      <button type="submit" disabled={!file || !name.trim() || progress !== null} className="btn bg-brand text-on-brand" data-testid="template-upload">
        {progress !== null && <Spinner />}
        {progress !== null ? `Yuklanmoqda… ${progress}%` : "Yuklash va tahlil qilish"}
      </button>
      <p className="text-sm text-muted">Server faylni tahlil qiladi: namuna slaydlar, {"{{...}}"} belgilar va slayd turlarini taxmin qiladi, limitlarni hisoblaydi. Keyingi qadamda turlarni biriktirasiz va limitlarni tekshirasiz; shablon yashirin turadi.</p>
    </form>
  );
}
