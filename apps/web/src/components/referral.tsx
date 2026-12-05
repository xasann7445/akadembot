"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { formatSom, type ReferralDto } from "@akadembot/shared";
import { fill } from "@/lib/i18n";
import { useLoad } from "@/lib/use-load";
import { usePreferences } from "./preferences";
import { SkeletonList } from "./ui";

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
        <input readOnly className="field min-w-0 flex-1 text-sm" value={url} aria-label={label} onFocus={(e) => e.target.select()} />
        <button type="button" onClick={() => void copy()} className="btn border border-line">
          {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied ? t.social.copied : t.social.copy}
        </button>
        <button type="button" onClick={share} className="btn border border-line">
          <Share2 className="size-4" aria-hidden="true" />
          {t.social.share}
        </button>
      </div>
    </div>
  );
}

export function Referral() {
  const { t } = usePreferences();
  const { data } = useLoad<ReferralDto>("/referral");
  if (!data) return <SkeletonList rows={1} />;
  return (
    <section className="card space-y-4 p-5" id="referral">
      <div>
        <h2 className="font-semibold">{t.social.invite}</h2>
        <p className="mt-1 text-sm text-muted">
          {fill(t.social.inviteText, { bonus: formatSom(data.inviterBonus), months: String(data.months), percent: String(data.percent) })}
        </p>
      </div>
      <LinkRow label={t.social.siteLink} url={data.siteLink} />
      {data.botLink && <LinkRow label={t.social.botLink} url={data.botLink} />}
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-sm text-muted">{t.social.invited}</dt>
          <dd className="text-2xl font-bold tabular-nums" data-testid="invited">
            {data.invited}
          </dd>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-sm text-muted">{t.social.earned}</dt>
          <dd className="text-2xl font-bold tabular-nums">
            {formatSom(data.earned)} <span className="text-sm font-medium">{t.common.som}</span>
          </dd>
        </div>
      </dl>
    </section>
  );
}
