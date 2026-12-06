"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Locale, MeDto, Theme } from "@akadembot/shared";
import { api, ApiError } from "@/lib/api";
import { getWebApp, setBearer } from "@/lib/telegram";
import { usePreferences } from "./preferences";
import { LoadError, Loading } from "./ui";

interface Auth {
  me: MeDto;
  /** Balans yoki bildirishnomalar oʻzgarganda qayta oʻqish */
  refresh: () => Promise<void>;
  logout: (everywhere?: boolean) => Promise<void>;
  saveLocale: (locale: Locale) => void;
  saveTheme: (theme: Theme) => void;
}

const Context = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { setLocale, setTheme } = usePreferences();
  const [me, setMe] = useState<MeDto | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const user = await api<MeDto>("/me");
      setMe(user);
      setLocale(user.locale);
      setTheme(user.theme);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        // Mini App: sessiya eskirgan boʻlsa initData bilan qaytadan kiriladi
        if (getWebApp()) {
          setBearer(null);
          window.location.reload();
        } else router.replace("/login");
      } else setFailed(true);
    }
  }, [router, setLocale, setTheme]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    try {
      setMe(await api<MeDto>("/me"));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) router.replace("/login");
    }
  }, [router]);

  // Balans va oʻqilmaganlar soni sahifa almashganda va har daqiqada yangilanadi.
  const pathname = usePathname();
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 60_000);
    return () => clearInterval(timer);
  }, [pathname, refresh]);

  const save = useCallback((body: { locale?: Locale; theme?: Theme }) => {
    setMe((current) => (current ? { ...current, ...body } : current));
    // Saqlanmasa ham tanlov shu qurilmada ishlayveradi.
    api("/me", { method: "PATCH", body }).catch(() => {});
  }, []);

  if (failed) return <LoadError onRetry={load} />;
  if (!me) return <Loading />;

  const value: Auth = {
    me,
    refresh,
    logout: async (everywhere) => {
      await api(everywhere ? "/auth/logout-all" : "/auth/logout", { method: "POST" });
      router.replace("/login");
    },
    saveLocale: (locale) => {
      setLocale(locale);
      save({ locale });
    },
    saveTheme: (theme) => {
      setTheme(theme);
      save({ theme });
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth(): Auth {
  const value = useContext(Context);
  if (!value) throw new Error("AuthProvider yoʻq");
  return value;
}
