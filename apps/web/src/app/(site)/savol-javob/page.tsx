import { Breadcrumbs, CtaButtons } from "@/components/site/chrome";
import { JsonLd } from "@/components/site/json-ld";
import { CtaBlock, Inline, RelatedLinks } from "@/components/site/prose";
import { FAQ } from "@/lib/site/content/faq";
import { breadcrumbLd, faqLd } from "@/lib/site/schema";
import { pageMetadata } from "@/lib/site/seo";

export const metadata = pageMetadata({
  title: "Savol-javob: AkademBot haqida koʻp soʻraladigan savollar",
  description: "Taqdimot, referat va mustaqil ish tayyorlash, narxlar, birinchi bepul ish, toʻlov va xavfsizlik haqida 16 ta savolga javob.",
  path: "/savol-javob",
});

export default function Page() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 pb-6">
      <Breadcrumbs items={[{ name: "Bosh sahifa", href: "/" }, { name: "Savol-javob" }]} />
      <header className="space-y-4">
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Savol-javob: koʻp soʻraladigan savollar</h1>
        <p className="text-lg leading-relaxed text-muted">
          AkademBot bilan ishlashda eng koʻp uchraydigan savollarga javoblarni bir joyga yigʻdik: xizmat nima qiladi, qancha turadi, ish qancha vaqtda tayyor boʻladi va natijadan qanday foydalanish kerak. Kerakli savolni topa olmasangiz, botda yordam xizmatiga yozing.
        </p>
        <CtaButtons />
      </header>
      <section className="space-y-3" aria-label="Savollar roʻyxati">
        <h2 className="sr-only">Savollar va javoblar</h2>
        {FAQ.map((item) => (
          <details key={item.q} className="group rounded-2xl border border-line bg-surface p-4 open:border-brand">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold [&::-webkit-details-marker]:hidden">
              <h3 className="text-base font-semibold">{item.q}</h3>
              <span aria-hidden="true" className="text-brand transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 leading-relaxed text-muted">{item.a}</p>
          </details>
        ))}
      </section>
      <section className="space-y-4">
        <h2 className="pt-2 text-2xl font-bold tracking-tight">Qoʻshimcha maslahat</h2>
        <p className="leading-relaxed">
          <Inline text="Eng yaxshi natija uchun mavzuni aniq yozing, hajmni topshiriq talabiga moslang va tayyor qoralamani oʻqib chiqib, faktlarni tekshiring. Jarayon haqida batafsil: taqdimot uchun [taqdimot tayyorlash](/taqdimot-tayyorlash), yozma ishlar uchun [referat yozish](/referat-yozish) va [mustaqil ish](/mustaqil-ish) sahifalariga qarang. Narxlar [alohida sahifada](/narxlar) yangilanib turadi." />
        </p>
      </section>
      <CtaBlock title="Hali savol bormi?" text="Eng yaxshi javob — oʻzingiz sinab koʻrish. Botni oching va birinchi ishni boshlang." />
      <RelatedLinks paths={["/", "/narxlar", "/taqdimot-tayyorlash", "/referat-yozish", "/blog"]} />
      <JsonLd data={[faqLd(FAQ), breadcrumbLd([{ name: "Bosh sahifa", path: "/" }, { name: "Savol-javob", path: "/savol-javob" }])]} />
    </article>
  );
}
