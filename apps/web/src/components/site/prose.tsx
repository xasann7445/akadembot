import Link from "next/link";
import { Fragment } from "react";
import { Breadcrumbs, CtaButtons } from "@/components/site/chrome";
import { PAGE_NAMES } from "@/lib/site/nav";
import type { PageContent, Section } from "@/lib/site/content/types";

const LINK = /\[([^\]]+)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)/g;

/** Abzats ichidagi [matn](/yoʻl) havolalarini <a> ga aylantiradi. */
export function Inline({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const [, label, href] = m;
    out.push(
      href!.startsWith("/") ? (
        <Link key={at} href={href!} className="font-medium text-brand underline-offset-2 hover:underline">
          {label}
        </Link>
      ) : (
        <a key={at} href={href} target="_blank" rel="noopener" className="font-medium text-brand underline-offset-2 hover:underline">
          {label}
        </a>
      ),
    );
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return (
    <>
      {out.map((node, i) => (
        <Fragment key={i}>{node}</Fragment>
      ))}
    </>
  );
}

export function Paras({ items }: { items?: string[] }) {
  return (
    <>
      {items?.map((p) => (
        <p key={p} className="leading-relaxed">
          <Inline text={p} />
        </p>
      ))}
    </>
  );
}

export function SectionView({ section }: { section: Section }) {
  const List = section.ordered ? "ol" : "ul";
  return (
    <section className="space-y-4">
      <h2 className="pt-4 text-2xl font-bold tracking-tight">{section.h2}</h2>
      <Paras items={section.paras} />
      {section.list && (
        <List className={`space-y-2 pl-6 leading-relaxed ${section.ordered ? "list-decimal" : "list-disc"} marker:text-brand`}>
          {section.list.map((item) => (
            <li key={item}>
              <Inline text={item} />
            </li>
          ))}
        </List>
      )}
      <Paras items={section.after} />
      {section.subs?.map((sub) => (
        <div key={sub.h3} className="space-y-2">
          <h3 className="pt-2 text-lg font-semibold">{sub.h3}</h3>
          <Paras items={sub.paras} />
        </div>
      ))}
    </section>
  );
}

export function RelatedLinks({ paths, title = "Foydali sahifalar" }: { paths: string[]; title?: string }) {
  return (
    <aside aria-label={title} className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {paths.map((p) => (
          <li key={p}>
            <Link href={p} className="font-medium text-brand hover:underline">
              {PAGE_NAMES[p] ?? p}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function CtaBlock({ title, text }: { title: string; text: string }) {
  return (
    <section className="rounded-3xl bg-brand-soft p-6 sm:p-8">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <p className="mt-2 max-w-2xl leading-relaxed text-muted">{text}</p>
      <CtaButtons className="mt-5" />
    </section>
  );
}

/** Oddiy matnli sahifa: H1, kirish, boʻlimlar, ichki havolalar, chaqiriq. */
export function ContentPage({ page, children }: { page: PageContent; children?: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl space-y-8 pb-6">
      <Breadcrumbs items={[{ name: "Bosh sahifa", href: "/" }, { name: PAGE_NAMES[page.path] ?? page.h1 }]} />
      <header className="space-y-4">
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{page.h1}</h1>
        <p className="text-lg leading-relaxed text-muted">
          <Inline text={page.lead} />
        </p>
        <CtaButtons />
      </header>
      {page.sections.slice(0, 1).map((s) => (
        <SectionView key={s.h2} section={s} />
      ))}
      {children}
      {page.sections.slice(1).map((s) => (
        <SectionView key={s.h2} section={s} />
      ))}
      <CtaBlock title={page.ctaTitle} text={page.ctaText} />
      <RelatedLinks paths={page.related} />
    </article>
  );
}
