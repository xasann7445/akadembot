import path from "node:path";
import type { NextConfig } from "next";

const apiUrl = process.env.API_URL || "http://127.0.0.1:4000";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const config: NextConfig = {
  poweredByHeader: false,
  compress: true,
  // Dinamik sahifalarda metadata (title, description, canonical) <head> ichida boʻlsin: oqim bilan keyin kelmasin.
  htmlLimitedBots: /.*/,
  images: {
    formats: ["image/avif", "image/webp"],
    // Shablon previewlari API dan /api/templates/... orqali (versiya ?v= bilan) keladi.
    localPatterns: [{ pathname: "/api/templates/**" }, { pathname: "/**", search: "" }],
    minimumCacheTTL: 86400,
    deviceSizes: [384, 640, 828, 1200],
    imageSizes: [48, 96, 320],
  },
  async headers() {
    // /api javoblarida API ning oʻz (helmet) sarlavhalari bor.
    return [{ source: "/((?!api/).*)", headers: securityHeaders }];
  },
  // Lint ildizdagi `npm run lint` da alohida ishlaydi.
  eslint: { ignoreDuringBuilds: true },
  // SSE ulanishi 30 soniyada uzilib qolmasin.
  // middlewareClientMaxBodySize: proksi standart holatda 10 MB dan keyinini kesadi,
  // manba fayl esa 20 MB gacha (chegarani API tekshiradi).
  experimental: { proxyTimeout: 600_000, middlewareClientMaxBodySize: "25mb" },
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  // Brauzer faqat shu domen bilan gaplashadi: cookie birinchi tomon boʻlib qoladi.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
      // Botdagi "Saytga oʻtish" tugmasi: sessiya cookie sini API beradi.
      { source: "/auth/telegram/complete", destination: `${apiUrl}/api/auth/telegram/complete` },
    ];
  },
};

export default config;
