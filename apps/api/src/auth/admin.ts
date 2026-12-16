import type { NextFunction, Request, Response } from "express";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import { can, type Access, type Permission, type Roles } from "./roles.js";

declare module "express-serve-static-core" {
  interface Request {
    /** Admin boʻlsa roli va ruxsatlari, aks holda null */
    admin?: Access | null;
  }
}

/** Test kirish foydalanuvchisining Telegram oʻrnidagi ID si. */
export const DEV_USER_ID = "dev-user";

/** env dagi eski admin roʻyxati. Faqat AdminMember jadvalini birinchi marta toʻldirish uchun (roles.ts). */
export function adminIds(env: Env): string[] {
  const raw = env.ADMIN_TELEGRAM_IDS ?? env.ADMIN_TELEGRAM_ID ?? "";
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

/** Sessiyadagi foydalanuvchining admin rolini req.admin ga yozadi. loadSession dan keyin ulanadi. */
export function loadAdmin(roles: Roles) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    req.admin = req.user ? await roles.ofUser(req.user) : null;
    next();
  };
}

/**
 * /api/admin/<boʻlim> uchun kerakli ruxsat. Bu roʻyxatda YOʻQ har qanday yoʻl faqat asosiy adminga ochiq,
 * shuning uchun yangi endpoint unutilib qolsa ham kichik adminga ochilib ketmaydi.
 */
const SECTIONS: Record<string, Permission | "any"> = {
  stats: "stats",
  topups: "payments",
  payments: "payments",
  templates: "templates",
  announcements: "announcements",
  events: "any",
};

/** "/api/admin" ga ulanadi: har bir admin endpointi shu yerdan oʻtadi. */
export function adminGuard() {
  return (req: Request, _res: Response, next: NextFunction) => {
    const access = req.admin;
    const section = req.path.split("/")[1]?.toLowerCase() ?? "";
    const needed = Object.hasOwn(SECTIONS, section) ? SECTIONS[section] : undefined;
    const allowed = Boolean(access) && (access!.role === "owner" || needed === "any" || (needed !== undefined && can(access, needed)));
    if (!allowed) {
      // Yuklanayotgan fayl oʻqib tashlanadi, aks holda ulanish uzilib qoladi.
      req.resume();
      throw new HttpError(req.user ? 403 : 401, req.user ? "forbidden" : "unauthorized");
    }
    next();
  };
}
