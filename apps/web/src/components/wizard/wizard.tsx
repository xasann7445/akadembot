"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import {
  calcPrice,
  formatSom,
  defaultAnswers,
  isEmpty,
  profileAnswers,
  validateStep,
  visibleSteps,
  type Answers,
  type AnswerValue,
  type DraftDto,
  type FileRef,
  type JobDto,
  type Settings,
  type StepError,
  type WizardConfig,
  type WizardStep,
} from "@akadembot/shared";
import { api, errorCode, requestKey } from "@/lib/api";
import { fill } from "@/lib/i18n";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../auth";
import { Modal } from "../modal";
import { usePreferences } from "../preferences";
import { ErrorNote, LoadError, SkeletonList, Spinner } from "../ui";
import { Choices, Languages, Templates } from "./choice-steps";
import { FileStep } from "./file-step";
import { Summary } from "./summary";

function Field({ step, value, onChange, onEnter, prices }: { step: WizardStep; value: AnswerValue | undefined; onChange: (v: AnswerValue) => void; onEnter: () => void; prices: Settings | null }) {
  const { locale } = usePreferences();
  const common = { "aria-label": step.title[locale], placeholder: step.placeholder?.[locale] };
  switch (step.type) {
    case "choice":
    case "multi-choice":
      return <Choices step={step} value={value as string | string[] | undefined} onChange={onChange} prices={prices} />;
    case "text":
      return (
        <input
          {...common}
          autoFocus
          className="field text-lg"
          maxLength={step.maxLength ?? 200}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onEnter()}
        />
      );
    case "textarea":
      return (
        <textarea
          {...common}
          autoFocus
          rows={6}
          className="field resize-y"
          maxLength={step.maxLength ?? 3000}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "slider": {
      const current = typeof value === "number" ? value : (step.min ?? 0);
      return (
        <div>
          <p className="mb-3 text-center text-4xl font-bold tabular-nums">
            {current} <span className="text-lg font-medium text-muted">{step.unit?.[locale]}</span>
          </p>
          <input
            type="range"
            aria-label={step.title[locale]}
            min={step.min}
            max={step.max}
            step={step.step}
            value={current}
            onChange={(e) => onChange(Number(e.target.value))}
            className="h-8 w-full accent-[var(--brand)]"
          />
          <p className="flex justify-between text-xs text-muted">
            <span>{step.min}</span>
            <span>{step.max}</span>
          </p>
        </div>
      );
    }
    case "languages":
      return <Languages value={value as string} onChange={onChange} />;
    case "templates":
      return <Templates step={step} value={value as string} onChange={onChange} />;
    case "file":
      return <FileStep step={step} value={(value as FileRef[]) ?? []} onChange={onChange} />;
    default:
      return null;
  }
}

export function Wizard({ config }: { config: WizardConfig }) {
  const router = useRouter();
  const { me, refresh } = useAuth();
  const { t, locale } = usePreferences();
  const { service } = config;
  const pricing = useLoad<Settings>("/pricing");
  // Taqdimot: admin hali shablon qoʻshmagan boʻlsa buyurtma berib boʻlmaydi (oldindan aytiladi).
  const templates = useLoad<{ available: boolean }>(service === "presentation" ? "/templates/available" : null);
  const noTemplates = templates.data?.available === false;

  const initialAnswers = useCallback((): Answers => ({ ...defaultAnswers(config), ...profileAnswers(config, me.name) }), [config, me.name]);
  const [state, setState] = useState<{ answers: Answers; index: number }>(() => ({ answers: initialAnswers(), index: 0 }));
  const [phase, setPhase] = useState<"loading" | "failed" | "resume" | "ready">("loading");
  const [draft, setDraft] = useState<DraftDto | null>(null);
  const [stepError, setStepError] = useState<StepError | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"suggest" | "create" | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const dirty = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const suggestedFor = useRef<string | null>(null);
  const key = useRef<string>(requestKey());

  const { answers, index } = state;
  const steps = visibleSteps(config, answers);
  const position = Math.min(index, steps.length - 1);
  const step = steps[position]!;
  const price = pricing.data ? calcPrice(service, answers, pricing.data) : null;
  const spendable = me.realBalance + me.bonusBalance;

  const loadDraft = useCallback(async () => {
    setPhase("loading");
    try {
      const { draft } = await api<{ draft: DraftDto | null }>(`/drafts/${service}`);
      if (!draft) return setPhase("ready");
      setDraft(draft);
      if (new URLSearchParams(window.location.search).has("resume")) {
        setState({ answers: { ...initialAnswers(), ...draft.data }, index: draft.step });
        setPhase("ready");
      } else setPhase("resume");
    } catch {
      setPhase("failed");
    }
  }, [initialAnswers, service]);

  useEffect(() => {
    void loadDraft();
  }, [loadDraft]);

  // Har bir oʻzgarish qoralamaga yoziladi (yozish tugaguncha biroz kutib).
  useEffect(() => {
    if (!dirty.current || phase !== "ready") return;
    saveTimer.current = setTimeout(() => {
      api(`/drafts/${service}`, { method: "PUT", body: { step: index, data: answers } }).catch(() => {});
    }, 500);
    return () => clearTimeout(saveTimer.current);
  }, [answers, index, phase, service]);

  const change = (update: (answers: Answers) => Answers) => {
    dirty.current = true;
    key.current = requestKey();
    setStepError(null);
    setError(null);
    setState((s) => ({ ...s, answers: update(s.answers) }));
  };

  const go = (to: number) => {
    dirty.current = true;
    setStepError(null);
    setError(null);
    setState((s) => ({ ...s, index: Math.max(0, to) }));
    window.scrollTo({ top: 0 });
  };

  /** Mavzu boʻyicha taklif; boʻlmasa yoki bir xil chiqsa shunchaki davom etamiz. */
  const askSuggestion = async (topic: string): Promise<boolean> => {
    if (suggestedFor.current === topic) return false;
    suggestedFor.current = topic;
    setBusy("suggest");
    try {
      const result = await api<{ suggestion: string | null }>("/ai/suggest-topic", {
        method: "POST",
        body: { service, topic, language: answers.language, subject: answers.subject || undefined },
      });
      if (!result.suggestion || result.suggestion.trim() === topic) return false;
      setSuggestion(result.suggestion);
      return true;
    } catch {
      return false;
    } finally {
      setBusy(null);
    }
  };

  const next = async () => {
    if (busy) return;
    const problem = validateStep(step, answers[step.id]);
    if (problem) return setStepError(problem);
    const field = step.refines && answers[step.id] === "yes" ? step.refines : step.suggest ? step.id : null;
    const topic = field ? answers[field] : null;
    if (typeof topic === "string" && (await askSuggestion(topic.trim()))) return;
    go(position + 1);
  };

  const closeSuggestion = (accept: boolean) => {
    const field = step.refines ?? step.id;
    if (accept && suggestion) {
      suggestedFor.current = suggestion;
      change((a) => ({ ...a, [field]: suggestion }));
    }
    setSuggestion(null);
    go(position + 1);
  };

  const skip = () => {
    change((a) => {
      const copy = { ...a };
      // Boʻsh satr: qoralamadan tiklanganda profil ismi qayta qoʻyilmaydi.
      if (step.fromProfile) copy[step.id] = "";
      else delete copy[step.id];
      return copy;
    });
    go(position + 1);
  };

  const create = async () => {
    const invalid = steps.findIndex((s) => validateStep(s, answers[s.id]));
    if (invalid >= 0) {
      go(invalid);
      return setStepError(validateStep(steps[invalid]!, answers[steps[invalid]!.id]));
    }
    clearTimeout(saveTimer.current);
    dirty.current = false;
    setBusy("create");
    setError(null);
    try {
      const job = await api<JobDto>("/jobs", {
        method: "POST",
        body: { service, answers, requestKey: key.current, expectedPrice: price },
      });
      await refresh();
      router.push(`/tasks/${job.id}`);
    } catch (e) {
      const code = errorCode(e);
      if (code === "price_changed") await pricing.reload();
      setError(code);
      setBusy(null);
    }
  };

  const restart = () => {
    api(`/drafts/${service}`, { method: "DELETE" }).catch(() => {});
    setPhase("ready");
  };

  const resume = () => {
    setState({ answers: { ...initialAnswers(), ...draft!.data }, index: draft!.step });
    setPhase("ready");
  };

  if (phase === "failed") return <LoadError onRetry={loadDraft} />;
  if (phase === "loading") return <SkeletonList rows={3} className="h-24" />;

  const isSummary = step.type === "summary";
  const empty = isEmpty(answers[step.id]);
  const skippable = Boolean(step.optional) && empty;
  const progress = fill(t.wizard.stepOf, { n: String(position + 1), total: String(steps.length) });

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-bold tracking-tight">{t.services[service].name}</h1>
      <div className="mt-3 flex items-center gap-3">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={position + 1}
          aria-label={progress}
        >
          <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${((position + 1) / steps.length) * 100}%` }} />
        </div>
        <span className="text-sm tabular-nums text-muted">
          {position + 1}/{steps.length}
        </span>
      </div>

      {noTemplates && (
        <p role="status" className="mt-4 rounded-xl border border-line bg-surface-2 p-3 text-sm" data-testid="no-templates-banner">
          {t.wizard.noTemplates}
        </p>
      )}

      <section key={step.id} data-step={step.id} className="card animate-fade-up mt-4 p-4 sm:p-6">
        <h2 className="text-lg font-bold">
          {step.title[locale]}
          {step.optional && <span className="ml-2 text-sm font-normal text-muted">({t.wizard.optional})</span>}
        </h2>
        {step.hint && <p className="mt-1 text-sm text-muted">{step.hint[locale]}</p>}
        <div className="mt-4">
          {isSummary ? (
            pricing.failed ? (
              <LoadError onRetry={pricing.reload} />
            ) : (
              <Summary config={config} answers={answers} price={price} onEdit={go} />
            )
          ) : (
            <Field step={step} value={answers[step.id]} onChange={(value) => change((a) => ({ ...a, [step.id]: value }))} onEnter={() => void next()} prices={pricing.data ?? null} />
          )}
        </div>
        {step.type === "slider" && price !== null && (service === "essay" || service === "referat" || service === "independent") && (
          <p className="mt-3 text-center text-sm text-muted" aria-live="polite">
            {t.wizard.price}: <strong className="text-text" data-testid="live-price">{formatSom(price)} {t.common.som}</strong>
          </p>
        )}
        {stepError && (
          <p role="alert" className="mt-3 text-sm font-medium text-accent">
            {t.wizard.errors[stepError]}
          </p>
        )}
        {error && (
          <div className="mt-3">
            <ErrorNote code={error}>
              {error === "active_job_exists" && (
                <Link href="/tasks" className="font-semibold underline">
                  {t.wizard.toTasks}
                </Link>
              )}
            </ErrorNote>
          </div>
        )}
        {busy === "suggest" && (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Sparkles className="size-4 animate-pulse text-brand" aria-hidden="true" />
            {t.wizard.thinking}
          </p>
        )}
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {position > 0 && (
          <button type="button" onClick={() => go(position - 1)} disabled={busy !== null} className="btn border border-line">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t.wizard.back}
          </button>
        )}
        <span className="flex-1" />
        {skippable && (
          <button type="button" onClick={skip} className="btn border border-line text-muted">
            {t.wizard.skip}
          </button>
        )}
        {isSummary ? (
          <button
            type="button"
            onClick={() => void create()}
            disabled={busy !== null || price === null || price > spendable || noTemplates}
            className="btn bg-brand text-on-brand hover:bg-brand-strong"
          >
            {busy === "create" && <Spinner />}
            {busy === "create" ? t.wizard.creating : t.wizard.create}
          </button>
        ) : (
          !skippable && (
            <button type="button" onClick={() => void next()} disabled={busy !== null} className="btn bg-brand text-on-brand hover:bg-brand-strong">
              {busy === "suggest" && <Spinner />}
              {t.wizard.next}
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      <Modal open={phase === "resume"} title={t.wizard.resumeTitle}>
        <p className="text-muted">{t.wizard.resumeText}</p>
        {draft?.data.topic ? <p className="mt-2 break-words font-semibold">{String(draft.data.topic)}</p> : null}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={restart} className="btn border border-line">
            {t.wizard.restart}
          </button>
          <button type="button" onClick={resume} className="btn bg-brand text-on-brand">
            {t.wizard.resume}
          </button>
        </div>
      </Modal>

      <Modal open={suggestion !== null} title={t.wizard.suggestTitle} onClose={() => closeSuggestion(false)}>
        <p className="break-words rounded-xl bg-brand-soft p-4 font-semibold">{suggestion}</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => closeSuggestion(false)} className="btn border border-line">
            {t.wizard.suggestKeep}
          </button>
          <button type="button" onClick={() => closeSuggestion(true)} className="btn bg-brand text-on-brand">
            {t.wizard.suggestAccept}
          </button>
        </div>
      </Modal>
    </div>
  );
}
