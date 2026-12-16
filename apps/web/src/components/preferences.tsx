"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { LOCALES, THEMES, type Locale, type Theme } from "@akadembot/shared";
import { dictionaries, type Dictionary } from "@/lib/i18n";

interface Preferences {
  locale: Locale;
  theme: Theme;
  isDark: boolean;
  t: Dictionary;
  setLocale: (locale: Locale) => void;
  setTheme: (theme: Theme) => void;
  /** Sahifa oʻz mavzusini majburlashi uchun (admin panel); null — foydalanuvchi tanlovi */
  overrideTheme: (theme: "light" | "dark" | null) => void;
}

const Context = createContext<Preferences | null>(null);

/** localStorage yopiq boʻlishi mumkin (masalan, maxfiy oyna). */
function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Saqlanmasa, tanlov faqat shu seansda qoladi.
  }
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("uz");
  const [theme, setThemeState] = useState<Theme>("system");
  const [isDark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  const [override, overrideTheme] = useState<"light" | "dark" | null>(null);

  useEffect(() => {
    setLocaleState(read("ab.locale", LOCALES, "uz"));
    setThemeState(read("ab.theme", THEMES, "system"));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const chosen = override ?? theme;
      const dark = chosen === "dark" || (chosen === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
      setDark(dark);
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme, override, ready]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    write("ab.locale", next);
    setLocaleState(next);
  }, []);
  const setTheme = useCallback((next: Theme) => {
    write("ab.theme", next);
    setThemeState(next);
  }, []);

  const value = useMemo(
    () => ({ locale, theme, isDark, t: dictionaries[locale], setLocale, setTheme, overrideTheme }),
    [locale, theme, isDark, setLocale, setTheme],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function usePreferences(): Preferences {
  const value = useContext(Context);
  if (!value) throw new Error("PreferencesProvider yoʻq");
  return value;
}
