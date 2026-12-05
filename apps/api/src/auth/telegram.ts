import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const telegramPayload = z.object({
  id: z.coerce.string().regex(/^\d+$/),
  first_name: z.string(),
  last_name: z.string().optional(),
  username: z.string().optional(),
  photo_url: z.string().optional(),
  auth_date: z.coerce.number().int(),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
});

const MAX_AGE_SECONDS = 24 * 60 * 60;

/**
 * Telegram Login Widget imzosini tekshiradi.
 * https://core.telegram.org/widgets/login#checking-authorization
 * Imzo widget yuborgan barcha maydonlar ustidan hisoblanadi, shuning uchun
 * xom obyekt beriladi.
 */
export function verifyTelegramAuth(
  raw: Record<string, unknown>,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const { hash, ...fields } = raw;
  if (typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) return false;

  const checkString = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${String(fields[k])}`)
    .join("\n");
  const secret = createHash("sha256").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(checkString).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) return false;

  const age = nowSeconds - Number(fields.auth_date);
  return age >= -60 && age <= MAX_AGE_SECONDS;
}
