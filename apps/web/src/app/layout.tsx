import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { RefCapture } from "@/components/ref-capture";
import { SITE_NAME, SITE_URL } from "@/lib/site/config";
import "./globals.css";

const font = Onest({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-app", display: "swap" });

// Umumiy SEO: har sahifa oʻz title/description/canonical ini beradi (lib/site/seo.ts).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: "Oʻquvchi va talabalar uchun AI yordamchi: taqdimot, referat va insho.",
  openGraph: { type: "website", siteName: SITE_NAME, locale: "uz_UZ", images: [{ url: "/og.png", width: 1200, height: 630, alt: `${SITE_NAME}: AI yordamida taqdimot va referat` }] },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

// Sahifa chizilishidan oldin mavzuni qoʻyadi, oq chaqnash boʻlmaydi.
const themeScript = `try{var a=location.pathname.indexOf("/admin")===0,t=a?localStorage.getItem("ab.admin.theme")||"light":localStorage.getItem("ab.theme");if(t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

// Telegram skripti faqat Mini App ochilganda yuklanadi (URL da #tgWebApp... bor): oddiy foydalanuvchi uchun qoʻshimcha soʻrov yoʻq.
const telegramScript = `try{if(/tgWebApp/.test(location.hash)||sessionStorage.getItem("__telegram__initParams")){var s=document.createElement("script");s.src="https://telegram.org/js/telegram-web-app.js";s.async=false;document.write(s.outerHTML)}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={font.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: telegramScript }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        <RefCapture />
        {children}
      </body>
    </html>
  );
}
