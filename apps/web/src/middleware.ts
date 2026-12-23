import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "ab_session";

/**
 * 1) Bitta manzil: www → www'siz, http → https (301 oʻrniga 308: usul saqlanadi, qidiruv tizimlari ikkalasini ham tushunadi).
 * 2) "/" — kirgan foydalanuvchiga ilova bosh sahifasi (/home), mehmon va qidiruv botiga ochiq landing.
 *    Mini App cookie ishlatmaydi: u "/" da klientning oʻzida ilovaga oʻtadi (components/root-home.tsx).
 */
export function middleware(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0]!.trim();
  const proto = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0]!.trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

  if (host && !local) {
    const bare = host.replace(/^www\./i, "");
    if (bare !== host || proto === "http") {
      return NextResponse.redirect(`https://${bare}${req.nextUrl.pathname}${req.nextUrl.search}`, 308);
    }
  }

  if (req.nextUrl.pathname === "/" && req.cookies.has(SESSION_COOKIE)) {
    return NextResponse.rewrite(new URL("/home", req.url));
  }
  return NextResponse.next();
}

export const config = {
  // API, statik fayllar va nuqtali yoʻllar (favicon, sitemap.xml, robots.txt) tegilmaydi.
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
