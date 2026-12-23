import type { MetadataRoute } from "next";
import { POSTS } from "@/lib/site/content/blog";
import { SITE_URL } from "@/lib/site/config";
import { getCatalog } from "@/lib/site/data";

// Shablonlar bazadan: har soʻrovda (katalog ichki keshi bilan).
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const catalog = await getCatalog();
  const now = new Date();
  const page = (path: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly", lastModified: Date = now) => ({
    url: `${SITE_URL}${path === "/" ? "" : path}`,
    lastModified,
    changeFrequency,
    priority,
  });
  return [
    page("/", 1, "weekly"),
    page("/taqdimot-tayyorlash", 0.9, "monthly"),
    page("/referat-yozish", 0.9, "monthly"),
    page("/mustaqil-ish", 0.9, "monthly"),
    page("/shablonlar", 0.8, "weekly"),
    page("/narxlar", 0.7, "weekly"),
    page("/savol-javob", 0.7, "monthly"),
    page("/blog", 0.7, "weekly"),
    ...POSTS.map((p) => page(`/blog/${p.slug}`, 0.6, "monthly", new Date(p.date))),
    ...(catalog?.templates ?? []).map((t) => page(`/shablonlar/${t.id}`, 0.5, "monthly")),
  ];
}
