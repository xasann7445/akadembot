"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";
import {
  calcPrice,
  defaultAnswers,
  describeAnswer,
  findWizard,
  formatSom,
  isEmpty,
  SERVICE_IDS,
  visibleSteps,
  type AnswerValue,
  type ChatState,
  type FileRef,
  type Settings,
  type WizardStep,
} from "@akadembot/shared";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../auth";
import { usePreferences } from "../preferences";
import { Choices, Languages, Templates } from "../wizard/choice-steps";
import { FileStep } from "../wizard/file-step";

export const CHAT_SERVICES = SERVICE_IDS.filter((id) => ["presentation", "essay", "referat", "independent"].includes(id));

/** Joriy savolga javob berish tugmalari. Matnli savollarga pastdagi maydondan javob beriladi. */
export function StepControls({ state, step, busy, onAnswer }: { state: ChatState; step: WizardStep; busy: boolean; onAnswer: (value: AnswerValue | null) => void }) {
  const { t, locale } = usePreferences();
  const fallback = defaultAnswers(findWizard(state.service!)!)[step.id];
  const [value, setValue] = useState<AnswerValue | undefined>(step.type === "languages" ? undefined : (state.answers[step.id] ?? fallback));
  const skippable = step.optional || (fallback !== undefined && step.type !== "slider");

  const submitButton = (
    <button type="button" disabled={busy || isEmpty(value)} onClick={() => onAnswer(value!)} className="btn bg-brand text-on-brand">
      {t.assistant.next}
    </button>
  );

  let control = null;
  let needsSubmit = false;
  switch (step.type) {
    case "choice":
      control = <Choices step={step} value={undefined} onChange={(v) => !busy && onAnswer(v)} />;
      break;
    case "languages":
      control = <Languages value="" onChange={(v) => !busy && onAnswer(v)} />;
      break;
    case "templates":
      needsSubmit = true;
      control = <Templates step={step} value={String(value ?? "")} onChange={setValue} />;
      break;
    case "slider": {
      needsSubmit = true;
      const current = typeof value === "number" ? value : step.min!;
      control = (
        <div>
          <p className="mb-2 text-center text-3xl font-bold tabular-nums">
            {current} <span className="text-base font-medium text-muted">{step.unit?.[locale]}</span>
          </p>
          <input type="range" className="w-full accent-(--brand)" aria-label={step.title[locale]} min={step.min} max={step.max} step={step.step} value={current} onChange={(e) => setValue(Number(e.target.value))} />
        </div>
      );
      break;
    }
    case "file":
      needsSubmit = true;
      control = <FileStep step={step} value={(value as FileRef[]) ?? []} onChange={setValue} />;
      break;
  }

  return (
    <div className="space-y-3" data-step={step.id}>
      {control}
      <div className="flex flex-wrap gap-2">
        {needsSubmit && submitButton}
        {skippable && (
          <button type="button" disabled={busy} onClick={() => onAnswer(null)} className="btn border border-line">
            {step.optional ? t.wizard.skip : `${t.assistant.default}: ${describeAnswer(step, fallback, locale)}`}
          </button>
        )}
      </div>
    </div>
  );
}

export function Confirm({ state, busy, onConfirm, onEdit, onCancel }: { state: ChatState; busy: boolean; onConfirm: (price: number) => void; onEdit: (stepId: string) => void; onCancel: () => void }) {
  const { me } = useAuth();
  const { t, locale } = usePreferences();
  const { data: settings } = useLoad<Settings>("/pricing");
  const free = me.freeJobAvailable;
  const price = settings ? (free ? 0 : calcPrice(state.service!, state.answers, settings)) : null;
  const balance = me.realBalance + me.bonusBalance;
  const steps = visibleSteps(findWizard(state.service!)!, state.answers).filter((s) => s.type !== "summary" && s.id !== "refine");

  return (
    <div className="card space-y-3 p-4" data-testid="chat-confirm">
      <dl className="divide-y divide-line text-sm">
        {steps.map((step) => (
          <div key={step.id} className="flex items-start gap-3 py-1.5">
            <dt className="w-28 shrink-0 text-muted sm:w-40">{step.label[locale]}</dt>
            <dd className="min-w-0 flex-1 whitespace-pre-line break-words font-medium">{describeAnswer(step, state.answers[step.id], locale)}</dd>
            <button type="button" disabled={busy} onClick={() => onEdit(step.id)} aria-label={`${t.wizard.edit}: ${step.label[locale]}`} className="grid size-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2">
              <Pencil className="size-3.5" />
            </button>
          </div>
        ))}
      </dl>
      {price !== null && (
        <p className="flex items-baseline justify-between rounded-xl bg-surface-2 p-3">
          <span className="text-muted">{t.wizard.price}</span>
          <span className="text-xl font-bold tabular-nums" data-testid="price">
            {free ? t.wizard.free : `${formatSom(price)} ${t.common.som}`}
          </span>
        </p>
      )}
      {price !== null && price > balance && (
        <p className="text-sm font-medium text-accent">
          {t.wizard.notEnough}{" "}
          <Link href="/balance" className="underline">
            {t.wizard.topUp}
          </Link>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || price === null || price > balance} onClick={() => onConfirm(price!)} className="btn bg-brand text-on-brand">
          {t.assistant.confirm}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="btn border border-line">
          {t.assistant.cancel}
        </button>
      </div>
    </div>
  );
}
