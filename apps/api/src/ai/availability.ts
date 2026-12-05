import type { Env } from "../env.js";
import type { AiProvider } from "./types.js";

/**
 * Productionda mock bilan pullik ish bajarilmaydi. Tanlangan provayderning kaliti
 * boʻlmasa ham createProvider mock qaytaradi, shuning uchun bitta tekshiruv yetadi.
 */
export const generationAvailable = (env: Env, ai: AiProvider) => !(env.NODE_ENV === "production" && ai.id === "mock");
