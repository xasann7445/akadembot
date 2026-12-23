import { ContentPage } from "@/components/site/prose";
import { JsonLd } from "@/components/site/json-ld";
import { FALLBACK_PRICES, getCatalog, som } from "@/lib/site/data";
import { NARXLAR_AFTER, NARXLAR_INTRO } from "@/lib/site/content/pages";
import type { PageContent } from "@/lib/site/content/types";
import { breadcrumbLd } from "@/lib/site/schema";
import { pageMetadata } from "@/lib/site/seo";

export const metadata = pageMetadata({
  title: "Narxlar: taqdimot, referat va mustaqil ish | AkademBot",
  description: "AkademBot narxlari: taqdimot, referat, mustaqil ish, insho va konspekt. Obunasiz, faqat tayyor ish uchun toʻlov. Birinchi ish bepul boʻlishi mumkin.",
  path: "/narxlar",
});

// Narxlar admin paneldan oʻzgaradi: har soʻrovda (API javobi 10 daqiqa keshlanadi).
export const dynamic = "force-dynamic";

export default async function Page() {
  const catalog = await getCatalog();
  const p = catalog?.prices ?? FALLBACK_PRICES;
  const rows: [string, string, string][] = [
    ["Taqdimot", som(p.presentation), "8–30 slayd, shablon bilan, PowerPoint (.pptx)"],
    ["Referat", `${som(p.referatBase)} dan`, `${p.referatBasePages} betgacha; undan ortiq har bir bet uchun +${som(p.referatPagePrice)}`],
    ["Mustaqil ish", `${som(p.referatBase)} dan`, `${p.referatBasePages} betgacha; undan ortiq har bir bet uchun +${som(p.referatPagePrice)}`],
    ["Insho", `${som(p.essayBase)} dan`, `${p.essayBaseWords} soʻzgacha; har keyingi ${p.essayStepWords} soʻz uchun +${som(p.essayStepPrice)}`],
    ["Konspekt (qisqa)", som(p.summaryShort), "Eng muhim fikrlar"],
    ["Konspekt (oʻrtacha)", som(p.summaryMedium), "Fikrlar va misollar"],
    ["Konspekt (batafsil)", som(p.summaryDetailed), "Barcha asosiy boʻlimlar"],
  ];
  const page: PageContent = {
    path: "/narxlar",
    metaTitle: "",
    metaDescription: "",
    h1: "Narxlar: faqat tayyor ish uchun toʻlaysiz",
    lead: "AkademBotda obuna yoʻq. Balansni toʻldirasiz va har bir ish uchun faqat uning narxi yechiladi. Quyida joriy narxlar keltirilgan.",
    sections: [
      ...NARXLAR_INTRO,
      ...NARXLAR_AFTER,
    ],
    related: ["/", "/taqdimot-tayyorlash", "/referat-yozish", "/mustaqil-ish", "/savol-javob"],
    ctaTitle: "Birinchi ishni sinab koʻring",
    ctaText: "Botni oching yoki saytga kiring: narx ish boshlashdan oldin koʻrinadi.",
  };
  return (
    <>
      <ContentPage page={page}>
        <section className="space-y-4" aria-labelledby="jadval">
          <h2 id="jadval" className="pt-4 text-2xl font-bold tracking-tight">
            Joriy narxlar jadvali
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Xizmat</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Narx</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Izoh</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, price, note]) => (
                  <tr key={name} className="border-t border-line">
                    <th scope="row" className="px-4 py-3 font-medium">{name}</th>
                    <td className="px-4 py-3 font-semibold tabular-nums">{price}</td>
                    <td className="px-4 py-3 text-muted">{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-muted">Narxlar oʻzgarishi mumkin: ish boshlashdan oldin ilovada aniq summa koʻrsatiladi.</p>
        </section>
        <section className="space-y-4" aria-labelledby="misol">
          <h2 id="misol" className="pt-4 text-2xl font-bold tracking-tight">
            Hisoblash misollari
          </h2>
          <p className="leading-relaxed">
            Narx formulasini aniq tushunish uchun uchta misol. Barcha summalar yuqoridagi jadvaldagi joriy narxlardan hisoblangan.
          </p>
          <ul className="list-disc space-y-2 pl-6 leading-relaxed marker:text-brand">
            <li>
              12 slaydli taqdimot — {som(p.presentation)}. Slaydlar soni 8 dan 30 gacha oʻzgarsa ham, narx shu.
            </li>
            <li>
              {p.referatBasePages} betlik referat — {som(p.referatBase)}. Agar {p.referatBasePages + 5} bet kerak boʻlsa: {som(p.referatBase)} + 5 × {som(p.referatPagePrice)} = {som(p.referatBase + 5 * p.referatPagePrice)}.
            </li>
            <li>
              {p.essayBaseWords + p.essayStepWords * 4} soʻzli insho — {som(p.essayBase + 4 * p.essayStepPrice)}: {p.essayBaseWords} soʻzgacha {som(p.essayBase)}, undan keyin har {p.essayStepWords} soʻz uchun {som(p.essayStepPrice)}.
            </li>
          </ul>
          <p className="leading-relaxed">
            Konspekt uchun narx tanlangan batafsillik darajasiga bogʻliq: qisqa variant eng muhim fikrlarni beradi, batafsil variant esa barcha asosiy boʻlimlarni qamrab oladi. Hujjat hajmi yoki matn uzunligi narxga taʼsir qilmaydi.
          </p>
          <p className="leading-relaxed">
            Eslatma: qoʻshimcha betlar yoki soʻzlar uchun toʻlov faqat bazaviy hajmdan oshgan qismga hisoblanadi, shuning uchun hajmni oldindan aniq belgilab, ortiqcha xarajatdan qochish mumkin.
          </p>
        </section>
      </ContentPage>
      <JsonLd data={breadcrumbLd([{ name: "Bosh sahifa", path: "/" }, { name: "Narxlar", path: "/narxlar" }])} />
    </>
  );
}
