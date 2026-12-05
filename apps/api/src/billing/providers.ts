import type { PaymentProviderId } from "@prisma/client";
import type { Env } from "../env.js";

/**
 * Onlayn toʻlov tizimlari (Click, Payme) uchun shartnoma. Hozircha
 * implementatsiya yoʻq: faqat karta orqali, qoʻlda tasdiqlanadigan toʻlov ishlaydi.
 *
 * Yangi provayder qoʻshish:
 *   1. shu interfeysni amalga oshiring va PAYMENT_PROVIDERS ga qoʻshing;
 *   2. handleCallback imzoni tekshirsin va TopUpRequest.id ni qaytarsin;
 *   3. "paid" boʻlsa approveTopUp() chaqiriladi (u idempotent).
 */
export interface PaymentProvider {
  id: Exclude<PaymentProviderId, "MANUAL_CARD">;
  /** Kalitlar sozlanganmi */
  available(env: Env): boolean;
  createPayment(input: { topUpId: string; amount: number; returnUrl: string }): Promise<{ redirectUrl: string }>;
  handleCallback(input: { body: unknown; headers: Record<string, string | undefined> }): Promise<{
    topUpId: string;
    externalId: string;
    status: "paid" | "failed";
  }>;
}

export const PAYMENT_PROVIDERS: PaymentProvider[] = [];
