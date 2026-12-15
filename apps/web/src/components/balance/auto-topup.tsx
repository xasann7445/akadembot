"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Clock, Copy, Headset, LifeBuoy } from "lucide-react";
import { formatSom, TOPUP_LIMITS, type TopUpConfigDto, type TopUpDto } from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { fill } from "@/lib/i18n";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../auth";
import { useMiniApp } from "../mini-app";
import { usePreferences } from "../preferences";
import { ErrorNote, LoadError, Skeleton, Spinner } from "../ui";

const PRESETS = [10_000, 25_000, 50_000, 100_000];
const TTL_MS = 20 * 60_000;
const POLL_MS = 4000;

/** 8600123456789012 → "8600 1234 5678 9012" */
const groupCard = (value: string) => value.replace(/\D/g, "").replace(/(.{4})/g, "$1 ").trim();

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Eski WebView: vaqtinchalik maydon orqali
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(key);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 1800);
  };
  return { copied, copy };
}

function CopyButton({ id, text, label, copied, onCopy }: { id: string; text: string; label: string; copied: string | null; onCopy: (key: string, text: string) => void }) {
  const { t } = usePreferences();
  const done = copied === id;
  return (
    <button
      type="button"
      onClick={() => onCopy(id, text)}
      aria-label={label}
      data-testid={`copy-${id}`}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${done ? "border-brand bg-brand-soft text-brand-strong" : "border-line bg-surface text-text hover:bg-surface-2"}`}
    >
      {done ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      <span aria-live="polite">{done ? t.topup.copied : t.topup.copy}</span>
    </button>
  );
}

/** Yupqa halqa: qolgan vaqt */
function Ring({ leftMs, children }: { leftMs: number; children: React.ReactNode }) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, leftMs / TTL_MS));
  const low = leftMs < 2 * 60_000;
  return (
    <div className="relative grid size-28 shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="4" className="stroke-line" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className={`${low ? "stroke-accent" : "stroke-brand"} transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none`}
        />
      </svg>
      <div className="text-center">{children}</div>
    </div>
  );
}

function StickyAction({ children }: { children: React.ReactNode }) {
  // Telefonda pastki menyu ustida yopishib turadi, kompyuterda oddiy joyida.
  return (
    <div className="sticky bottom-[calc(4.75rem+var(--tg-bottom,0px))] z-10 -mx-4 bg-gradient-to-t from-bg via-bg to-transparent px-4 pb-2 pt-4 lg:bottom-4 lg:mx-0 lg:bg-none lg:px-0 lg:pb-0">{children}</div>
  );
}

const primary =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-5 text-base font-bold text-on-brand shadow-lg shadow-brand/25 transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none motion-reduce:transition-none";

function SupportButton({ url }: { url: string | null }) {
  const { t } = usePreferences();
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold hover:bg-surface-2">
      <Headset className="size-4" aria-hidden="true" />
      {t.topup.support}
    </a>
  );
}

export function AutoTopUp({ onChanged }: { onChanged: () => void }) {
  const { t } = usePreferences();
  const { me, refresh } = useAuth();
  const { haptic } = useMiniApp();
  const config = useLoad<TopUpConfigDto>("/topups/config");
  const { copied, copy } = useCopy();

  const [row, setRow] = useState<TopUpDto | null>(null);
  const [acked, setAcked] = useState(false);
  const [preset, setPreset] = useState<number | "other">(PRESETS[1]!);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [restored, setRestored] = useState(false);

  const changed$ = useRef(onChanged);
  changed$.current = onChanged;
  const refresh$ = useRef(refresh);
  refresh$.current = refresh;

  const minAmount = config.data?.min ?? TOPUP_LIMITS.min;
  const maxAmount = config.data?.max ?? TOPUP_LIMITS.max;
  const amount = preset === "other" ? Number(custom) : preset;
  const valid = Number.isInteger(amount) && amount >= minAmount && amount <= maxAmount;

  // Sahifa qayta ochilsa ochiq toʻlov tiklanadi.
  useEffect(() => {
    let cancelled = false;
    api<TopUpDto[]>("/topups").then(
      (rows) => {
        if (cancelled) return;
        const open = rows.find((r) => r.status === "PENDING" && r.uniqueAmount !== null && r.expiresAt && Date.parse(r.expiresAt) > Date.now());
        if (open) {
          setRow(open);
          setAcked(true);
        }
        setRestored(true);
      },
      () => !cancelled && setRestored(true),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const pending = row?.status === "PENDING";
  const rowId = row?.id;
  // Qolgan vaqt: soniyada bir yangilanadi; holat har 4 soniyada tekshiriladi.
  useEffect(() => {
    if (!rowId || !pending) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => {
      api<TopUpDto[]>("/topups").then(
        (rows) => {
          const next = rows.find((r) => r.id === rowId);
          if (!next || next.status === "PENDING") return;
          setRow(next);
          setConfirming(false);
          if (next.status === "APPROVED") {
            haptic("success");
            void refresh$.current();
          }
          changed$.current();
        },
        () => {},
      );
    }, POLL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [rowId, pending, haptic]);

  const start = useCallback(async () => {
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const created = await api<TopUpDto>("/topups/sms", { method: "POST", body: { amount } });
      setNow(Date.now());
      setRow(created);
      setAcked(created.uniqueAmount === created.amount);
      haptic("success");
    } catch (e) {
      const code = errorCode(e);
      if (code === "sms_not_configured" || code === "topup_unavailable") setUnavailable(true);
      else setError(code);
      haptic("error");
    } finally {
      setBusy(false);
    }
  }, [amount, valid, haptic]);

  const cancel = async () => {
    if (!row) return;
    setBusy(true);
    setError(null);
    try {
      await api<TopUpDto>(`/topups/${row.id}/cancel`, { method: "POST" });
      setRow(null);
      setConfirming(false);
      changed$.current();
    } catch (e) {
      const code = errorCode(e);
      setError(code);
      // Shu orada toʻlov tushgan boʻlishi mumkin: holatni yangilaymiz.
      if (code === "already_paid") {
        const rows = await api<TopUpDto[]>("/topups").catch(() => null);
        const next = rows?.find((r) => r.id === row.id);
        if (next) setRow(next);
        void refresh$.current();
        changed$.current();
      }
    } finally {
      setBusy(false);
    }
  };

  if (config.failed) return <LoadError onRetry={() => void config.reload()} />;
  if (!config.data || !restored) {
    return (
      <div className="mx-auto max-w-xl space-y-3" aria-busy="true">
        <Skeleton className="h-6 w-48" />
        <div className="grid grid-cols-2 gap-3">
          {PRESETS.map((p) => (
            <Skeleton key={p} className="h-16" />
          ))}
        </div>
        <Skeleton className="h-14" />
      </div>
    );
  }

  const support = config.data.supportUrl;

  // ---- Avto-toʻlov mavjud emas ----
  if ((!config.data.auto || unavailable) && !(row && row.status !== "CANCELLED")) {
    return (
      <section className="card mx-auto max-w-xl space-y-4 p-6 text-center" data-testid="auto-unavailable">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-surface-2 text-muted">
          <LifeBuoy className="size-7" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold">{t.topup.unavailable}</h2>
        <p className="text-sm text-muted">{t.topup.unavailableHint}</p>
        <SupportButton url={support} />
      </section>
    );
  }

  const leftMs = row?.expiresAt ? Math.max(0, Date.parse(row.expiresAt) - now) : 0;
  const mmss = `${String(Math.floor(leftMs / 60_000)).padStart(2, "0")}:${String(Math.floor((leftMs % 60_000) / 1000)).padStart(2, "0")}`;

  // ---- Muvaffaqiyat ----
  if (row?.status === "APPROVED") {
    return (
      <section className="card mx-auto max-w-xl space-y-5 p-8 text-center" data-testid="auto-success" role="status">
        <div className="pay-pop mx-auto grid size-24 place-items-center rounded-full bg-brand-soft text-brand">
          <svg viewBox="0 0 24 24" className="size-14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" className="pay-check" />
          </svg>
        </div>
        <h2 className="pay-rise text-xl font-bold">{fill(t.topup.success, { amount: formatSom(row.amount) })}</h2>
        <div className="pay-rise rounded-2xl bg-surface-2 p-4">
          <p className="text-sm text-muted">{t.topup.newBalance}</p>
          <p className="text-3xl font-extrabold tabular-nums" data-testid="auto-new-balance">
            {formatSom(me.realBalance + me.bonusBalance)} <span className="text-lg font-semibold">{t.common.som}</span>
          </p>
        </div>
        <button type="button" onClick={() => { setRow(null); setAcked(false); }} className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-line bg-surface font-semibold hover:bg-surface-2">
          {t.topup.back}
        </button>
      </section>
    );
  }

  // ---- Muddat tugadi ----
  if (row && (row.status === "EXPIRED" || (row.status === "PENDING" && leftMs === 0))) {
    return (
      <section className="card mx-auto max-w-xl space-y-4 p-6 text-center" data-testid="auto-expired" role="status">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-surface-2 text-muted">
          <Clock className="size-8" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-muted">{t.topup.expired}</h2>
        <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{t.topup.lost}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => { setRow(null); setAcked(false); void api(`/topups/${row.id}/cancel`, { method: "POST" }).catch(() => {}); }} className={`${primary} sm:w-auto`} data-testid="auto-retry">
            {t.topup.retry}
          </button>
          <SupportButton url={support} />
        </div>
      </section>
    );
  }

  // ---- Summa band: boshqa summa taklif qilindi ----
  if (row && row.status === "PENDING" && row.uniqueAmount !== null && row.uniqueAmount !== row.amount && !acked) {
    return (
      <section className="mx-auto max-w-xl space-y-4" data-testid="auto-busy">
        <div className="rounded-2xl border border-accent bg-accent-soft p-5">
          <AlertTriangle className="mb-2 size-6 text-accent" aria-hidden="true" />
          <p className="text-base font-semibold">{fill(t.topup.busy, { base: formatSom(row.amount), amount: formatSom(row.uniqueAmount) })}</p>
        </div>
        <ErrorNote code={error} />
        <StickyAction>
          <button type="button" onClick={() => setAcked(true)} className={primary} data-testid="auto-busy-continue">
            {fill(t.topup.busyContinue, { amount: formatSom(row.uniqueAmount) })}
          </button>
        </StickyAction>
        <button type="button" onClick={() => void cancel()} disabled={busy} className="mx-auto flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-accent">
          {busy && <Spinner />}
          {t.topup.cancel}
        </button>
      </section>
    );
  }

  // ---- Toʻlov kutilmoqda ----
  if (row && row.status === "PENDING" && row.uniqueAmount !== null) {
    const exact = row.uniqueAmount;
    const card = config.data.cardNumber ?? "";
    return (
      <section className="mx-auto max-w-xl space-y-4" data-testid="auto-pay">
        <div className="card overflow-hidden">
          <div className="space-y-4 bg-gradient-to-br from-brand-soft to-surface p-5 sm:p-6">
            <p className="text-sm font-semibold text-brand-strong">{fill(t.topup.exact, { amount: formatSom(exact) })}</p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-4xl font-extrabold tabular-nums tracking-tight sm:text-5xl" data-testid="auto-amount">
                {formatSom(exact)} <span className="text-xl font-bold">{t.common.som}</span>
              </p>
              <CopyButton id="amount" text={String(exact)} label={t.topup.copy} copied={copied} onCopy={copy} />
            </div>
            <div className="flex items-center gap-4">
              <Ring leftMs={leftMs}>
                <span className="block text-2xl font-bold tabular-nums" data-testid="auto-timer" aria-label={t.topup.timeLeft}>
                  {mmss}
                </span>
              </Ring>
              <p className="text-sm font-medium">{t.topup.exactNote}</p>
            </div>
          </div>

          <div className="space-y-3 border-t border-line p-5 sm:p-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t.topup.cardNumber}</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                <p className="text-2xl font-bold tabular-nums tracking-wider sm:text-3xl" data-testid="card-number">
                  {groupCard(card)}
                </p>
                <CopyButton id="card" text={card.replace(/\D/g, "")} label={t.topup.copy} copied={copied} onCopy={copy} />
              </div>
            </div>
            {config.data.cardHolder && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t.topup.cardHolder}</p>
                <p className="mt-0.5 text-base font-semibold" data-testid="card-holder">
                  {config.data.cardHolder}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 border-t border-line bg-surface-2 px-5 py-4 sm:px-6" role="status" aria-live="polite" data-testid="auto-waiting">
            <span className="relative flex size-3" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-3 rounded-full bg-brand" />
            </span>
            <span className="text-sm font-semibold">⏳ {t.topup.waiting}</span>
          </div>
        </div>

        <ErrorNote code={error} />

        {!confirming ? (
          <button type="button" onClick={() => setConfirming(true)} disabled={busy} data-testid="auto-cancel" className="mx-auto flex min-h-11 items-center justify-center px-4 text-sm font-semibold text-accent underline-offset-4 hover:underline">
            {t.topup.cancel}
          </button>
        ) : (
          <div className="pay-rise card space-y-3 border-accent p-4" role="alertdialog" aria-label={t.topup.cancel} data-testid="auto-cancel-confirm">
            <p className="text-sm font-medium">{t.topup.cancelConfirm}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => void cancel()} disabled={busy} data-testid="auto-cancel-yes" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-accent bg-accent-soft font-semibold text-accent">
                {busy && <Spinner />}
                {t.topup.cancelYes}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand font-semibold text-on-brand">
                {t.topup.cancelNo}
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ---- Summani tanlash ----
  return (
    <section className="mx-auto max-w-xl space-y-5" data-testid="auto-choose">
      <h2 className="text-lg font-bold">{t.topup.amount}</h2>
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={t.topup.amount}>
        {PRESETS.map((value) => {
          const on = preset === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPreset(value)}
              className={`min-h-16 rounded-2xl border-2 px-3 text-xl font-bold tabular-nums transition-colors motion-reduce:transition-none ${on ? "border-brand bg-brand-soft text-brand-strong shadow-sm" : "border-line bg-surface hover:border-brand/50"}`}
            >
              {formatSom(value)}
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={preset === "other"}
          onClick={() => setPreset("other")}
          className={`col-span-2 min-h-14 rounded-2xl border-2 px-3 text-base font-semibold transition-colors motion-reduce:transition-none ${preset === "other" ? "border-brand bg-brand-soft text-brand-strong shadow-sm" : "border-line bg-surface hover:border-brand/50"}`}
        >
          {t.topup.other}
        </button>
      </div>

      {preset === "other" && (
        <div className="pay-rise space-y-1">
          <input
            className="field !min-h-16 !rounded-2xl text-center text-3xl font-bold tabular-nums"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            placeholder={t.topup.otherPlaceholder}
            aria-label={t.topup.other}
            value={custom ? formatSom(Number(custom)) : ""}
            onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 9))}
          />
          <p className={`text-center text-xs ${custom && !valid ? "font-semibold text-accent" : "text-muted"}`}>{fill(t.topup.limits, { min: formatSom(minAmount), max: formatSom(maxAmount) })}</p>
        </div>
      )}

      <div className="rounded-2xl bg-surface-2 p-4 text-center">
        <p className="text-sm text-muted">{t.topup.selected}</p>
        <p className="text-3xl font-extrabold tabular-nums" data-testid="auto-selected">
          {valid ? formatSom(amount) : "—"} <span className="text-lg font-semibold">{t.common.som}</span>
        </p>
      </div>

      <ErrorNote code={error} />

      <StickyAction>
        <button type="button" onClick={() => void start()} disabled={!valid || busy} data-testid="auto-start" className={primary}>
          {busy && <Spinner />}
          {t.topup.pay}
          {valid && ` · ${formatSom(amount)} ${t.common.som}`}
        </button>
      </StickyAction>
    </section>
  );
}
