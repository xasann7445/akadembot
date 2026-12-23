import Image from "next/image";
import Link from "next/link";
import { APP_URL, BOT_URL, BOT_USERNAME } from "@/lib/site/config";
import { FOOTER_LINKS, NAV } from "@/lib/site/nav";

export function BrandLogo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5" aria-label="AkademBot: bosh sahifa">
      <Image src="/logo.png" alt="" width={36} height={36} className="size-9 shrink-0 rounded-[10px]" />
      <span className="text-lg font-bold tracking-tight">
        Akadem<span className="text-brand">Bot</span>
      </span>
    </Link>
  );
}

/** Ikki asosiy tugma: Telegram bot va sayt (ilova). */
export function CtaButtons({ className = "", size = "lg" }: { className?: string; size?: "sm" | "lg" }) {
  const pad = size === "lg" ? "min-h-12 px-6 text-base" : "min-h-10 px-4 text-sm";
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <a
        href={BOT_URL}
        target="_blank"
        rel="noopener"
        className={`inline-flex items-center justify-center rounded-xl bg-brand font-semibold text-on-brand hover:bg-brand-strong ${pad}`}
      >
        Botda boshlash
        <span className="sr-only"> (@{BOT_USERNAME}, Telegram)</span>
      </a>
      <Link
        href={APP_URL}
        className={`inline-flex items-center justify-center rounded-xl border border-line bg-surface font-semibold hover:border-brand ${pad}`}
      >
        Saytga kirish
      </Link>
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 lg:px-8">
        <BrandLogo />
        <nav aria-label="Asosiy menyu" className="ml-4 hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden lg:block">
          <CtaButtons size="sm" />
        </div>
        {/* Mobil menyu: JS siz ishlaydi (<details>) */}
        <details className="group relative ml-auto lg:hidden">
          <summary className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-xl border border-line px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            Menyu
          </summary>
          <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl border border-line bg-surface p-3 shadow-lg">
            <nav aria-label="Mobil menyu" className="grid">
              {FOOTER_LINKS.map((item) => (
                <Link key={item.href} href={item.href} className="rounded-lg px-3 py-3 font-medium hover:bg-surface-2">
                  {item.label}
                </Link>
              ))}
            </nav>
            <CtaButtons size="sm" className="mt-3" />
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[1.2fr_1fr_1fr] lg:px-8">
        <div className="space-y-3">
          <BrandLogo />
          <p className="max-w-sm text-sm leading-relaxed text-muted">
            AkademBot oʻquvchi va talabalarga taqdimot, referat, mustaqil ish va insho qoralamasini sunʼiy intellekt yordamida tez tayyorlashda yordam beradi.
          </p>
        </div>
        <nav aria-label="Sayt boʻlimlari">
          <p className="mb-3 text-sm font-semibold">Boʻlimlar</p>
          <ul className="grid gap-2 text-sm text-muted">
            {FOOTER_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-text hover:underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-3">
          <p className="text-sm font-semibold">Boshlash</p>
          <CtaButtons size="sm" />
          <p className="text-sm text-muted">
            Telegram:{" "}
            <a href={BOT_URL} target="_blank" rel="noopener" className="font-medium text-brand hover:underline">
              @{BOT_USERNAME}
            </a>
          </p>
        </div>
      </div>
      <p className="border-t border-line px-4 py-4 text-center text-xs text-muted">© {new Date().getFullYear()} AkademBot. Barcha huquqlar himoyalangan.</p>
    </footer>
  );
}

export function Breadcrumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Joylashuv" className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, i) => (
          <li key={item.name} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">/</span>}
            {item.href ? (
              <Link href={item.href} className="hover:text-text hover:underline">
                {item.name}
              </Link>
            ) : (
              <span aria-current="page">{item.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
