"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSelectedLayoutSegment } from "next/navigation";
import { api } from "@/lib/api";
import { readStartParam, routeForStartParam } from "@/lib/start-param";
import { getBearer, getWebApp, setBearer, type TelegramWebApp } from "@/lib/telegram";
import { usePreferences } from "./preferences";
import { Loading } from "./ui";

interface MiniApp {
  /** Telegram Mini App ichidamiz */
  active: boolean;
  haptic: (kind: "light" | "success" | "error") => void;
  close: () => void;
}

const Context = createContext<MiniApp>({ active: false, haptic: () => {}, close: () => {} });

export const useMiniApp = () => useContext(Context);

const COLORS = { light: "#f6f7f4", dark: "#0d1311" };

/**
 * Telegram Mini App: initData bilan avtomatik kirish (Bearer token), Telegram tugmalari,
 * rang va xavfsiz maydonlar. Oddiy brauzerda hech narsa qilmaydi.
 */
export function MiniAppProvider({ children, landing = false }: { children: React.ReactNode; landing?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  // Marshrut daraxtidagi oʻrin: "/" sahifasi uchun null. usePathname dan farqli, middleware "/" ni /home ga yozganda ham
  // server va brauzerda bir xil (pathname server tomonda "/home", brauzerda "/" boʻlib, hydration xatosi berardi).
  const segment = useSelectedLayoutSegment();
  const onLanding = landing && (segment === null || segment === "__PAGE__");
  const { isDark, t } = usePreferences();
  const [app, setApp] = useState<TelegramWebApp | null>(null);
  const [state, setState] = useState<"detect" | "login" | "ready" | "failed">("detect");

  // 1) Mini App ekanini aniqlash va kirish
  useEffect(() => {
    const webApp = getWebApp();
    if (!webApp) return setState("ready");
    setApp(webApp);
    webApp.ready();
    webApp.expand();
    // Pastga surilganda Mini App yopilib ketmasin
    webApp.disableVerticalSwipes?.();
    document.documentElement.dataset.miniApp = "true";
    if (getBearer()) return void setState("ready");
    setState("login");
    api<{ token: string }>("/auth/telegram/webapp", { method: "POST", body: { initData: webApp.initData } })
      .then(({ token }) => {
        setBearer(token);
        setState("ready");
      })
      .catch(() => setState("failed"));
  }, []);

  // 2) Rang va xavfsiz maydonlar
  useEffect(() => {
    if (!app) return;
    const color = isDark ? COLORS.dark : COLORS.light;
    app.setHeaderColor?.(color);
    app.setBackgroundColor?.(color);
    app.setBottomBarColor?.(color);
  }, [app, isDark]);

  useEffect(() => {
    if (!app) return;
    const apply = () => {
      const safe = app.safeAreaInset ?? { top: 0, bottom: 0 };
      const content = app.contentSafeAreaInset ?? { top: 0, bottom: 0 };
      const root = document.documentElement.style;
      root.setProperty("--tg-top", `${safe.top + content.top}px`);
      root.setProperty("--tg-bottom", `${safe.bottom + content.bottom}px`);
    };
    apply();
    for (const event of ["safeAreaChanged", "contentSafeAreaChanged", "viewportChanged"]) app.onEvent?.(event, apply);
    return () => {
      for (const event of ["safeAreaChanged", "contentSafeAreaChanged", "viewportChanged"]) app.offEvent?.(event, apply);
    };
  }, [app]);

  // 3) Telegram "Orqaga" tugmasi router bilan: ichki sahifada koʻrinadi, bosh sahifada yashirin
  useEffect(() => {
    const back = app?.BackButton;
    if (!back) return;
    const go = () => router.back();
    back.onClick(go);
    return () => back.offClick(go);
  }, [app, router]);
  useEffect(() => {
    const back = app?.BackButton;
    if (!back) return;
    if (pathname === "/") back.hide();
    else back.show();
  }, [app, pathname]);

  // 4) Tashqi havolalar Telegram orqali; muhim tugmalarda tebranish
  useEffect(() => {
    if (!app) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (link && /^https?:$/.test(link.protocol) && link.origin !== window.location.origin) {
        event.preventDefault();
        if (link.hostname === "t.me" || link.hostname === "telegram.me") app.openTelegramLink(link.href);
        else app.openLink(link.href);
        return;
      }
      if (target?.closest?.("button.bg-brand, button[type=submit], a.bg-brand")) app.HapticFeedback?.impactOccurred("light");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [app]);

  // startapp parametri: ilova ochilishi bilan kerakli sahifaga (obuna blok ekrani ustida ham ishlaydi:
  // blok ekrani butun ilovani yopib turadi, obunadan keyin sahifa qayta yuklanganda manzil allaqachon kerakli joyda).
  // Faqat bir marta: keyin foydalanuvchi bosh sahifaga qaytsa, qayta yoʻnaltirilmaydi.
  useEffect(() => {
    if (!app || state !== "ready" || pathname !== "/") return;
    let handled = false;
    try {
      handled = sessionStorage.getItem("ab.startHandled") === "1";
      sessionStorage.setItem("ab.startHandled", "1");
    } catch {
      // sessionStorage yopiq: shu ochilish uchun baribir bir marta ishlaydi.
    }
    const target = handled ? null : routeForStartParam(readStartParam(app.initDataUnsafe));
    if (target) router.push(target);
  }, [app, state, pathname, router]);

  // Mini App da kirish sahifasi yoʻq
  useEffect(() => {
    if (app && state === "ready" && pathname.startsWith("/login")) router.replace("/");
  }, [app, state, pathname, router]);

  const value = useMemo<MiniApp>(
    () => ({
      active: Boolean(app),
      haptic: (kind) => {
        if (kind === "light") app?.HapticFeedback?.impactOccurred("light");
        else app?.HapticFeedback?.notificationOccurred(kind);
      },
      close: () => app?.close(),
    }),
    [app],
  );

  const retry = useCallback(() => window.location.reload(), []);

  // Ochiq landing ("/") server tomonda chiziladi: aniqlash tugaguncha ham koʻrinib turadi (SEO va tez LCP).
  // Mini App ichida esa hozir "login" holatiga oʻtadi va Loading chiqadi.
  if (state === "detect" && onLanding) return <Context.Provider value={value}>{children}</Context.Provider>;
  if (state === "detect" || state === "login") return <Loading />;
  if (state === "failed") {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="space-y-4">
          <p>{t.errors.miniapp_login}</p>
          <button type="button" onClick={retry} className="btn bg-brand text-on-brand">
            {t.common.retry}
          </button>
        </div>
      </main>
    );
  }
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
