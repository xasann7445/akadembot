import Link from "next/link";
import { AuthProvider } from "@/components/auth";
import { Logo } from "@/components/logo";
import { SubscriptionGate } from "@/components/subscription-gate";
import { ServiceNotice } from "@/components/service-notice";
import { Menu } from "@/components/shell/menu";
import { TabBar } from "@/components/shell/tab-bar";
import { TopBar } from "@/components/shell/top-bar";

/** Ilovaning ichki qismi: majburiy obuna bloki, kirish, yon panel va yuqori/pastki menyu. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SubscriptionGate>
    <AuthProvider>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-4 overflow-y-auto border-r border-line bg-surface p-4 lg:flex">
        <Link href="/" className="px-1">
          <Logo />
        </Link>
        <Menu />
      </aside>
      <div className="lg:pl-64">
        <TopBar />
        <main className="mx-auto max-w-6xl px-4 pb-[calc(7rem+var(--tg-bottom,0px))] pt-6 lg:px-8 lg:pb-12">
          <ServiceNotice />
          {children}
        </main>
      </div>
      <TabBar />
    </AuthProvider>
    </SubscriptionGate>
  );
}
