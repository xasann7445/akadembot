import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs, CtaButtons } from "@/components/site/chrome";
import { JsonLd } from "@/components/site/json-ld";
import { CtaBlock, Inline, RelatedLinks, SectionView } from "@/components/site/prose";
import { SHABLONLAR_INTRO } from "@/lib/site/content/pages";
import { getCatalog } from "@/lib/site/data";
import { breadcrumbLd } from "@/lib/site/schema";
import { pageMetadata } from "@/lib/site/seo";
import { TEMPLATE_CATEGORY_LABELS, isTemplateCategory } from "@akadembot/shared";

export const metadata = pageMetadata({
  title: "Taqdimot shablonlari: biznes, taʼlim, ilm-fan | AkademBot",
  description: "Taqdimot uchun tayyor shablonlar: biznes, taʼlim, ilm-fan, minimal va ijodiy dizaynlar. Namuna rasmlarni koʻring va mavzuga mosini tanlang.",
  path: "/shablonlar",
});

// Shablonlar admin paneldan oʻzgaradi: build paytida API yoʻq, shuning uchun har soʻrovda (ichki kesh 10 daqiqa).
export const dynamic = "force-dynamic";

export default async function Page() {
  const catalog = await getCatalog();
  const templates = catalog?.templates ?? [];
  return (
    <article className="mx-auto max-w-5xl space-y-8 pb-6">
      <Breadcrumbs items={[{ name: "Bosh sahifa", href: "/" }, { name: "Shablonlar" }]} />
      <header className="max-w-3xl space-y-4">
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Taqdimot shablonlari: dizaynni tanlang</h1>
        <p className="text-lg leading-relaxed text-muted">
          <Inline text="Tayyor shablonlar taqdimotga bir zumda toza va bir xil koʻrinish beradi. Dizaynni tanlang, mavzuni yozing — AI matnni shu uslubga moslab joylashtiradi. Barcha variantlar quyida; har biri uchun namuna rasmlar va tavsif bor." />
        </p>
        <CtaButtons />
      </header>

      <div className="max-w-3xl space-y-8">
        <SectionView section={SHABLONLAR_INTRO[0]!} />
      </div>

      <section aria-labelledby="royxat" className="space-y-4">
        <h2 id="royxat" className="pt-4 text-2xl font-bold tracking-tight">
          Barcha shablonlar
        </h2>
        {templates.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-muted">
            Shablonlar roʻyxati hozir yuklanmadi. Birozdan keyin qayta urinib koʻring yoki botda taqdimot yaratishni boshlab, dizaynlarni oʻsha yerda koʻring.
          </p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((t, index) => {
              const cover = t.previews?.[0];
              const label = t.category && isTemplateCategory(t.category) ? TEMPLATE_CATEGORY_LABELS[t.category].uz : null;
              return (
                <li key={t.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
                  <Link href={`/shablonlar/${t.id}`} className="block hover:bg-surface-2">
                    {cover ? (
                      <Image
                        src={cover}
                        alt={`${t.name.uz} shablonining birinchi slaydi`}
                        width={640}
                        height={360}
                        sizes="(min-width: 1024px) 320px, (min-width: 640px) 45vw, 100vw"
                        priority={index < 2}
                        loading={index < 2 ? undefined : "lazy"}
                        className="aspect-video w-full bg-surface-2 object-cover"
                      />
                    ) : (
                      <div className="grid aspect-video w-full place-items-center bg-surface-2 text-muted">Rasm yoʻq</div>
                    )}
                    <div className="space-y-1 p-4">
                      <h3 className="text-lg font-bold">{t.name.uz}</h3>
                      {label && <p className="text-xs font-semibold uppercase tracking-wide text-brand">{label}</p>}
                      {t.description && <p className="line-clamp-2 text-sm leading-relaxed text-muted">{t.description}</p>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="max-w-3xl space-y-8">
        {SHABLONLAR_INTRO.slice(1).map((s) => (
          <SectionView key={s.h2} section={s} />
        ))}
        <CtaBlock title="Dizaynni tanlab, boshlang" text="Botda yoki saytda taqdimot yarating va soʻnggi qadamda yoqqan shablonni tanlang." />
        <RelatedLinks paths={["/", "/taqdimot-tayyorlash", "/narxlar", "/blog/taqdimotni-qanday-chiroyli-qilish", "/savol-javob"]} />
      </div>
      <JsonLd data={breadcrumbLd([{ name: "Bosh sahifa", path: "/" }, { name: "Shablonlar", path: "/shablonlar" }])} />
    </article>
  );
}
