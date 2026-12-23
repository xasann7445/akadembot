/** Tuzilmali maʼlumot (schema.org). Server tomonda chiziladi, JS yuklamaydi. */
export function JsonLd({ data }: { data: object | object[] }) {
  // "<" ni qochirish: matn ichidagi "</script>" JSON-LD blokini yopib yubormasin.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
