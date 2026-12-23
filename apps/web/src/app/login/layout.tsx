import type { Metadata } from "next";
import { Providers } from "@/components/providers";

export const metadata: Metadata = { title: "Kirish", robots: { index: false, follow: true } };

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <Providers>{children}</Providers>;
}
