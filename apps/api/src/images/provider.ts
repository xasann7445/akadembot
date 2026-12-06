import type { Env } from "../env.js";
import { pexelsImage } from "./pexels.js";
import { pixabayImage } from "./pixabay.js";

/** Tanlangan provayderdan rasm; kalit yoʻq, "none" yoki xato boʻlsa null (placeholder ishlatiladi). */
export async function stockImage(env: Env, query: string, pick: number, fetcher: typeof fetch = fetch): Promise<Buffer | null> {
  switch (env.IMAGE_PROVIDER) {
    case "pixabay":
      return env.PIXABAY_API_KEY ? pixabayImage(env.PIXABAY_API_KEY, query, pick, fetcher) : null;
    case "pexels":
      return env.PEXELS_API_KEY ? pexelsImage(env.PEXELS_API_KEY, query, pick, fetcher) : null;
    default:
      return null;
  }
}
