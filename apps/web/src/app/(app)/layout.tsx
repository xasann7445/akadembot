import type { Metadata } from "next";
import { AppFrame } from "@/components/app-frame";
import { Providers } from "@/components/providers";

// Ilovaning ichki sahifalari (login kerak): qidiruvga chiqmaydi. Ochiq "/" oʻz metadatasi bilan bunga ustun turadi.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers landing>
      <AppFrame>{children}</AppFrame>
    </Providers>
  );
}
