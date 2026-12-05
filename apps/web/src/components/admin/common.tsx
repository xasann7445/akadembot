"use client";

// Admin panel faqat oʻzbek tilida (DECISIONS.md).

import { useCallback, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatSom, type Paged } from "@akadembot/shared";
import { errorCode } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { Modal } from "../modal";
import { ErrorNote, LoadError, SkeletonList } from "../ui";

export const som = (n: number) => `${formatSom(n)} soʻm`;
export const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });

/** Admin harakati: xatoni koʻrsatadi, muvaffaqiyatda roʻyxatni yangilaydi. */
export function useAction(after: () => unknown) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (work: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await work();
        await after();
        return true;
      } catch (e) {
        setError(errorCode(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [after],
  );
  return { busy, error, run };
}

/** Sabab majburiy boʻlgan amallar uchun oyna. */
export function ReasonModal({ title, onClose, onSubmit, children }: { title: string | null; onClose: () => void; onSubmit: (reason: string) => void; children?: ReactNode }) {
  const [reason, setReason] = useState("");
  const close = () => {
    setReason("");
    onClose();
  };
  return (
    <Modal open={title !== null} title={title ?? ""} onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(reason.trim());
          setReason("");
        }}
        className="space-y-3"
      >
        {children}
        <label className="block text-sm font-medium">
          Sabab
          <textarea className="field mt-1 resize-y" rows={3} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="btn border border-line">
            Bekor qilish
          </button>
          <button type="submit" disabled={reason.trim().length < 3} className="btn bg-brand text-on-brand">
            Tasdiqlash
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function usePaged<T>(path: string) {
  const [page, setPage] = useState(0);
  const loaded = useLoad<Paged<T>>(`${path}${path.includes("?") ? "&" : "?"}page=${page}`);
  return { ...loaded, page, setPage };
}

export function Pager({ page, more, setPage }: { page: number; more: boolean; setPage: (n: number) => void }) {
  if (page === 0 && !more) return null;
  return (
    <div className="mt-4 flex items-center justify-center gap-3">
      <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="btn border border-line px-3" aria-label="Oldingi sahifa">
        <ChevronLeft className="size-4" />
      </button>
      <span className="text-sm tabular-nums">{page + 1}</span>
      <button type="button" disabled={!more} onClick={() => setPage(page + 1)} className="btn border border-line px-3" aria-label="Keyingi sahifa">
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}

/** Yuklanish, xato va boʻsh holat. */
export function List<T>({ items, failed, reload, empty, children }: { items: T[] | undefined; failed: boolean; reload: () => unknown; empty: string; children: (item: T) => ReactNode }) {
  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!items) return <SkeletonList rows={3} />;
  if (!items.length) return <p className="card p-8 text-center text-muted">{empty}</p>;
  return <ul className="space-y-3">{items.map(children)}</ul>;
}

export const ActionError = ({ code }: { code: string | null }) => <ErrorNote code={code} />;

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {options.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`btn border ${value === id ? "border-brand bg-brand-soft text-brand-strong" : "border-line"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
