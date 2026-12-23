import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site/shell";
import { CtaButtons } from "@/components/site/chrome";

export const metadata: Metadata = { title: { absolute: "Sahifa topilmadi | AkademBot" }, robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <SiteShell>
      <section className="mx-auto max-w-xl space-y-5 py-16 text-center">
        <p className="text-6xl font-bold text-brand">404</p>
        <h1 className="text-3xl font-bold tracking-tight">Sahifa topilmadi</h1>
        <p className="leading-relaxed text-muted">Bunday manzil yoʻq yoki sahifa koʻchirilgan. Bosh sahifaga qayting yoki quyidagi boʻlimlardan birini oching.</p>
        <ul className="flex flex-wrap justify-center gap-4 font-medium text-brand">
          <li><Link href="/" className="hover:underline">Bosh sahifa</Link></li>
          <li><Link href="/taqdimot-tayyorlash" className="hover:underline">Taqdimot</Link></li>
          <li><Link href="/shablonlar" className="hover:underline">Shablonlar</Link></li>
          <li><Link href="/blog" className="hover:underline">Blog</Link></li>
        </ul>
        <CtaButtons className="justify-center" />
      </section>
    </SiteShell>
  );
}
