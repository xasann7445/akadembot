import type { Metadata } from "next";
import Link from "next/link";
import { CtaButtons } from "@/components/site/chrome";
import { HeroArt } from "@/components/site/hero-art";
import { CtaBlock, Inline, RelatedLinks, SectionView } from "@/components/site/prose";
import { SiteShell } from "@/components/site/shell";
import { RootHome } from "@/components/root-home";
import { HOME } from "@/lib/site/content/home";
import { pageMetadata } from "@/lib/site/seo";
import { softwareLd } from "@/lib/site/schema";

export const metadata: Metadata = pageMetadata({ title: HOME.metaTitle, description: HOME.metaDescription, path: "/" });

const SERVICES = [
  { href: "/taqdimot-tayyorlash", title: "Taqdimot", text: "8–30 slayd, tayyor shablonlar, PowerPoint formatida." },
  { href: "/referat-yozish", title: "Referat", text: "Titul varagʻi, reja, boʻlimlar va xulosa bilan, 5–40 bet." },
  { href: "/mustaqil-ish", title: "Mustaqil ish", text: "Fan va mavzu boʻyicha tuzilmali yozma ish." },
  { href: "/shablonlar", title: "Shablonlar", text: "Biznes, taʼlim, ilm-fan va ijodiy dizaynlar." },
];

/**
 * "/" — mehmon va qidiruv boti uchun ochiq landing (server HTML).
 * Telegram Mini App ichida bu oʻrniga ilovaning bosh sahifasi chiqadi (RootHome).
 */
export default function Page() {
  return <RootHome landing={<Landing />} />;
}

function Landing() {
  return (
    <SiteShell extraLd={[softwareLd()]}>
      <article className="space-y-10 pb-6">
        <header className="grid items-center gap-8 py-4 lg:grid-cols-[1.15fr_1fr] lg:py-10">
          <div className="space-y-5">
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{HOME.h1}</h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted">
              <Inline text={HOME.lead} />
            </p>
            <CtaButtons />
            <p className="text-sm text-muted">Birinchi ish bepul boʻlishi mumkin · Telegram va sayt · oʻzbek, rus va ingliz tillari</p>
          </div>
          <div className="flex justify-center lg:justify-end">
            <HeroArt />
          </div>
        </header>

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Xizmatlar">
          {SERVICES.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="block h-full rounded-2xl border border-line bg-surface p-5 hover:border-brand">
                <h2 className="text-lg font-bold">{s.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">{s.text}</p>
              </Link>
            </li>
          ))}
        </ul>

        <div className="mx-auto max-w-3xl space-y-8">
          {HOME.sections.map((s) => (
            <SectionView key={s.h2} section={s} />
          ))}
          <CtaBlock title={HOME.ctaTitle} text={HOME.ctaText} />
          <RelatedLinks paths={HOME.related} />
        </div>
      </article>
    </SiteShell>
  );
}
