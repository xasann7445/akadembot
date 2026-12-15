import { describe, expect, it } from "vitest";
import { parseSms, toSom } from "../src/billing/sms-parse.js";

const income = (amount: number) => ({ kind: "income", amount });

describe("summa", () => {
  it.each([
    ["15 037.00", 15037],
    ["15 037", 15037],
    ["15,037", 15037],
    ["15.037", 15037],
    ["15037", 15037],
    ["15037.00", 15037],
    ["1 250 000,00", 1250000],
    ["15 037,00", 15037],
  ])("%s → %d", (raw, value) => expect(toSom(raw)).toBe(value));
  it("tiyinli summa rad etiladi", () => expect(toSom("15037.50")).toBeNull());
});

describe("kirim SMS (turli formatlar)", () => {
  it.each([
    ["Popolnenie: +15 037.00 UZS. Karta *1234. Balans: 1 234 567.00 UZS", 15037],
    ["Пополнение +15 037,00 сум karta *4321. Баланс: 250 000,00 сум", 15037],
    ["Postuplenie 15,037 UZS na kartu 8600 **** 1234. Dostupno: 99 999 UZS", 15037],
    ["Kirim: 15037 sum. Karta ****1234. 12.12.2026 14:35. Qoldiq: 500 000 sum", 15037],
    ["+15037 so'm hisobingizga tushdi. Balans 20 000 so'm", 15037],
    ["Hisob to'ldirildi: 15 037 UZS, 14:35 12.12.26. Balans: 115 037 UZS", 15037],
    ["Поступление: 15037.00 UZS. Остаток: 3 000 000.00 UZS", 15037],
    ["Perevod na kartu *1234: +15 037 UZS, otpravitel Ali. Balans: 40 000", 15037],
    ["Credit +15,037.00 UZS card *1234 Balance: 1,000,000.00 UZS", 15037],
    ["POPOLNENIE 15037.00 UZS  8600*1234", 15037],
    ["Kirim +99 UZS balans 100 000", 99],
  ])("%s", (text, amount) => expect(parseSms(text)).toEqual(income(amount)));

  it("balans summasi emas, kirim summasi olinadi (balans oldin kelsa ham)", () => {
    expect(parseSms("Balans: 5 000 000 UZS. Popolnenie: +15 037 UZS")).toEqual(income(15037));
  });
});

describe("chiqim va tushunarsiz", () => {
  it.each([
    "Spisanie: -15 037.00 UZS. Karta *1234. Balans: 1 000 UZS",
    "Pokupka 15 037 UZS UZUM MARKET. Karta *1234. Balans: 1 000 UZS",
    "Списание 15 037,00 сум. Оплата услуг",
    "Chiqim: 15 037 so'm. Xarid: Korzinka",
    "Oplata 15037 UZS karta *1234",
    "Perevod s karty -15 037 UZS",
  ])("chiqim: %s", (text) => expect(parseSms(text)).toEqual({ kind: "expense" }));

  it.each(["", "Salom, bu reklama xabari", "Kod: 482913. Hech kimga bermang", "Sizning kartangiz 8600 **** 1234 bloklandi"])(
    "tushunilmagan: %j",
    (text) => expect(parseSms(text)).toEqual({ kind: "unknown" }),
  );

  it("kirim soʻzi bor, lekin summa yoʻq → tushunilmagan", () => {
    expect(parseSms("Popolnenie karty *1234 proizvedeno")).toEqual({ kind: "unknown" });
  });
});
