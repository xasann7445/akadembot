import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Ilovaning ichki (login talab qiladigan) qismi, admin va API qidiruvga chiqmasin.
        disallow: [
          "/admin",
          "/api/",
          "/balance",
          "/profile",
          "/home",
          "/login",
          "/assistant",
          "/create",
          "/documents",
          "/presentations",
          "/tasks",
          "/tests",
          "/notifications",
          "/referal",
          "/help",
          "/auth/",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
