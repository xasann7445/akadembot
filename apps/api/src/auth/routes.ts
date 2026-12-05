import { randomBytes } from "node:crypto";
import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import type { PublicConfigDto } from "@akadembot/shared";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { getSetting } from "../lib/settings.js";
import { signInWith } from "./accounts.js";
import { telegramPayload, verifyTelegramAuth } from "./telegram.js";
import { cookieOptions, endSession, requireAuth, startSession } from "./session.js";

const STATE_COOKIE = "ab_oauth_state";

/** ?ref= havolasidan brauzer saqlagan taklif qiluvchi. */
export const referrerFrom = (req: { cookies?: Record<string, unknown> }) => {
  const value = req.cookies?.ab_ref;
  return typeof value === "string" && /^[a-z0-9]{10,40}$/i.test(value) ? value : undefined;
};

export function authRoutes(db: Db, env: Env) {
  const router = Router();
  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const googleClient = () =>
    new OAuth2Client({
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: `${env.WEB_URL}/api/auth/google/callback`,
    });

  router.get("/config", async (_req, res) => {
    const config: PublicConfigDto = {
      telegramBotUsername: env.TELEGRAM_BOT_TOKEN ? (env.TELEGRAM_BOT_USERNAME ?? null) : null,
      googleEnabled,
      devLogin: env.NODE_ENV === "development",
      signupBonus: await getSetting(db, "signup.bonus"),
      supportUrl: env.SUPPORT_TELEGRAM_URL ?? null,
    };
    res.json(config);
  });

  // Kirgan foydalanuvchi uchun bu soʻrov hisobni bogʻlaydi.
  router.post("/telegram", async (req, res) => {
    if (!env.TELEGRAM_BOT_TOKEN) throw new HttpError(503, "telegram_not_configured");
    const parsed = telegramPayload.safeParse(req.body);
    if (!parsed.success || !verifyTelegramAuth(req.body, env.TELEGRAM_BOT_TOKEN)) {
      throw new HttpError(401, "invalid_signature");
    }
    const data = parsed.data;
    const userId = await signInWith(
      db,
      {
        provider: "TELEGRAM",
        providerUserId: data.id,
        name: [data.first_name, data.last_name].filter(Boolean).join(" "),
        username: data.username,
        avatarUrl: data.photo_url,
      },
      req.user?.id,
      referrerFrom(req),
    );
    if (!req.user) await startSession(db, env, req, res, userId);
    res.json({ ok: true });
  });

  router.get("/google", (_req, res) => {
    if (!googleEnabled) throw new HttpError(503, "google_not_configured");
    const state = randomBytes(24).toString("base64url");
    res.cookie(STATE_COOKIE, state, { ...cookieOptions(env), maxAge: 10 * 60 * 1000 });
    res.redirect(googleClient().generateAuthUrl({ scope: ["openid", "email", "profile"], state }));
  });

  router.get("/google/callback", async (req, res) => {
    const { code, state } = req.query;
    const expected: unknown = req.cookies?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, cookieOptions(env));
    const back = req.user ? "/profile" : "/login";
    if (!googleEnabled || typeof code !== "string" || !expected || state !== expected) {
      return res.redirect(`${env.WEB_URL}${back}?error=google_failed`);
    }

    try {
      const client = googleClient();
      const { tokens } = await client.getToken(code);
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token!,
        audience: env.GOOGLE_CLIENT_ID,
      });
      const profile = ticket.getPayload()!;
      const userId = await signInWith(
        db,
        {
          provider: "GOOGLE",
          providerUserId: profile.sub,
          name: profile.name ?? profile.email ?? "Foydalanuvchi",
          email: profile.email,
          avatarUrl: profile.picture,
        },
        req.user?.id,
        referrerFrom(req),
      );
      if (!req.user) await startSession(db, env, req, res, userId);
      res.redirect(`${env.WEB_URL}${req.user ? "/profile" : "/"}`);
    } catch (error) {
      const code = error instanceof HttpError ? error.code : "google_failed";
      if (!(error instanceof HttpError)) console.error("Google OAuth:", (error as Error).message);
      res.redirect(`${env.WEB_URL}${back}?error=${code}`);
    }
  });

  router.post("/logout", async (req, res) => {
    await endSession(db, env, req, res);
    res.json({ ok: true });
  });

  router.post("/logout-all", requireAuth, async (req, res) => {
    await db.session.deleteMany({ where: { userId: req.user!.id } });
    await endSession(db, env, req, res);
    res.json({ ok: true });
  });

  return router;
}
