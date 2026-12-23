"use client";

import { MiniAppProvider } from "./mini-app";
import { PreferencesProvider } from "./preferences";

/** Ilova (login talab qiladigan) qismi uchun umumiy provayderlar. Ochiq sayt sahifalari bularni yuklamaydi. */
export function Providers({ children, landing = false }: { children: React.ReactNode; landing?: boolean }) {
  return (
    <PreferencesProvider>
      <MiniAppProvider landing={landing}>{children}</MiniAppProvider>
    </PreferencesProvider>
  );
}
