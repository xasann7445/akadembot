"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { usePreferences } from "./preferences";

/** Brauzerning oʻz <dialog> i: fokus tuzogʻi va Esc tayyor keladi. */
export function Modal({
  open,
  title,
  onClose,
  wide,
  children,
}: {
  open: boolean;
  title: string;
  onClose?: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const { t } = usePreferences();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
      className={`animate-pop m-auto rounded-2xl border border-line bg-surface p-0 text-text backdrop:bg-black/50 ${
        wide ? "w-[min(64rem,calc(100vw-1rem))]" : "w-[min(28rem,calc(100vw-2rem))]"
      }`}
    >
      <div className="p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          {onClose && (
            <button type="button" onClick={onClose} aria-label={t.nav.close} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-surface-2">
              <X className="size-4" />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
