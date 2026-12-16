import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { adminIds, DEV_USER_ID } from "./admin.js";
import type { SessionUser } from "./session.js";

/** Kichik adminga berilishi mumkin boʻlgan ruxsatlar. Qolgan hamma narsa faqat asosiy adminda. */
export const PERMISSIONS = ["templates", "payments", "stats", "announcements"] as const;
export type Permission = (typeof PERMISSIONS)[number];

export type Access = { telegramId: string; role: "owner" | "admin"; permissions: Permission[] };

const owner = (telegramId: string): Access => ({ telegramId, role: "owner", permissions: [...PERMISSIONS] });

export const can = (access: Access | null | undefined, permission: Permission) => Boolean(access && (access.role === "owner" || access.permissions.includes(permission)));

/**
 * Kim admin va nimaga ruxsati bor. Manba: AdminMember jadvali; OWNER_TELEGRAM_ID berilsa, ega doim oʻsha.
 * Jadval boʻsh boʻlsa bir marta env dagi eski roʻyxatdan toʻldiriladi: birinchi ID ega, qolganlari hamma ruxsatli admin.
 * Har safar bazadan oʻqiladi: ruxsat olib tashlansa keyingi soʻrovdayoq kuchga kiradi.
 */
export function createRoles(db: Db, env: Env) {
  async function rows() {
    let all = await db.adminMember.findMany();
    if (all.length === 0) {
      const ids = [...new Set([...(env.OWNER_TELEGRAM_ID ? [env.OWNER_TELEGRAM_ID] : []), ...adminIds(env)])];
      if (ids.length === 0) return all;
      await db.adminMember.createMany({
        data: ids.map((telegramId, i) => (i === 0 ? { telegramId, role: "OWNER" as const } : { telegramId, permissions: [...PERMISSIONS] })),
        skipDuplicates: true,
      });
      all = await db.adminMember.findMany();
    }
    return all;
  }

  function ownerIdOf(all: Awaited<ReturnType<typeof rows>>): string | null {
    return env.OWNER_TELEGRAM_ID ?? all.find((r) => r.role === "OWNER")?.telegramId ?? null;
  }

  async function list(): Promise<Access[]> {
    const all = await rows();
    const ownerId = ownerIdOf(all);
    const members = all
      .filter((r) => r.telegramId !== ownerId)
      .map((r): Access => ({ telegramId: r.telegramId, role: "admin", permissions: PERMISSIONS.filter((p) => r.permissions.includes(p)) }));
    return ownerId ? [owner(ownerId), ...members] : members;
  }

  async function of(telegramId: string | null | undefined): Promise<Access | null> {
    if (!telegramId) return null;
    const all = await list();
    // Ega sozlanmagan: faqat lokal ishlab chiqishda test foydalanuvchi ega.
    if (env.NODE_ENV === "development" && telegramId === DEV_USER_ID && !all.some((a) => a.role === "owner")) return owner(telegramId);
    return all.find((a) => a.telegramId === telegramId) ?? null;
  }

  return {
    list,
    of,
    ofUser: (user: Pick<SessionUser, "accounts">) => of(user.accounts.find((a) => a.provider === "TELEGRAM")?.providerUserId),
    ownerIds: async () => (await list()).filter((a) => a.role === "owner").map((a) => a.telegramId),
    idsWith: async (permission: Permission) => (await list()).filter((a) => can(a, permission)).map((a) => a.telegramId),
  };
}

export type Roles = ReturnType<typeof createRoles>;
