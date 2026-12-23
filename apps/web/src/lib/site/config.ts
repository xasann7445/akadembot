/** Ochiq sayt (SEO) sozlamalari. Domen almashganda faqat SITE_URL oʻzgaradi (Railway oʻzgaruvchisi, BUILD paytida o'qiladi). */
export const SITE_URL = (process.env.SITE_URL || "https://akadembotweb-production.up.railway.app").replace(/\/+$/, "");
export const SITE_NAME = "AkademBot";
export const BOT_USERNAME = "OsonDarssBot";
export const BOT_URL = `https://t.me/${BOT_USERNAME}`;
/** Saytga kirish (ilova) manzili: kirmagan boʻlsa AuthProvider /login ga yuboradi. */
export const APP_URL = "/home";
