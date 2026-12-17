"use client";

import Link from "next/link";
import { Pencil, Wallet } from "lucide-react";
import { describeAnswer, formatSom, visibleSteps, type Answers, type TemplateDto, type WizardConfig } from "@akadembot/shared";
import { fill } from "@/lib/i18n";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../auth";
import { usePreferences } from "../preferences";
import { Skeleton } from "../ui";

export function Summary({
  config,
  answers,
  price,
  onEdit,
}: {
  config: WizardConfig;
  answers: Answers;
  price: number | null;
  onEdit: (index: number) => void;
}) {
  const { me } = useAuth();
  const { t, locale } = usePreferences();
  const balance = me.realBalance + me.bonusBalance;
  // Taqdimot shablonlari bazada: xulosada slug emas, nomi koʻrsatiladi.
  const templates = useLoad<{ items: TemplateDto[] }>(config.service === "presentation" ? "/templates" : null);
  const templateNames = Object.fromEntries((templates.data?.items ?? []).map((x) => [x.id, x.name[locale]]));
  const som = (n: number) => `${formatSom(n)} ${t.common.som}`;

  return (
    <div className="space-y-4">
      <dl className="divide-y divide-line rounded-xl border border-line">
        {visibleSteps(config, answers).map((step, index) =>
          step.type === "summary" ? null : (
            <div key={step.id} className="flex items-start gap-3 px-4 py-2.5">
              <dt className="w-28 shrink-0 text-base text-muted sm:w-44">{step.label[locale]}</dt>
              <dd className="min-w-0 flex-1 whitespace-pre-line break-words text-base font-medium">
                {describeAnswer(step, answers[step.id], locale, templateNames)}
              </dd>
              <button type="button" onClick={() => onEdit(index)} aria-label={`${t.wizard.edit}: ${step.label[locale]}`} className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text">
                <Pencil className="size-3.5" />
              </button>
            </div>
          ),
        )}
      </dl>

      {price === null ? (
        <Skeleton />
      ) : (
        <div className="rounded-xl bg-surface-2 p-4">
          <p className="flex items-baseline justify-between">
            <span className="text-muted">{t.wizard.price}</span>
            <span className="text-2xl font-bold tabular-nums" data-testid="price">
              {me.freeJobAvailable ? t.wizard.free : som(price)}
            </span>
          </p>
          {(me.freeJobAvailable || price <= balance) && (
            <p className="mt-2 text-base font-medium" data-testid="cost-note">
              {me.freeJobAvailable ? t.ux.freeNote : fill(t.ux.chargeNote, { price: som(price) })}
            </p>
          )}
          <p className="mt-2 flex justify-between text-sm">
            <span className="text-muted">{t.wizard.balance}</span>
            <span className="tabular-nums">{som(balance)}</span>
          </p>
          {me.freeJobAvailable ? null : price <= balance ? (
            <p className="flex justify-between text-sm">
              <span className="text-muted">{t.wizard.after}</span>
              <span className="tabular-nums">{som(balance - price)}</span>
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-accent">{t.wizard.notEnough}</p>
              <Link href="/balance" className="btn bg-brand text-on-brand">
                <Wallet className="size-4" aria-hidden="true" />
                {t.wizard.topUp}
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
