import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs, CtaButtons } from "@/components/site/chrome";
import { JsonLd } from "@/components/site/json-ld";
import { CtaBlock, Inline, RelatedLinks, SectionView } from "@/components/site/prose";
import { POSTS, postBySlug } from "@/lib/site/content/blog";
import { articleLd, breadcrumbLd } from "@/lib/site/schema";
import { pageMetadata } from "@/lib/site/seo";

export const dynamicParams = false;
export const generateStaticParams = () => POSTS.map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = postBySlug((await params).slug);
  if (!post) return {};
  return pageMetadata({ title: post.metaTitle, description: post.metaDescription, path: `/blog/${post.slug}`, type: "article", publishedTime: post.date });
}

const fmt = new Intl.DateTimeFormat("uz-UZ", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const post = postBySlug((await params).slug);
  if (!post) notFound();
  const path = `/blog/${post.slug}`;
  const more = POSTS.filter((p) => p.slug !== post.slug).slice(0, 3);
  return (
    <article className="mx-auto max-w-3xl space-y-8 pb-6">
      <Breadcrumbs items={[{ name: "Bosh sahifa", href: "/" }, { name: "Blog", href: "/blog" }, { name: post.title }]} />
      <header className="space-y-4">
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{post.title}</h1>
        <p className="text-sm text-muted">
          <time dateTime={post.date}>{fmt.format(new Date(post.date))}</time> · {post.readMinutes} daqiqalik oʻqish
        </p>
        <p className="text-lg leading-relaxed text-muted">
          <Inline text={post.lead} />
        </p>
      </header>
      {post.sections.map((s) => (
        <SectionView key={s.h2} section={s} />
      ))}
      <CtaBlock title="Qoralamani AkademBotda tayyorlang" text="Mavzuni yozing, qolganini AI bajaradi. Natijani oʻz fikringiz bilan boyiting." />
      <section aria-labelledby="boshqa" className="space-y-3">
        <h2 id="boshqa" className="text-xl font-bold">
          Boshqa maqolalar
        </h2>
        <ul className="grid gap-3">
          {more.map((p) => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`} className="font-medium text-brand hover:underline">
                {p.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <RelatedLinks paths={post.related} />
      <CtaButtons />
      <JsonLd
        data={[
          articleLd({ title: post.title, description: post.metaDescription, path, date: post.date }),
          breadcrumbLd([{ name: "Bosh sahifa", path: "/" }, { name: "Blog", path: "/blog" }, { name: post.title, path }]),
        ]}
      />
    </article>
  );
}
