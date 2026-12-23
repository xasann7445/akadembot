import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { JsonLd } from "@/components/site/json-ld";
import { organizationLd, websiteLd } from "@/lib/site/schema";

/** Ochiq sahifalar uchun umumiy ramka: sarlavha, asosiy qism, footer, Organization va WebSite JSON-LD. */
export function SiteShell({ children, extraLd = [] }: { children: React.ReactNode; extraLd?: object[] }) {
  return (
    <>
      <a href="#asosiy" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-3">
        Asosiy mazmunga oʻtish
      </a>
      <SiteHeader />
      <main id="asosiy" className="mx-auto max-w-6xl px-4 pt-6 lg:px-8">
        {children}
      </main>
      <SiteFooter />
      <JsonLd data={[organizationLd(), websiteLd(), ...extraLd]} />
    </>
  );
}
