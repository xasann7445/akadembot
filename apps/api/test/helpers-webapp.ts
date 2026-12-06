import { createHmac } from "node:crypto";

/** Telegram Mini App initData: imzo botToken bilan, haqiqiy Telegram usulida. */
export function signInitData(
  botToken: string,
  user: { id: number; first_name?: string; last_name?: string; username?: string },
  options: { authDate?: number; tamper?: boolean; extra?: Record<string, string> } = {},
): string {
  const params: Record<string, string> = {
    auth_date: String(options.authDate ?? Math.floor(Date.now() / 1000)),
    query_id: "AAH-test",
    user: JSON.stringify(user),
    ...options.extra,
  };
  const check = Object.entries(params)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  const query = new URLSearchParams({ ...params, hash });
  if (options.tamper) query.set("user", JSON.stringify({ ...user, id: user.id + 1 }));
  return query.toString();
}
