import path from "node:path";
import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://127.0.0.1:4000";

const config: NextConfig = {
  // Lint ildizdagi `npm run lint` da alohida ishlaydi.
  eslint: { ignoreDuringBuilds: true },
  // SSE ulanishi 30 soniyada uzilib qolmasin.
  experimental: { proxyTimeout: 600_000 },
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  // Brauzer faqat shu domen bilan gaplashadi: cookie birinchi tomon boʻlib qoladi.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default config;
