/** Testlar dev bazasiga tegmaydi. */
export const ADMIN_URL = process.env.TEST_ADMIN_DATABASE_URL ?? "postgresql://akadem:akadem_local@localhost:5439/akadembot";
export const TEST_URL = ADMIN_URL.replace(/\/[^/?]+(\?|$)/, "/akadembot_test$1");
