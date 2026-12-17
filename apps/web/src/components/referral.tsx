"use client";

import { useState } from "react";
import { Check, Copy, Gift, Share2, Users, Wallet } from "lucide-react";
import { formatSom, type ReferralDto } from "@akadembot/shared";
import { fill } from "@/lib/i18n";
import { useLoad } from "@/lib/use-load";
import { usePreferences } from "./preferences";
import { Avatar } from "./shell/avatar";
import { EmptyState, LoadError, SkeletonList } from "./ui";

function LinkRow({ label, url }: { label: string; url: string }) {
  const { t } = usePreferences();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const share = () => {
    // Tizim ulashish oynasi boʻlmasa Telegram orqali.
    if (navigator.share) void navigator.share({ url, text: t.social.shareText }).catch(() => {});
    else window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(t.social.shareText)}`, "_blank", "noopener");
  };

  return (
    <div>
      <p className="mb-1 text-sm text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        <input readOnly className="field w-full min-w-0 text-sm sm:w-auto sm:flex-1" value={url} aria-label={label} onFocus={(e) => e.target.select()} />
        <button type="button" onClick={() => void copy()} className="btn flex-1 border border-line bg-surface sm:flex-none">
          {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied ? t.social.copied : t.social.copy}
        </button>
        <button type="button" onClick={share} className="btn flex-1 border border-line bg-surface sm:flex-none">
          <Share2 className="size-4" aria-hidden="true" />
          {t.social.share}
        </button>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, children, testId }: { icon: typeof Users; label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="card p-4">
      <span className="mb-2 grid size-9 place-items-center rounded-xl bg-brand-soft text-brand">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 text-2xl font-bold tabular-nums" data-testid={testId}>
        {children}
      </dd>
    </div>
  );
}

/** Referal sahifasi: havola kartasi, statistika va taklif qilinganlar roʻyxati. */
export function Referral() {
  const { t, locale } = usePreferences();
  const { data, failed, reload } = useLoad<ReferralDto>("/referral");
  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={3} />;
  const som = (n: number) => `${formatSom(n)} ${t.common.som}`;
  return (
    <div className="space-y-4" id="referral">
      <section className="card space-y-4 border-brand/30 bg-brand-soft p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-on-brand">
            <Gift className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-bold">{t.social.refTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.social.refHow}</p>
            <p className="mt-1 text-sm text-muted">
              {fill(t.social.inviteText, { bonus: formatSom(data.inviterBonus), months: String(data.months), percent: String(data.percent) })}
            </p>
          </div>
        </div>
        <LinkRow label={t.social.siteLink} url={data.siteLink} />
        {data.botLink && <LinkRow label={t.social.botLink} url={data.botLink} />}
      </section>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat icon={Users} label={t.social.invited} testId="invited">
          {data.invited}
        </Stat>
        <Stat icon={Gift} label={t.social.refRewarded} testId="rewarded">
          {data.rewarded}
        </Stat>
        <Stat icon={Wallet} label={t.social.refTotal} testId="earned">
          {som(data.earned)}
        </Stat>
      </dl>

      <section>
        <h2 className="mb-2 font-semibold">{t.social.refFriends}</h2>
        {data.friends.length === 0 ? (
          <EmptyState icon={Users} text={t.social.refEmpty} />
        ) : (
          <ul className="card divide-y divide-line">
            {data.friends.map((f, i) => (
              <li key={i} className="flex items-center gap-3 p-3">
                <Avatar name={f.name} url={f.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{f.name}</p>
                  <p className="text-xs text-muted">{new Date(f.joinedAt).toLocaleDateString(locale === "en" ? "en-GB" : "ru-RU")}</p>
                </div>
                {f.earned > 0 ? (
                  <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-sm font-semibold text-brand-strong">+{som(f.earned)}</span>
                ) : (
                  <span className="shrink-0 text-sm text-muted">{t.social.refPending}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
