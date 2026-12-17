/**
 * Telegram startapp parametri (t.me/bot/app?startapp=referal) → ilova ichidagi sahifa.
 * Yangi havola kerak boʻlsa, shu roʻyxatga bir qator qoʻshish yetarli.
 */
export const START_ROUTES: Record<string, string> = {
  referal: "/referal",
  balans: "/balance",
  fayllar: "/tasks",
  yaratish: "/create",
  profil: "/profile",
};

/** Notoʻgʻri yoki nomaʼlum qiymat uchun null (ilova oddiy bosh sahifani ochadi). */
export function routeForStartParam(param: string | null | undefined): string | null {
  const key = (param ?? "").trim().toLowerCase();
  return Object.hasOwn(START_ROUTES, key) ? START_ROUTES[key]! : null;
}

/** WebApp.initDataUnsafe.start_param, boʻlmasa havoladagi tgWebAppStartParam (hash yoki query). */
export function readStartParam(unsafe?: { start_param?: string } | null): string | null {
  if (unsafe?.start_param) return unsafe.start_param;
  if (typeof window === "undefined") return null;
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const search = new URLSearchParams(window.location.search);
  return hash.get("tgWebAppStartParam") ?? search.get("tgWebAppStartParam");
}
