import { Router, type Request } from "express";
import { requireAuth } from "../auth/session.js";
import type { Subscriptions } from "../subscription/index.js";

/** Sayt va Mini App obuna holatini shu yerdan oʻqiydi ("Tekshirish" tugmasi keshsiz). */
export function subscriptionRoutes(subs: Subscriptions | null) {
  const router = Router();
  const answer = async (req: Request, fresh: boolean) => {
    const user = req.user!;
    if (!subs || req.admin) return { required: false, needsTelegram: false, channels: [] };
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
