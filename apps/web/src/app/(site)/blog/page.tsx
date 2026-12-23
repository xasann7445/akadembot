import Link from "next/link";
import { Breadcrumbs, CtaButtons } from "@/components/site/chrome";
import { JsonLd } from "@/components/site/json-ld";
import { CtaBlock, RelatedLinks, SectionView } from "@/components/site/prose";
import { POSTS } from "@/lib/site/content/blog";
import { BLOG_INTRO } from "@/lib/site/content/pages";
import { breadcrumbLd } from "@/lib/site/schema";
import { pageMetadata } from "@/lib/site/seo";

export const metadata = pageMetadata({
  title: "Blog: taqdimot, referat va mustaqil ish boʻyicha maslahatlar",
  description: "Taqdimotni chiroyli qilish, referat rejasi namunasi, mustaqil ish yozish va maktab uchun mavzular: oʻquvchi va talabalar uchun amaliy maqolalar.",
  path: "/blog",
});

const fmt = new Intl.DateTimeFormat("uz-UZ", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function Page() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 pb-6">
      <Breadcrumbs items={[{ name: "Bosh sahifa", href: "/" }, { name: "Blog" }]} />
      <header className="space-y-4">
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Blog: oʻqish va oʻquv ishlari boʻyicha maslahatlar</h1>
        <p className="text-lg leading-relaxed text-muted">
          Taqdimot, referat va mustaqil ish tayyorlash haqida amaliy maqolalar: nima qilish kerak, qaysi xatolardan qochish lozim va sunʼiy intellekt yordamchisidan qanday oqilona foydalanish mumkin.
        </p>
        <CtaButtons />
      </header>
      <SectionView section={BLOG_INTRO[0]!} />
      <section aria-labelledby="maqolalar" className="space-y-4">
        <h2 id="maqolalar" className="pt-4 text-2xl font-bold tracking-tight">
          Maqolalar
        </h2>
        <ul className="grid gap-4">
          {POSTS.map((post) => (
            <li key={post.slug}>
              <Link href={`/blog/${post.slug}`} className="block rounded-2xl border border-line bg-surface p-5 hover:border-brand">
                <h3 className="text-xl font-bold">{post.title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{post.excerpt}</p>
                <p className="mt-3 text-sm text-muted">
                  <time dateTime={post.date}>{fmt.format(new Date(post.date))}</time> · {post.readMinutes} daqiqalik oʻqish
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {BLOG_INTRO.slice(1).map((s) => (
        <SectionView key={s.h2} section={s} />
      ))}
      <CtaBlock title="Maslahatlarni amalda sinang" text="Mavzuni yozing — AkademBot qoralamani tayyorlab beradi, siz esa uni oʻz fikringiz bilan boyitasiz." />
      <RelatedLinks paths={["/", "/taqdimot-tayyorlash", "/referat-yozish", "/mustaqil-ish", "/shablonlar", "/savol-javob"]} />
      <JsonLd data={breadcrumbLd([{ name: "Bosh sahifa", path: "/" }, { name: "Blog", path: "/blog" }])} />
    </article>
  );
}
