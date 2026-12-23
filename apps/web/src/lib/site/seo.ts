import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "./config";

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 155;

interface PageSeo {
  /** Toʻliq <title> (shablonsiz), 60 belgigacha. */
  title: string;
  /** 155 belgigacha. */
  description: string;
  /** Sayt ildizidan yoʻl: "/narxlar". */
  path: string;
  type?: "website" | "article";
  publishedTime?: string;
}

/** Har ochiq sahifa uchun: noyob title/description, canonical, Open Graph va Twitter card. */
export function pageMetadata({ title, description, path, type = "website", publishedTime }: PageSeo): Metadata {
  const url = `${SITE_URL}${path === "/" ? "" : path}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      type,
      url,
      title,
      description,
      siteName: SITE_NAME,
      locale: "uz_UZ",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: `${SITE_NAME}: AI yordamida taqdimot va referat` }],
      ...(type === "article" && publishedTime ? { publishedTime } : {}),
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
  };
}

export const absolute = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;
