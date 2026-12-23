"use client";

import dynamic from "next/dynamic";
import { useSelectedLayoutSegment } from "next/navigation";
import { useMiniApp } from "./mini-app";
import { Loading } from "./ui";

const AppShell = dynamic(() => import("./app-shell").then((m) => m.AppShell), { loading: () => <Loading /> });

/**
 * "/" ikki xil: oddiy brauzerda (mehmon, qidiruv boti) ochiq landing — kirish yoki obuna bloki YOʻQ;
 * Mini App da yoki /home da (kirgan foydalanuvchi, middleware "/" ni shu yerga yoʻnaltiradi) ilova.
 * Qolgan hamma sahifa doim ilova ichida.
 */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const { active } = useMiniApp();
  if ((segment === null || segment === "__PAGE__") && !active) return <>{children}</>;
  return <AppShell>{children}</AppShell>;
}
