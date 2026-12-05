"use client";

import { formatSom } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { PageTitle } from "@/components/ui";

export default function Page() {
  const { me } = useAuth();
  const { t } = usePreferences();
  const cards = [
    { label: t.balance.total, value: me.realBalance + me.bonusBalance },
    { label: t.balance.real, value: me.realBalance },
    { label: t.balance.bonus, value: me.bonusBalance },
  ];
  return (
    <>
      <PageTitle>{t.nav.balance}</PageTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="card p-5">
            <p className="text-sm text-muted">{card.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {formatSom(card.value)} <span className="text-base font-medium">{t.common.som}</span>
            </p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">{t.common.nextStage}</p>
    </>
  );
}
