import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TEMPLATE_CATEGORY_LABELS, isTemplateCategory } from "@akadembot/shared";
import { Breadcrumbs, CtaButtons } from "@/components/site/chrome";
import { JsonLd } from "@/components/site/json-ld";
import { CtaBlock, RelatedLinks } from "@/components/site/prose";
import { CATEGORY_TEXT } from "@/lib/site/content/pages";
import { getCatalog } from "@/lib/site/data";
import { breadcrumbLd } from "@/lib/site/schema";
import { pageMetadata } from "@/lib/site/seo";

export const dynamic = "force-dynamic";

const NAME_MAX = 28;
const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

async function find(slug: string) {
  const catalog = await getCatalog();
  const templates = catalog?.templates ?? [];
  const template = templates.find((t) => t.id === slug);
  return { template, others: templates.filter((t) => t.id !== slug).slice(0, 3) };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { template } = await find(slug);
  if (!template) return { title: "Shablon topilmadi", robots: { index: false, follow: false } };
  const name = clip(template.name.uz, NAME_MAX);
  return pageMetadata({
    title: `${name}: taqdimot shabloni | AkademBot`,
    description: clip(`${template.name.uz} — taqdimot shabloni. Namuna slaydlarni koʻring va shu dizaynda AI yordamida taqdimot tayyorlang.`, 155),
    path: `/shablonlar/${slug}`,
  });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { template, others } = await find(slug);
  if (!template) notFound();
  const name = template.name.uz;
  const cat = template.category && isTemplateCategory(template.category) ? template.category : null;
  const text = cat ? CATEGORY_TEXT[cat] : null;
  const label = cat ? TEMPLATE_CATEGORY_LABELS[cat].uz : null;
  const previews = template.previews ?? [];

  return (
    <article className="mx-auto max-w-4xl space-y-8 pb-6">
      <Breadcrumbs items={[{ name: "Bosh sahifa", href: "/" }, { name: "Shablonlar", href: "/shablonlar" }, { name }]} />
      <header className="space-y-4">
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{name}: taqdimot shabloni</h1>
        <p className="max-w-3xl text-lg leading-relaxed text-muted">
          {template.description ?? `${name} — AkademBot shablonlaridan biri. Quyida namuna slaydlarni koʻrishingiz va shu dizaynda taqdimot tayyorlashingiz mumkin.`}
        </p>
        {label && <p className="text-sm font-semibold uppercase tracking-wide text-brand">Uslub: {label}</p>}
        <CtaButtons />
      </header>

      {previews.length > 0 && (
        <section aria-labelledby="namuna" className="space-y-4">
          <h2 id="namuna" className="text-2xl font-bold tracking-tight">
            Shablon namunalari
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {previews.map((src, i) => (
              <li key={src} className={i === 0 ? "sm:col-span-2" : ""}>
                <Image
                  src={src}
                  alt={`${name} shablonining ${i + 1}-namuna slaydi`}
                  width={i === 0 ? 1280 : 640}
                  height={i === 0 ? 720 : 360}
                  sizes={i === 0 ? "(min-width: 1024px) 896px, 100vw" : "(min-width: 640px) 440px, 100vw"}
                  priority={i === 0}
                  loading={i === 0 ? undefined : "lazy"}
                  className="aspect-video w-full rounded-2xl border border-line bg-surface-2 object-cover"
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="max-w-3xl space-y-8">
        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">{name} kimlar uchun mos</h2>
          <p className="leading-relaxed">
            {text ? text.who : `Bu shablon turli mavzudagi taqdimotlar uchun moslashtirilgan.`} {name} dizaynida ranglar, shrift va slaydlarning joylashuvi bir butun uslubda oʻylab chiqilgan, shuning uchun AI tayyorlagan matn bezakka tegib ketmaydi va slaydlar tartibli koʻrinadi.
          </p>
          {text && (
            <>
              <p className="leading-relaxed">Odatda shu uslub quyidagi holatlarda tanlanadi:</p>
              <ul className="list-disc space-y-2 pl-6 leading-relaxed marker:text-brand">
                {text.when.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">Shu shablonda taqdimot qanday tayyorlanadi</h2>
          <ol className="list-decimal space-y-2 pl-6 leading-relaxed marker:text-brand">
            <li>Telegramdagi botni oching yoki saytga kiring va «Taqdimot» yoʻnalishini tanlang.</li>
            <li>Tilni tanlab, mavzuni yozing. Mavzu aniq boʻlsa, natija yaxshiroq chiqadi.</li>
            <li>Slaydlar sonini (8 dan 30 gacha) va rejani belgilang.</li>
            <li>Shablonlar roʻyxatidan «{name}»ni tanlang.</li>
            <li>Odatda 1–3 daqiqadan soʻng PowerPoint (.pptx) faylini yuklab oling.</li>
          </ol>
          <p className="leading-relaxed">
            Jarayonning toʻliq tavsifi <Link href="/taqdimot-tayyorlash" className="font-medium text-brand hover:underline">taqdimot tayyorlash</Link> sahifasida, narxlar esa <Link href="/narxlar" className="font-medium text-brand hover:underline">narxlar</Link> sahifasida bayon etilgan. Tayyor taqdimotdan soʻng shablonni boshqasiga almashtirib koʻrish ham mumkin.
          </p>
        </section>

        {text && (
          <section className="space-y-4">
            <h2 className="pt-4 text-2xl font-bold tracking-tight">{label} uslubidagi taqdimot uchun maslahatlar</h2>
            <ul className="list-disc space-y-2 pl-6 leading-relaxed marker:text-brand">
              {text.tips.map((tip) => (
                <li key={tip}>{tip.charAt(0).toUpperCase() + tip.slice(1)}.</li>
              ))}
            </ul>
            <p className="leading-relaxed">
              Umumiy dizayn qoidalari <Link href="/blog/taqdimotni-qanday-chiroyli-qilish" className="font-medium text-brand hover:underline">taqdimotni chiroyli qilish</Link> maqolasida bayon qilingan: bitta slaydda bitta fikr, qisqa matn, yetarli kontrast va 2–3 rang.
            </p>
          </section>
        )}

        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">{name} shablonida qanday slaydlar boʻladi</h2>
          <p className="leading-relaxed">
            Tayyor taqdimot bir xil koʻrinishdagi slaydlardan iborat boʻlmaydi. Mavzuga qarab titul slaydi, reja, oddiy matnli slayd, uch ustunli kartalar, taqqoslash, raqamli koʻrsatkichlar va jadval kabi turlar tanlanadi, hammasi {name} dizayni doirasida. Bu taqdimotni jonli qiladi va tomoshabin diqqatini ushlab turadi.
          </p>
          <p className="leading-relaxed">
            Matn miqdori har bir slayd turiga moslab cheklanadi: kartada qisqa jumla, jadvalda aniq qiymatlar, titul slaydida esa mavzu va muallif nomi. Shu tufayli matn shablonning xavfsiz hududidan chiqib ketmaydi va bezaklar ustiga tushmaydi.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">Shablonni tanlashdan oldin nimalarga qarash kerak</h2>
          <p className="leading-relaxed">
            Namuna slaydlarni diqqat bilan koʻring: matn fon ustida aniq koʻrinyaptimi, sarlavha va asosiy matn oʻrtasida farq bormi, slaydda yetarli boʻsh joy qolganmi. Agar taqdimotni proyektorda koʻrsatmoqchi boʻlsangiz, kontrasti yuqori dizaynlarni afzal koʻring. Chiqish kichik xonada boʻlsa, nozikroq ranglar ham ishlaydi.
          </p>
          <p className="leading-relaxed">
            Shuningdek, mavzu va auditoriyani hisobga oling: maktab dokladi, ilmiy seminar va biznes uchrashuvi uchun turli uslublar mos keladi. {name} shabloni haqida shubha qolsa, bitta qisqa taqdimotni sinab koʻrish va natijani boshqa dizayn bilan solishtirish eng ishonchli yoʻl.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">{name} bilan ishlashda amaliy maslahatlar</h2>
          <ul className="list-disc space-y-2 pl-6 leading-relaxed marker:text-brand">
            <li>Mavzuni aniq yozing: shablon dizaynni beradi, mazmun esa mavzuga bogʻliq.</li>
            <li>Slaydlar sonini chiqish vaqtiga moslang: taxminan har bir slayd uchun bir daqiqa.</li>
            <li>Tayyor matnni qisqartiring: slaydda uzun jumlalar oʻrniga kalit soʻzlar yaxshiroq.</li>
            <li>Oxirgi variantni boshqa qurilmada ochib, shrift va ranglar joyida ekanini tekshiring.</li>
            <li>Muhim chiqishdan oldin faylni PDF nusxada ham saqlab qoʻying.</li>
          </ul>
        </section>

        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">Taqdimotni sifatli qilishning uch qoidasi</h2>
          <p className="leading-relaxed">
            Birinchi qoida: har bir slaydda bitta fikr. Ikkinchisi: matn qisqa, kalit soʻzlar bilan, ogʻzaki izohni esa oʻzingiz aytasiz. Uchinchisi: dizaynni oxirigacha oʻzgartirmang, shunda taqdimot yaxlit koʻrinadi. {name} shabloni shu qoidalarga mos tuzilgan, qolganini mazmun hal qiladi. Dizaynni qanday toʻgʻri qoʻllash haqida koʻproq <Link href="/blog/taqdimotni-qanday-chiroyli-qilish" className="font-medium text-brand hover:underline">blogdagi maqolada</Link> oʻqing.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">Tez-tez beriladigan savollar</h2>
          <h3 className="text-lg font-semibold">Shablonni keyin almashtirsam boʻladimi?</h3>
          <p className="leading-relaxed">Ha. Taqdimot tayyor boʻlgach, boshqa shablonga oʻtib koʻrish va farqni solishtirish mumkin. Matn oʻzgarmaydi, faqat dizayn almashadi.</p>
          <h3 className="text-lg font-semibold">{name} shabloni qaysi tilda ishlaydi?</h3>
          <p className="leading-relaxed">Dizayn tildan mustaqil: oʻzbek (lotin va kirill), rus, ingliz va boshqa tillardagi matn bilan bir xil yaxshi koʻrinadi.</p>
          <h3 className="text-lg font-semibold">Natijani qaysi formatda olaman?</h3>
          <p className="leading-relaxed">Taqdimot PowerPoint (.pptx) formatida yuklab olinadi va istalgan kompyuter yoki telefonda ochiladi.</p>
        </section>

        <section className="space-y-4">
          <h2 className="pt-4 text-2xl font-bold tracking-tight">Mazmunga eʼtibor bering</h2>
          <p className="leading-relaxed">
            Dizayn faqat idish: taqdimotning qiymatini mazmun belgilaydi. AI tayyorlagan matnni oʻqib chiqing, faktlarni manba bilan solishtiring va oʻz misolingizni qoʻshing. Shunda {name} shabloni ichida toza koʻrinishga ega, mazmunan esa sizniki boʻlgan taqdimot hosil boʻladi. Shuningdek, boshqa dizaynlar bilan <Link href="/shablonlar" className="font-medium text-brand hover:underline">shablonlar roʻyxatida</Link> tanishib chiqing.
          </p>
        </section>

        <CtaBlock title={`${name} bilan boshlang`} text="Mavzuni yozing, shablonni tanlang va bir necha daqiqada tayyor taqdimotni oling." />

        {others.length > 0 && (
          <section aria-labelledby="boshqa" className="space-y-3">
            <h2 id="boshqa" className="text-xl font-bold">Boshqa shablonlar</h2>
            <ul className="grid gap-3 sm:grid-cols-3">
              {others.map((o) => (
                <li key={o.id}>
                  <Link href={`/shablonlar/${o.id}`} className="block rounded-xl border border-line bg-surface p-3 font-medium hover:border-brand">
                    {o.name.uz}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <RelatedLinks paths={["/shablonlar", "/taqdimot-tayyorlash", "/narxlar", "/savol-javob"]} />
      </div>
      <JsonLd data={breadcrumbLd([{ name: "Bosh sahifa", path: "/" }, { name: "Shablonlar", path: "/shablonlar" }, { name, path: `/shablonlar/${slug}` }])} />
    </article>
  );
}
