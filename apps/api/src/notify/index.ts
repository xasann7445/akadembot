import type { Prisma, PrismaClient } from "@prisma/client";
import { formatSom, type Locale } from "@akadembot/shared";

type Client = PrismaClient | Prisma.TransactionClient;

type Template = Record<Locale, [title: string, body: string]>;

const TEMPLATES = {
  jobDone: {
    uz: ["Ish tayyor", "«{title}» tayyor. Yuklab olishingiz mumkin."],
    ru: ["Работа готова", "«{title}» готова. Можно скачать."],
    en: ["Your work is ready", "“{title}” is ready to download."],
  },
  jobFailed: {
    uz: ["Ish tayyorlanmadi", "«{title}» tayyorlashda xato boʻldi. {amount} soʻm balansingizga qaytarildi."],
    ru: ["Не удалось подготовить", "При подготовке «{title}» произошла ошибка. {amount} сум возвращены на баланс."],
    en: ["Generation failed", "Something went wrong with “{title}”. {amount} soʻm were returned to your balance."],
  },
  jobFailedFree: {
    uz: ["Ish tayyorlanmadi", "«{title}» tayyorlashda xato boʻldi. Birinchi ish bepul huquqingiz saqlab qolindi, qayta urinib koʻring."],
    ru: ["Не удалось подготовить", "При подготовке «{title}» произошла ошибка. Право на бесплатную первую работу сохранено, попробуйте ещё раз."],
    en: ["Generation failed", "Something went wrong with “{title}”. Your free first work is still available, please try again."],
  },
  jobRefunded: {
    uz: ["Pul qaytarildi", "«{title}» uchun {amount} soʻm balansingizga qaytarildi."],
    ru: ["Средства возвращены", "За «{title}» возвращено {amount} сум."],
    en: ["Refund issued", "{amount} soʻm were refunded for “{title}”."],
  },
  topUpApproved: {
    uz: ["Balans toʻldirildi", "{amount} soʻm asosiy balansingizga tushdi."],
    ru: ["Баланс пополнен", "{amount} сум зачислены на основной баланс."],
    en: ["Balance topped up", "{amount} soʻm were added to your paid balance."],
  },
  topUpRejected: {
    uz: ["Toʻlov rad etildi", "{amount} soʻmlik soʻrov rad etildi. Sabab: {reason}"],
    ru: ["Платёж отклонён", "Заявка на {amount} сум отклонена. Причина: {reason}"],
    en: ["Payment rejected", "Your {amount} soʻm request was rejected. Reason: {reason}"],
  },
  balanceAdded: {
    uz: ["Balans toʻldirildi", "Balansingizga {amount} soʻm qoʻshildi. Sabab: {reason}"],
    ru: ["Баланс пополнен", "На ваш баланс добавлено {amount} сум. Причина: {reason}"],
    en: ["Balance increased", "{amount} soʻm were added to your balance. Reason: {reason}"],
  },
  balanceDeducted: {
    uz: ["Balansdan ayirildi", "Balansingizdan {amount} soʻm ayirildi. Sabab: {reason}"],
    ru: ["Списание с баланса", "С вашего баланса списано {amount} сум. Причина: {reason}"],
    en: ["Balance decreased", "{amount} soʻm were deducted from your balance. Reason: {reason}"],
  },
  referralFirstJob: {
    uz: ["Referal bonusi", "Doʻstingiz birinchi ishini oldi. Sizga {amount} soʻm bonus!"],
    ru: ["Реферальный бонус", "Ваш друг получил первую работу. Вам {amount} сум бонуса!"],
    en: ["Referral bonus", "Your friend received their first work. You got a {amount} soʻm bonus!"],
  },
  referralPercent: {
    uz: ["Referal daromadi", "Doʻstingiz balansini toʻldirdi. Sizga {amount} soʻm bonus!"],
    ru: ["Реферальный доход", "Ваш друг пополнил баланс. Вам {amount} сум бонуса!"],
    en: ["Referral income", "Your friend topped up. You got a {amount} soʻm bonus!"],
  },
  promoApplied: {
    uz: ["Promokod bonusi", "Toʻlovingizga {amount} soʻm bonus qoʻshildi."],
    ru: ["Бонус по промокоду", "К вашему платежу добавлено {amount} сум бонуса."],
    en: ["Promo bonus", "A {amount} soʻm bonus was added to your payment."],
  },
  supportReply: {
    uz: ["Yordam xizmati javob berdi", "{body}"],
    ru: ["Ответ поддержки", "{body}"],
    en: ["Support replied", "{body}"],
  },
} satisfies Record<string, Template>;

export type NotificationKind = keyof typeof TEMPLATES;

export function renderNotification(kind: NotificationKind, locale: Locale, vars: Record<string, string | number>) {
  const [title, body] = TEMPLATES[kind][locale];
  const fill = (s: string) =>
    s.replace(/\{(\w+)\}/g, (_, key: string) => {
      const value = vars[key];
      return typeof value === "number" ? formatSom(value) : (value ?? "");
    });
  return { title: fill(title), body: fill(body) };
}

/** Bildirishnoma foydalanuvchining oʻz tilida yoziladi. */
export async function notify(
  db: Client,
  userId: string,
  kind: NotificationKind,
  vars: Record<string, string | number>,
  link?: string,
) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { locale: true } });
  if (!user) return;
  await db.notification.create({ data: { userId, link, ...renderNotification(kind, user.locale, vars) } });
}
