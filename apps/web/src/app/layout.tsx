import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { MiniAppProvider } from "@/components/mini-app";
import { PreferencesProvider } from "@/components/preferences";
import { RefCapture } from "@/components/ref-capture";
import "./globals.css";

const font = Onest({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-app" });

export const metadata: Metadata = {
  title: "AkademBot",
  description: "Oʻquvchi va talabalar uchun AI yordamchi: taqdimot, referat va insho.",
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
        <PreferencesProvider>
          <MiniAppProvider>{children}</MiniAppProvider>
        </PreferencesProvider>
      </body>
    </html>
  );
}
