import { ContentPage } from "@/components/site/prose";
import { JsonLd } from "@/components/site/json-ld";
import { REFERAT as page } from "@/lib/site/content/referat";
import { breadcrumbLd } from "@/lib/site/schema";
import { pageMetadata } from "@/lib/site/seo";

export const metadata = pageMetadata({ title: page.metaTitle, description: page.metaDescription, path: page.path });

export default function Page() {
  return (
    <>
      <ContentPage page={page} />
      <JsonLd data={breadcrumbLd([{ name: "Bosh sahifa", path: "/" }, { name: "Referat yozish", path: page.path }])} />
    </>
  );
}
