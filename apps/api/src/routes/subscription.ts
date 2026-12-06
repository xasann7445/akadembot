import { Router } from "express";
import { isAdmin } from "../auth/admin.js";
import { requireAuth } from "../auth/session.js";
import type { Env } from "../env.js";
import type { Subscriptions } from "../subscription/index.js";

/** Sayt va Mini App obuna holatini shu yerdan oʻqiydi ("Tekshirish" tugmasi keshsiz). */
export function subscriptionRoutes(env: Env, subs: Subscriptions | null) {
  const router = Router();
  const answer = async (req: Express.Request & { user?: Parameters<typeof isAdmin>[0] }, fresh: boolean) => {
    const user = req.user!;
    if (!subs || isAdmin(user, env)) return { required: false, needsTelegram: false, channels: [] };
    const state = await subs.state(user, { fresh });
    return { required: state.active && (state.needsTelegram || state.missing.length > 0), needsTelegram: state.needsTelegram, channels: state.missing };
  };
  router.get("/subscription", requireAuth, async (req, res) => {
    res.json(await answer(req, false));
  });
  router.post("/subscription/check", requireAuth, async (req, res) => {
    res.json(await answer(req, true));
  });
  return router;
}
