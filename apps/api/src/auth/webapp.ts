import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import { signInWith } from "./accounts.js";
import { startSession } from "./session.js";

/** initData shuncha vaqtdan eski boʻlsa qabul qilinmaydi. */
export const INIT_DATA_MAX_AGE_S = 24 * 60 * 60;

export interface WebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

/**
 * Telegram Mini App initData imzosini tekshiradi:
 * secret = HMAC_SHA256("WebAppData", BOT_TOKEN), hash = HMAC_SHA256(secret, "kalit=qiymat\n..." (hash siz, tartiblangan)).
 * Muvaffaqiyatsiz boʻlsa null.
 */
export function verifyInitData(initData: unknown, botToken: string, now = Date.now()): { user: WebAppUser; startParam?: string } | null {
  if (typeof initData !== "string" || !initData || initData.length > 4096) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[a-f0-9]{64}$/.test(hash)) return null;
  params.delete("hash");
  const check = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(check).digest();
  const given = Buffer.from(hash, "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const authDate = Number(params.get("auth_date"));
  const age = now / 1000 - authDate;
  if (!Number.isFinite(authDate) || age > INIT_DATA_MAX_AGE_S || age < -300) return null;

  try {
    const user = JSON.parse(params.get("user") ?? "") as WebAppUser;
    if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) return null;
    return { user, startParam: params.get("start_param") ?? undefined };
  } catch {
    return null;
  }
}

/** Mini App: initData imzosi toʻgʻri boʻlsa foydalanuvchi topiladi yoki yaratiladi va sessiya tokeni qaytadi. */
export async function webAppLogin(db: Db, env: Env, req: Request, res: Response, initData: unknown): Promise<{ token: string }> {
  if (!env.TELEGRAM_BOT_TOKEN) throw new HttpError(503, "telegram_not_configured");
  const verified = verifyInitData(initData, env.TELEGRAM_BOT_TOKEN);
  if (!verified) throw new HttpError(401, "unauthorized");
  const { user } = verified;
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username || "Telegram";
  const userId = await signInWith(
    db,
    { provider: "TELEGRAM", providerUserId: String(user.id), name, username: user.username, avatarUrl: user.photo_url },
  );
  const token = await startSession(db, env, req, res, userId);
  return { token };
}
