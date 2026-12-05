"use client";

import { Hourglass } from "lucide-react";
import { usePreferences } from "./preferences";

export function Loading() {
  const { t } = usePreferences();
  return <p className="p-10 text-center text-muted">{t.common.loading}</p>;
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

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="mb-5 text-2xl font-bold tracking-tight">{children}</h1>;
}

export function SoonBadge() {
  const { t } = usePreferences();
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
