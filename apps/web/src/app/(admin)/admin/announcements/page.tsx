"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AdminAnnouncementDto, AnnouncementStatus } from "@akadembot/shared";
import { ActionError, List, useAction, when } from "@/components/admin/common";
import { Modal } from "@/components/modal";
import { api, errorCode } from "@/lib/api";
import { authHeaders } from "@/lib/telegram";
import { useLoad } from "@/lib/use-load";

const CAPTION_LIMIT = 1024;
const TEXT_LIMIT = 4096;
const DELETE_WINDOW_MS = 48 * 3600_000;
const IMAGE_MAX = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Serverdagi yuklangan rasmni (admin ruxsati bilan) koʻrsatadi: Mini App da cookie oʻrniga Bearer kerak. */
function useUploadedImage(id: string | null) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return setSrc(null);
    let url: string | null = null;
    let cancelled = false;
    fetch(`/api/admin/announcements/${id}/image`, { headers: authHeaders() })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob && !cancelled) setSrc((url = URL.createObjectURL(blob)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return src;
}

/** Roʻyxat kartasidagi kichik rasm. */
function Thumb({ a }: { a: AdminAnnouncementDto }) {
  const src = useUploadedImage(a.imageUploaded ? a.id : null) ?? a.imageUrl;
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className="mt-2 max-h-40 rounded-xl object-cover" data-testid="announcement-thumb" /> : null;
}

const STATUS: Record<AnnouncementStatus, { label: string; tone: string }> = {
  DRAFT: { label: "Qoralama", tone: "bg-surface-2 text-muted" },
  SENDING: { label: "Yuborilmoqda", tone: "bg-brand-soft text-brand" },
  SENT: { label: "Yuborildi", tone: "bg-brand-soft text-brand" },
  DELETING: { label: "Oʻchirilmoqda", tone: "bg-accent-soft" },
  DELETED: { label: "Oʻchirildi", tone: "bg-surface-2 text-muted" },
};

/** Belgilarsiz matn: roʻyxatda va uzunlik hisobida (Telegram caption/matn chegarasi shunga qarab). */
const plain = (body: string) =>
  body.replace(/\[([^\]\n]*)\]\((https?:\/\/[^\s)]*)\)/g, "$1").replace(/\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*/g, "$1").replace(/(^|[\s(])_(?=\S)([^_\n]+?)(?<=\S)_(?=$|[\s).,!?:;])/g, "$1$2");
const plainLength = (title: string, body: string) => (title + "\n\n" + plain(body)).length;

/** Telegramdagi koʻrinishga yaqin oldindan koʻrish (xavfsiz: matn React orqali chiqariladi). */
function Preview({ title, body, imageUrl, buttonText }: { title: string; body: string; imageUrl?: string | null; buttonText?: string | null }) {
  const parts = body.split(/(\*\*[^*\n]+\*\*|_[^_\n]+_|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g);
  return (
    <div className="max-w-sm overflow-hidden rounded-2xl border border-line bg-surface-2 text-sm" data-testid="announcement-preview">
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="max-h-48 w-full object-cover" />
      )}
      <div className="p-3">
        <p className="whitespace-pre-line break-words">
          <b>{title}</b>
          {"\n\n"}
          {parts.map((p, i) => {
            if (/^\*\*.+\*\*$/.test(p)) return <b key={i}>{p.slice(2, -2)}</b>;
            if (/^_.+_$/.test(p)) return <i key={i}>{p.slice(1, -1)}</i>;
            const link = p.match(/^\[(.+)\]\(.+\)$/);
            return link ? (
              <span key={i} className="text-brand underline">
                {link[1]}
              </span>
            ) : (
              p
            );
          })}
        </p>
      </div>
      {buttonText && <div className="border-t border-line p-2 text-center font-medium text-brand">{buttonText}</div>}
    </div>
  );
}

function SendPreview({ a }: { a: AdminAnnouncementDto }) {
  const uploaded = useUploadedImage(a.imageUploaded ? a.id : null);
  return <Preview title={a.title} body={a.body} imageUrl={uploaded ?? a.imageUrl} buttonText={a.buttonText} />;
}

function Progress({ a }: { a: AdminAnnouncementDto }) {
  const p = a.progress;
  if (a.status === "DRAFT" || p.total === 0) {
    return a.status === "DRAFT" ? null : <p className="mt-2 text-sm text-muted">Telegramga yuboriladigan foydalanuvchi boʻlmadi (faqat ilovada koʻrinadi).</p>;
  }
  const done = p.sent + p.failed + p.blocked;
  const pct = Math.min(100, Math.round((done / p.total) * 100));
  const deleting = a.status === "DELETING" || a.status === "DELETED";
  return (
    <div className="mt-3" data-testid="announcement-progress">
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Yuborish jarayoni">
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-sm">
        Yuborildi: <b>{p.sent}</b> · Xato: <b>{p.failed}</b> · Botni bloklagan: <b>{p.blocked}</b> · Jami: <b>{p.total}</b>
        {a.status === "SENDING" && p.etaSeconds !== null && <span className="text-muted"> · taxminan {p.etaSeconds < 60 ? `${p.etaSeconds} soniya` : `${Math.ceil(p.etaSeconds / 60)} daqiqa`} qoldi</span>}
      </p>
      {deleting && (
        <p className="mt-1 text-sm text-muted" data-testid="delete-progress">
          Chatlardan oʻchirildi: <b>{p.deleted}</b>
          {p.gone > 0 && <> · allaqachon yoʻq: {p.gone}</>}
          {a.status === "DELETING" && p.sent - p.deleted - p.gone - p.undeletable > 0 && <> · qoldi: {p.sent - p.deleted - p.gone - p.undeletable}</>}
        </p>
      )}
      {p.undeletable > 0 && (
        <p role="note" className="mt-2 rounded-xl bg-accent-soft p-3 text-sm" data-testid="undeletable-note">
          {p.undeletable} ta xabarni Telegram oʻchirishga ruxsat bermadi, ular chatlarda qoladi.
        </p>
      )}
    </div>
  );
}

type Draft = { title: string; body: string; imageUrl: string; imageFile: string | null; buttonText: string; buttonUrl: string; buttonKind: "url" | "webapp" };
const EMPTY: Draft = { title: "", body: "", imageUrl: "", imageFile: null, buttonText: "", buttonUrl: "", buttonKind: "url" };

export default function Announcements() {
  const list = useLoad<AdminAnnouncementDto[]>("/admin/announcements");
  const { busy, error, run } = useAction(list.reload);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [sendFor, setSendFor] = useState<AdminAnnouncementDto | null>(null);
  const [deleteFor, setDeleteFor] = useState<AdminAnnouncementDto | null>(null);
  const [audience, setAudience] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  // Yuborilayotgan yoki oʻchirilayotgan eʼlon bor ekan, progress har 3 soniyada yangilanadi.
  const active = list.data?.some((a) => a.status === "SENDING" || a.status === "DELETING") ?? false;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => void list.reload(), 3000);
    return () => clearInterval(timer);
  }, [active, list]);

  const hasImage = Boolean(draft.imageFile || draft.imageUrl.trim());
  const limit = hasImage ? CAPTION_LIMIT : TEXT_LIMIT;
  const length = plainLength(draft.title.trim(), draft.body.trim());
  const buttonOk = Boolean(draft.buttonText.trim()) === Boolean(draft.buttonUrl.trim());
  const valid = !uploading && draft.title.trim().length >= 3 && draft.body.trim().length >= 3 && length <= limit && buttonOk;

  /** Belgilangan matnni belgi bilan oʻraydi (qalin/kursiv/havola). */
  const wrap = (open: string, close: string, fallback: string) => {
    const el = bodyRef.current;
    const start = el?.selectionStart ?? draft.body.length;
    const end = el?.selectionEnd ?? draft.body.length;
    const picked = draft.body.slice(start, end) || fallback;
    set("body", `${draft.body.slice(0, start)}${open}${picked}${close}${draft.body.slice(end)}`);
  };
  const link = () => wrap("[", "](https://)", "matn");

  const clearImage = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setImageError(null);
    set("imageFile", null);
    if (fileRef.current) fileRef.current.value = "";
  };

  /** Rasmni tanlash: avval brauzerda tekshiriladi va koʻrsatiladi, keyin serverga yuklanadi. */
  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    if (!IMAGE_TYPES.includes(file.type)) return void setImageError("Rasm faqat JPG, PNG yoki WebP boʻlishi kerak.");
    if (file.size > IMAGE_MAX) return void setImageError("Rasm hajmi 5 MB dan oshmasin.");
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    set("imageUrl", "");
    set("imageFile", null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api<{ imageFile: string }>("/admin/announcements/image", { method: "POST", form });
      set("imageFile", res.imageFile);
    } catch (e) {
      setPreview(null);
      setImageError(errorCode(e) === "file_too_large" ? "Rasm hajmi 5 MB dan oshmasin." : errorCode(e) === "image_type" ? "Rasm faqat JPG, PNG yoki WebP boʻlishi kerak." : "Rasmni yuklab boʻlmadi, qayta urinib koʻring.");
    } finally {
      setUploading(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api("/admin/announcements", {
        method: "POST",
        body: {
          title: draft.title,
          body: draft.body,
          imageUrl: draft.imageFile ? null : draft.imageUrl.trim() || null,
          imageFile: draft.imageFile,
          buttonText: draft.buttonText.trim() || null,
          buttonUrl: draft.buttonUrl.trim() || null,
          buttonKind: draft.buttonText.trim() ? draft.buttonKind : null,
        },
      });
      setDraft(EMPTY);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      if (fileRef.current) fileRef.current.value = "";
    });
  };

  const openSend = (a: AdminAnnouncementDto) => {
    setNotice(null);
    setAudience(null);
    setSendFor(a);
    api<{ recipients: number }>(`/admin/announcements/${a.id}/audience`)
      .then((r) => setAudience(r.recipients))
      .catch(() => setAudience(-1));
  };

  const old = (a: AdminAnnouncementDto) => a.startedAt !== null && Date.now() - new Date(a.startedAt).getTime() > DELETE_WINDOW_MS;

  return (
    <>
      <form onSubmit={submit} className="card mb-4 space-y-3 p-4" aria-label="Yangi eʼlon">
        <input className="field" value={draft.title} maxLength={120} onChange={(e) => set("title", e.target.value)} placeholder="Sarlavha" aria-label="Sarlavha" />
        <div>
          <div className="mb-1 flex flex-wrap gap-2" role="toolbar" aria-label="Formatlash">
            <button type="button" className="btn border border-line px-3 font-bold" onClick={() => wrap("**", "**", "qalin")} aria-label="Qalin">
              B
            </button>
            <button type="button" className="btn border border-line px-3 italic" onClick={() => wrap("_", "_", "kursiv")} aria-label="Kursiv">
              I
            </button>
            <button type="button" className="btn border border-line px-3 underline" onClick={link} aria-label="Havola">
              Havola
            </button>
          </div>
          <textarea ref={bodyRef} className="field resize-y" rows={5} value={draft.body} maxLength={3900} onChange={(e) => set("body", e.target.value)} placeholder="Matn" aria-label="Matn" />
          <p className={`mt-1 text-xs ${length > limit ? "font-semibold text-accent" : "text-muted"}`} data-testid="announcement-count">
            {length} / {limit} belgi{draft.imageUrl.trim() ? " (rasm bilan matn 1024 belgigacha)" : ""}
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn cursor-pointer border border-line">
              {preview ? "Rasmni almashtirish" : "Rasm yuklash"}
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Rasm fayli" data-testid="announcement-image-input" onChange={(e) => void pickImage(e.target.files?.[0])} />
            </label>
            {preview && (
              <button type="button" className="btn border border-line" onClick={clearImage}>
                Rasmni olib tashlash
              </button>
            )}
            <span className="text-xs text-muted">JPG, PNG yoki WebP, 5 MB gacha{uploading ? " · yuklanmoqda…" : draft.imageFile ? " · yuklandi ✓" : ""}</span>
          </div>
          {imageError && (
            <p role="alert" className="text-sm text-accent" data-testid="announcement-image-error">
              {imageError}
            </p>
          )}
          {!preview && <input className="field" type="url" value={draft.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} placeholder="yoki rasm havolasi (ixtiyoriy, https://...)" aria-label="Rasm havolasi" />}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input className="field" value={draft.buttonText} maxLength={64} onChange={(e) => set("buttonText", e.target.value)} placeholder="Tugma matni (ixtiyoriy)" aria-label="Tugma matni" />
          <input className="field" type="url" value={draft.buttonUrl} onChange={(e) => set("buttonUrl", e.target.value)} placeholder="Tugma havolasi (https://...)" aria-label="Tugma havolasi" />
          <select className="field" value={draft.buttonKind} onChange={(e) => set("buttonKind", e.target.value as Draft["buttonKind"])} aria-label="Tugma turi">
            <option value="url">Havola</option>
            <option value="webapp">Ilovada ochish</option>
          </select>
        </div>
        {!buttonOk && <p className="text-sm text-accent">Tugma uchun matn ham, havola ham kerak.</p>}
        {(draft.title.trim() || draft.body.trim()) && <Preview title={draft.title.trim()} body={draft.body.trim()} imageUrl={preview ?? (draft.imageUrl.trim() || null)} buttonText={draft.buttonText.trim() || null} />}
        <button type="submit" disabled={busy || !valid} className="btn bg-brand text-on-brand">
          Qoralama sifatida saqlash
        </button>
        <p className="text-xs text-muted">Saqlangandan keyin avval “Sinov” bilan oʻzingizga yuborib koʻring, keyin hammaga yuboring.</p>
      </form>

      <ActionError code={error} />
      <List items={list.data ?? undefined} failed={list.failed} reload={list.reload} empty="Hali eʼlon yoʻq.">
        {(a) => (
          <li key={a.id} className="card p-4" data-testid="announcement-card">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[a.status].tone}`} data-testid="announcement-status">
                {STATUS[a.status].label}
              </span>
              <p className="font-semibold">{a.title}</p>
              <span className="ml-auto text-xs text-muted">{when(a.createdAt)}</span>
            </div>
            <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm">{plain(a.body)}</p>
            <Thumb a={a} />
            <Progress a={a} />
            {a.status !== "DELETED" && a.status !== "DELETING" && (
              <div className="mt-3 flex flex-wrap gap-2">
                {a.status === "DRAFT" && (
                  <>
                    <button
                      type="button"
                      className="btn border border-line"
                      disabled={busy}
                      onClick={() => {
                        setNotice(null);
                        void run(async () => {
                          await api(`/admin/announcements/${a.id}/test`, { method: "POST" });
                          setNotice("Sinov xabari Telegramingizga yuborildi.");
                        });
                      }}
                    >
                      Sinov: oʻzimga yuborish
                    </button>
                    <button type="button" className="btn bg-brand text-on-brand" disabled={busy} onClick={() => openSend(a)}>
                      Hammaga yuborish
                    </button>
                  </>
                )}
                <button type="button" className="btn border border-line text-accent" disabled={busy} onClick={() => setDeleteFor(a)}>
                  Oʻchirish
                </button>
              </div>
            )}
          </li>
        )}
      </List>
      {notice && (
        <p role="status" className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
          {notice}
        </p>
      )}

      <Modal open={sendFor !== null} title="Hammaga yuborish" onClose={() => setSendFor(null)}>
        {sendFor && (
          <div className="space-y-3">
            <p data-testid="send-confirm-count">
              {audience === null ? "Hisoblanmoqda…" : audience < 0 ? "Sonini aniqlab boʻlmadi." : <>Bu eʼlon <b>{audience}</b> ta foydalanuvchiga ketadi (faol, botni bloklamagan, ban qilinmagan).</>}
            </p>
            <SendPreview a={sendFor} />
            <p className="text-sm text-muted">Eʼlon ilovadagi bildirishnomalarda ham koʻrinadi. Majburiy obuna bu xabarga taʼsir qilmaydi.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn border border-line" onClick={() => setSendFor(null)}>
                Bekor qilish
              </button>
              <button
                type="button"
                className="btn bg-brand text-on-brand"
                disabled={busy || audience === null}
                onClick={() => {
                  const target = sendFor;
                  setSendFor(null);
                  void run(() => api(`/admin/announcements/${target.id}/send`, { method: "POST" }));
                }}
              >
                Ha, yuborish
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={deleteFor !== null} title="Eʼlonni oʻchirish" onClose={() => setDeleteFor(null)}>
        {deleteFor && (
          <div className="space-y-3">
            <p data-testid="delete-confirm">Bu eʼlon barcha foydalanuvchilardan ham oʻchiriladi. Davom etasizmi?</p>
            {old(deleteFor) && (
              <p role="note" className="rounded-xl bg-accent-soft p-3 text-sm" data-testid="delete-48h-warning">
                Diqqat: Telegram botga xabarni yuborilganidan keyin faqat 48 soat ichida oʻchirishga ruxsat beradi. Bu eʼlon eski, shuning uchun chatlardagi xabarlar oʻchmay qoladi (ilovadagi nusxa baribir oʻchadi).
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn border border-line" onClick={() => setDeleteFor(null)}>
                Bekor qilish
              </button>
              <button
                type="button"
                className="btn bg-accent text-white"
                disabled={busy}
                onClick={() => {
                  const target = deleteFor;
                  setDeleteFor(null);
                  void run(() => api(`/admin/announcements/${target.id}/delete`, { method: "POST" }));
                }}
              >
                Ha, oʻchirish
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
