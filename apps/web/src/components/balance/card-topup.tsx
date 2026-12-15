"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Copy, FileText, MessageCircle, X } from "lucide-react";
import { formatSom, TOPUP_LIMITS, type PublicConfigDto, type TopUpDto, type TopUpInfoDto } from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { fill } from "@/lib/i18n";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../auth";
import { Dropzone } from "../dropzone";
import { useMiniApp } from "../mini-app";
import { usePreferences } from "../preferences";
import { ErrorNote, Spinner } from "../ui";

type BotStatus = "awaiting" | "reviewing" | "approved" | "rejected" | "expired";

export function CardTopUp({ onSent }: { onSent: () => void }) {
  const { t } = usePreferences();
  const { data: info } = useLoad<TopUpInfoDto>("/topup/info");
  const { data: config } = useLoad<PublicConfigDto>("/auth/config");
  const { me } = useAuth();
  const { active: miniApp, haptic, close } = useMiniApp();
  const [inTelegram, setInTelegram] = useState(false);
  const [bot, setBot] = useState<{ id: string; url: string; status: BotStatus } | null>(null);
  const [botBusy, setBotBusy] = useState(false);
  useEffect(() => setInTelegram(/Telegram/i.test(navigator.userAgent)), []);

  // Sayt "chek keldi → tekshirilmoqda → tasdiqlandi" holatini kuzatadi.
  const sent$ = useRef(onSent);
  sent$.current = onSent;
  const botId = bot?.id;
  const botDone = bot ? ["approved", "rejected", "expired"].includes(bot.status) : true;
  useEffect(() => {
    if (!botId || botDone) return;
    const timer = setInterval(() => {
      api<{ status: BotStatus }>(`/topups/intent/${botId}`).then(({ status }) => {
        setBot((current) => {
          if (!current || current.status === status) return current;
          if (status !== "awaiting") sent$.current();
          return { ...current, status };
        });
      }, () => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [botId, botDone]);
  // Avtomatik (SMS) toʻlov: aniq summa, 20 daqiqa; sayt holatni kuzatadi.
  const [auto, setAuto] = useState<TopUpDto | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const autoId = auto?.id;
  const autoOpen = auto?.status === "PENDING";
  useEffect(() => {
    if (!autoId || !autoOpen) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => {
      api<TopUpDto[]>("/topups").then((rows) => {
        const row = rows.find((r) => r.id === autoId);
        if (row && row.status !== "PENDING") {
          setAuto(row);
          sent$.current();
        }
      }, () => {});
    }, 3000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [autoId, autoOpen]);
  const [preset, setPreset] = useState<number | "other">(TOPUP_LIMITS.presets[1]);
  const [custom, setCustom] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = preset === "other" ? Number(custom) : preset;
  const valid = Number.isInteger(amount) && amount >= TOPUP_LIMITS.min && amount <= TOPUP_LIMITS.max;

  if (!info) return null;
  if (!info.cardNumber) return <p className="card p-5 text-muted">{t.topup.closed}</p>;

  const copy = async () => {
    await navigator.clipboard?.writeText(info.cardNumber!.replace(/\s/g, "")).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pick = (files: File[]) => {
    setError(null);
    setSent(false);
    if (files[0]!.size > 5 * 1024 * 1024) return setError("file_too_large");
    setFile(files[0]!);
  };

  /** Galereya ochilmaydigan qurilmalar uchun: chek bot chatiga yuboriladi. */
  const sendViaBot = async () => {
    if (!valid) return;
    setBotBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string; url: string }>("/topups/intent", { method: "POST", body: { amount, chat: miniApp } });
      setBot({ id: res.id, url: res.url, status: "awaiting" });
      haptic("success");
      // Mini App: soʻrov chatga ketdi, oynani yopamiz. Brauzerda botni ochamiz.
      if (miniApp) close();
      else window.location.href = res.url;
    } catch (e) {
      setError(errorCode(e));
      haptic("error");
    } finally {
      setBotBusy(false);
    }
  };

  const startAuto = async () => {
    if (!valid) return;
    setAutoBusy(true);
    setError(null);
    try {
      setAuto(await api<TopUpDto>("/topups/sms", { method: "POST", body: { amount } }));
      setNow(Date.now());
      haptic("success");
    } catch (e) {
      setError(errorCode(e));
      haptic("error");
    } finally {
      setAutoBusy(false);
    }
  };
  const leftMs = auto?.expiresAt ? Math.max(0, Date.parse(auto.expiresAt) - now) : 0;
  const left = `${String(Math.floor(leftMs / 60_000)).padStart(2, "0")}:${String(Math.floor((leftMs % 60_000) / 1000)).padStart(2, "0")}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("amount", String(amount));
    form.append("file", file);
    try {
      await api("/topups", { method: "POST", form });
      setFile(null);
      setSent(true);
      onSent();
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="card space-y-5 p-5">
      <fieldset>
        <legend className="mb-2 font-semibold">{t.topup.amount}</legend>
        <div className="flex flex-wrap gap-2">
          {[...TOPUP_LIMITS.presets, "other" as const].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={preset === value}
              onClick={() => setPreset(value)}
              className={`btn border ${preset === value ? "border-brand bg-brand-soft text-brand-strong" : "border-line"}`}
            >
              {value === "other" ? t.topup.other : formatSom(value)}
            </button>
          ))}
        </div>
        {preset === "other" && (
          <>
            <input
              type="number"
              inputMode="numeric"
              className="field mt-3 max-w-xs"
              value={custom}
              min={TOPUP_LIMITS.min}
              max={TOPUP_LIMITS.max}
              onChange={(e) => setCustom(e.target.value)}
              aria-label={t.topup.other}
            />
            <p className={`mt-1 text-sm ${custom && !valid ? "text-accent" : "text-muted"}`}>
              {fill(t.topup.limits, { min: formatSom(TOPUP_LIMITS.min), max: formatSom(TOPUP_LIMITS.max) })}
            </p>
          </>
        )}
      </fieldset>

      {info.auto && (
        <div className="space-y-2 rounded-xl border border-brand bg-brand-soft p-4" data-testid="auto-pay">
          <p className="font-semibold">{t.topup.auto}</p>
          {!auto && (
            <>
              <p className="text-sm text-muted">{t.topup.autoHint}</p>
              <button type="button" onClick={() => void startAuto()} disabled={!valid || autoBusy} data-testid="auto-start" className="btn bg-brand text-on-brand hover:bg-brand-strong">
                {autoBusy && <Spinner />}
                {t.topup.autoStart}
              </button>
            </>
          )}
          {auto?.status === "PENDING" && auto.uniqueAmount !== null && (
            <div role="status" aria-live="polite">
              <p className="text-2xl font-bold tabular-nums" data-testid="auto-amount">
                {formatSom(auto.uniqueAmount)} {t.common.som}
              </p>
              {auto.uniqueAmount !== auto.amount && (
                <p className="text-sm font-medium text-accent" data-testid="auto-busy">
                  {fill(t.topup.autoBusy, { base: formatSom(auto.amount), amount: formatSom(auto.uniqueAmount), minutes: "20" })}
                </p>
              )}
              <p className="text-sm font-medium">{fill(t.topup.autoExact, { amount: formatSom(auto.uniqueAmount) })}</p>
              <p className="text-sm text-muted">
                {fill(t.topup.autoLeft, { time: left })} {t.topup.autoWaiting}
              </p>
              <p className="mt-2 text-xs text-muted">{t.topup.autoBackup}</p>
            </div>
          )}
          {auto?.status === "APPROVED" && <p className="font-semibold text-brand-strong" data-testid="auto-paid">{t.topup.autoPaid}</p>}
          {(auto?.status === "EXPIRED" || (auto?.status === "PENDING" && leftMs === 0 && auto.expiresAt)) && (
            <>
              <p className="text-sm font-medium text-accent">{t.topup.autoExpired}</p>
              <button type="button" onClick={() => setAuto(null)} className="btn border border-line bg-surface">
                {t.topup.autoStart}
              </button>
            </>
          )}
        </div>
      )}

      <div className="rounded-xl bg-surface-2 p-4">
        <p className="text-sm text-muted">{fill(t.topup.transfer, { amount: valid ? formatSom(auto?.status === "PENDING" && auto.uniqueAmount ? auto.uniqueAmount : amount) : "…" })}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="text-xl font-bold tabular-nums tracking-wide" data-testid="card-number">
            {info.cardNumber}
          </span>
          <button type="button" onClick={() => void copy()} className="btn border border-line bg-surface">
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? t.topup.copied : t.topup.copy}
          </button>
        </div>
        {info.cardHolder && <p className="mt-1 text-sm">{info.cardHolder}</p>}
        {info.demo && <p className="mt-2 text-sm font-medium text-accent">{t.topup.demo}</p>}
      </div>

      {config?.telegramBotUsername && (
        <div className={`space-y-2 rounded-xl border p-4 ${miniApp || inTelegram ? "border-brand bg-brand-soft" : "border-line"}`} data-testid="bot-receipt">
          {me.linked.telegram ? (
            <>
              <button
                type="button"
                onClick={() => void sendViaBot()}
                disabled={!valid || botBusy}
                data-testid="bot-send"
                className={`btn w-full sm:w-auto ${miniApp || inTelegram ? "bg-brand text-on-brand hover:bg-brand-strong" : "border border-line bg-surface"}`}
              >
                {botBusy ? <Spinner /> : <MessageCircle className="size-4" aria-hidden="true" />}
                {miniApp ? t.topup.chatSend : t.topup.botSend}
              </button>
              <p className="text-sm text-muted">{t.topup.botNote}</p>
              {bot && (
                <p role="status" className="text-sm font-medium text-brand-strong" data-testid="bot-status">
                  {
                    {
                      awaiting: t.topup.botWaiting,
                      reviewing: t.topup.botReviewing,
                      approved: t.topup.botApproved,
                      rejected: t.topup.botRejected,
                      expired: t.topup.botExpired,
                    }[bot.status]
                  }{" "}
                  {bot.status === "awaiting" && (
                    <a href={bot.url} target="_blank" rel="noreferrer" className="underline">
                      {t.topup.botOpen}
                    </a>
                  )}
                </p>
              )}
            </>
          ) : (
            <Link href="/profile" className="text-sm font-medium underline">
              {t.topup.botLink}
            </Link>
          )}
        </div>
      )}

      <div>
        <p className="mb-2 font-semibold">{t.topup.receipt}{(config?.telegramBotUsername && me.linked.telegram) ? <span className="ml-2 text-sm font-normal text-muted">({t.topup.orUpload})</span> : null}</p>
        {file ? (
          <div className="card flex items-center gap-3 p-3">
            <FileText className="size-5 shrink-0 text-brand" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words text-sm font-medium">{file.name}</span>
            <button type="button" onClick={() => setFile(null)} aria-label={t.wizard.remove} className="grid size-8 place-items-center rounded-lg hover:bg-surface-2">
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <Dropzone accept="image/*,application/pdf" paste camera busy={busy} hint={t.topup.receiptHint} onFiles={pick} />
        )}
      </div>

      <ErrorNote code={error} />
      {sent && (
        <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm font-medium text-brand-strong">
          {t.topup.sent}
        </p>
      )}
      <button type="submit" disabled={!valid || !file || busy} className="btn w-full bg-brand text-on-brand hover:bg-brand-strong sm:w-auto">
        {busy && <Spinner />}
        {t.topup.send}
      </button>
    </form>
  );
}
