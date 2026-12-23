import { absolute } from "./seo";
import { BOT_URL, SITE_NAME, SITE_URL } from "./config";

export const organizationLd = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  sameAs: [BOT_URL],
});

export const websiteLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  url: SITE_URL,
  inLanguage: "uz",
  publisher: { "@id": `${SITE_URL}/#organization` },
});

export const softwareLd = (lowPrice?: number) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web, Telegram",
  inLanguage: "uz",
  url: SITE_URL,
  description: "AI yordamida taqdimot, referat, mustaqil ish va insho tayyorlaydigan Telegram bot va veb-ilova.",
  offers: { "@type": "Offer", priceCurrency: "UZS", price: String(lowPrice ?? 0), url: absolute("/narxlar") },
});

export const breadcrumbLd = (items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, name: item.name, item: absolute(item.path) })),
});

export const faqLd = (items: { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
});

export const articleLd = (a: { title: string; description: string; path: string; date: string }) => ({
  "@context": "https://schema.org",
  "@type": "Article",
  headline: a.title,
  description: a.description,
  datePublished: a.date,
  dateModified: a.date,
  inLanguage: "uz",
  mainEntityOfPage: absolute(a.path),
  image: `${SITE_URL}/og.png`,
  author: { "@type": "Organization", name: SITE_NAME },
  publisher: { "@id": `${SITE_URL}/#organization` },
});
