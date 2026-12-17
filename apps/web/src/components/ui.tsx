"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Hourglass, LoaderCircle, type LucideIcon } from "lucide-react";
import { useMiniApp } from "./mini-app";
import { usePreferences } from "./preferences";

export function Loading() {
  const { t } = usePreferences();
  return (
    <p className="flex items-center justify-center gap-2 p-10 text-muted" role="status">
      <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
      {t.common.loading}
    </p>
  );
}

export const Spinner = () => <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />;

export function Skeleton({ className = "h-20" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-surface-2 ${className}`} aria-hidden="true" />;
}

export function SkeletonList({ rows = 3, className = "h-20" }: { rows?: number; className?: string }) {
  const { t } = usePreferences();
  return (
    <div className="space-y-3" role="status" aria-label={t.common.loading}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={className} />
      ))}
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = usePreferences();
  return (
    <div className="p-10 text-center" role="alert">
      <p className="mb-4 text-muted">{t.common.loadError}</p>
      <button type="button" onClick={onRetry} className="btn bg-brand text-on-brand">
        {t.common.retry}
      </button>
    </div>
  );
}

/** Server xato kodini foydalanuvchi tiliga oʻgiradi. */
export function ErrorNote({ code, children }: { code: string | null; children?: React.ReactNode }) {
  const { t } = usePreferences();
  if (!code) return null;
  return (
    <p role="alert" className="animate-pop rounded-xl bg-accent-soft p-3 text-sm">
      {(t.errors as Record<string, string>)[code] ?? t.errors.server_error} {children}
    </p>
  );
}

export function EmptyState({ icon: Icon, text, children }: { icon: LucideIcon; text: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <p className="max-w-md text-muted">{text}</p>
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** "Orqaga" tugmasi: ichki sahifalarda (Mini Appda Telegramning oʻz tugmasi bor). */
export function BackLink({ href }: { href?: string }) {
  const router = useRouter();
  const { t } = usePreferences();
  const { active } = useMiniApp();
  if (active) return null;
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(href ?? "/"))}
      className="-ml-2 mb-2 inline-flex min-h-12 items-center gap-1.5 rounded-xl px-2 text-base font-medium text-muted hover:text-text"
    >
      <ArrowLeft className="size-5" aria-hidden="true" />
      {t.ux.back}
    </button>
  );
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="mb-5 text-2xl font-bold tracking-tight">{children}</h1>;
}

export function SoonBadge() {
  const { t } = usePreferences();
  // Mini App da "Tez orada" yozuvlari koʻrsatilmaydi.
  const { active } = useMiniApp();
  if (active) return null;
  return (
    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
      {t.common.soon}
    </span>
  );
}

export function ComingSoon({ title, note }: { title: string; note?: string }) {
  const { t } = usePreferences();
  return (
    <>
      <PageTitle>{title}</PageTitle>
      <div className="card flex flex-col items-center px-6 py-14 text-center">
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Hourglass className="size-7" aria-hidden="true" />
        </span>
        <SoonBadge />
        <p className="mt-3 max-w-md text-muted">{t.common.nextStage}</p>
        {note && <p className="mt-4 max-w-md break-words rounded-xl bg-surface-2 px-4 py-2 text-sm">{note}</p>}
      </div>
    </>
  );
}
