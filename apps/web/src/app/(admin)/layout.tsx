import type { Metadata } from "next";
import { AuthProvider } from "@/components/auth";
import { Providers } from "@/components/providers";
import { AdminShell } from "@/components/admin/shell";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/** Admin panel: ilovaning pastki menyusi va sarlavhasisiz, oʻz layouti bilan. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <AuthProvider>
        <AdminShell>{children}</AdminShell>
      </AuthProvider>
    </Providers>
  );
}
