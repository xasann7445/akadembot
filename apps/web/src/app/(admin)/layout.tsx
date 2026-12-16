import { AuthProvider } from "@/components/auth";
import { AdminShell } from "@/components/admin/shell";

/** Admin panel: ilovaning pastki menyusi va sarlavhasisiz, oʻz layouti bilan. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <AdminShell>{children}</AdminShell>
    </AuthProvider>
  );
}
