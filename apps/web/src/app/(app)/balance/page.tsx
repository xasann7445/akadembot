"use client";

import { useCallback, useState, type FormEvent } from "react";
import { CreditCard, Smartphone } from "lucide-react";
import { formatSom, type LedgerDto, type Settings, type TopUpDto } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { CardTopUp } from "@/components/balance/card-topup";
import { usePreferences } from "@/components/preferences";
import { ErrorNote, PageTitle, SkeletonList, SoonBadge, Spinner } from "@/components/ui";
import { api, errorCode } from "@/lib/api";
import { fill } from "@/lib/i18n";
import { useLoad } from "@/lib/use-load";

const date = (iso: string, locale: string) => new Date(iso).toLocaleDateString(locale === "en" ? "en-GB" : "ru-RU");

function Promo({ onApplied }: { onApplied: () => void }) {
  const { t } = usePreferences();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api<{ kind: "AMOUNT" | "PERCENT"; value: number }>("/promo/redeem", { method: "POST", body: { code } });
      setMessage(
        result.kind === "AMOUNT" ? fill(t.topup.promoAmount, { value: formatSom(result.value) }) : fill(t.topup.promoPercent, { value: String(result.value) }),
      );
      setCode("");
      onApplied();
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="card space-y-3 p-5">
      <h2 className="font-semibold">{t.topup.promo}</h2>
      <div className="flex gap-2">
        <input className="field min-w-0 flex-1 uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.topup.promoPlaceholder} aria-label={t.topup.promo} maxLength={40} />
        <button type="submit" disabled={busy || code.trim().length < 2} className="btn border border-line">
          {busy && <Spinner />}
          {t.topup.apply}
        </button>
      </div>
      <ErrorNote code={error} />
      {message && (
        <p role="status" className="text-sm font-medium text-brand-strong">
          {message}
        </p>
      )}
    </form>
  );
}

function PriceList() {
  const { t } = usePreferences();
  const { data } = useLoad<Settings>("/pricing");
  if (!data) return <SkeletonList rows={1} />;
  const rows = [
    [t.services.presentation.name, fill(t.topup.pricePresentation, { base: formatSom(data["price.presentation.standard"]) })],
    [
      t.services.essay.name,
      fill(t.topup.priceEssay, {
        words: String(data["price.essay.baseWords"]),
        base: formatSom(data["price.essay.base"]),
        step: String(data["price.essay.stepWords"]),
        price: formatSom(data["price.essay.stepPrice"]),
      }),
    ],
    ...(["referat", "independent"] as const).map((id) => [
      t.services[id].name,
      fill(t.topup.priceReferat, {
        pages: String(data["price.referat.basePages"]),
        base: formatSom(data["price.referat.base"]),
        price: formatSom(data["price.referat.pagePrice"]),
      }),
    ]),
    [
      t.services.summary.name,
      fill(t.topup.priceSummary, {
        short: formatSom(data["price.summary.short"]),
        medium: formatSom(data["price.summary.medium"]),
        detailed: formatSom(data["price.summary.detailed"]),
      }),
    ],
  ];
  return (
    <section className="card p-5">
      <h2 className="mb-3 font-semibold">{t.topup.prices}</h2>
      <dl className="divide-y divide-line">
        {rows.map(([name, price]) => (
          <div key={name} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
            <dt className="font-medium">{name}</dt>
            <dd className="text-muted">{price}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function BalancePage() {
  const { me, refresh } = useAuth();
  const { t, locale } = usePreferences();
  const requests = useLoad<TopUpDto[]>("/topups");
  const ledger = useLoad<LedgerDto[]>("/ledger");
  const reloadRequests = requests.reload;
  const reloadLedger = ledger.reload;
  const changed = useCallback(() => {
    void refresh();
    void reloadRequests();
    void reloadLedger();
  }, [refresh, reloadRequests, reloadLedger]);

  const cards = [
    { label: t.balance.total, value: me.realBalance + me.bonusBalance, id: "total" },
    { label: t.balance.real, value: me.realBalance, id: "real" },
    { label: t.balance.bonus, value: me.bonusBalance, id: "bonus" },
  ];
  const methods = [
    { name: t.topup.card, icon: CreditCard, soon: false },
    { name: "Click", icon: Smartphone, soon: true },
    { name: "Payme", icon: Smartphone, soon: true },
    { name: "Uzum", icon: Smartphone, soon: true },
  ];

  return (
    <div className="space-y-6">
      <PageTitle>{t.nav.balance}</PageTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.id} className="card p-5">
            <p className="text-sm text-muted">{card.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums" data-testid={`balance-${card.id}`}>
              {formatSom(card.value)} <span className="text-base font-medium">{t.common.som}</span>
            </p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-bold">{t.topup.title}</h2>
        <ul className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {methods.map(({ name, icon: Icon, soon }) => (
            <li key={name} aria-disabled={soon} className={`rounded-2xl border p-4 ${soon ? "border-line opacity-60" : "border-brand bg-brand-soft"}`}>
              <Icon className="mb-2 size-5 text-brand" aria-hidden="true" />
              <span className="block font-semibold">{name}</span>
              {soon ? <SoonBadge /> : <span className="text-xs text-muted">{t.topup.cardHint}</span>}
            </li>
          ))}
        </ul>
        <CardTopUp onSent={changed} />
      </section>

      {requests.data && requests.data.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">{t.topup.requests}</h2>
          <ul className="divide-y divide-line">
            {requests.data.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span>
                  <span className="font-semibold tabular-nums">
                    {formatSom(r.amount)} {t.common.som}
                  </span>
                  <span className="ml-2 text-muted">{date(r.createdAt, locale)}</span>
                  {r.status === "REJECTED" && r.note && <span className="block text-accent">{r.note}</span>}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    r.status === "APPROVED" ? "bg-brand-soft text-brand-strong" : r.status === "REJECTED" ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted"
                  }`}
                >
                  {t.topup.statuses[r.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Promo onApplied={changed} />
        <PriceList />
      </div>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t.topup.history}</h2>
        {!ledger.data && <SkeletonList rows={2} />}
        {ledger.data?.length === 0 && <p className="text-sm text-muted">{t.topup.historyEmpty}</p>}
        <ul className="divide-y divide-line">
          {ledger.data?.map((entry) => (
            <li key={entry.id} className="flex justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block font-medium">{t.topup.types[entry.type]}</span>
                <span className="block truncate text-muted">
                  {date(entry.createdAt, locale)}
                  {entry.title && ` · ${entry.title}`}
                </span>
              </span>
              <span className={`shrink-0 font-semibold tabular-nums ${entry.amount > 0 ? "text-brand" : ""}`}>
                {entry.amount > 0 ? "+" : "−"}
                {formatSom(Math.abs(entry.amount))}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
