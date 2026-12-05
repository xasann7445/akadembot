import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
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
const themeScript = `try{var t=localStorage.getItem("ab.theme");if(t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={font.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        <RefCapture />
        <PreferencesProvider>{children}</PreferencesProvider>
      </body>
    </html>
  );
}
