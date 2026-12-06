"use client";

import type { SettingKey } from "@akadembot/shared";
import { SettingsForm } from "@/components/admin/settings-form";

const FIELDS: [SettingKey, string][] = [
  ["price.presentation.standard", "Taqdimot: Standart (soʻm)"],
  ["price.presentation.premium", "Taqdimot: Premium (soʻm, faqat asosiy balansdan)"],
  ["price.essay.base", "Insho: asosiy narx"],
  ["price.essay.baseWords", "Insho: asosiy narxga kiradigan soʻz"],
  ["price.essay.stepWords", "Insho: qoʻshimcha qadam (soʻz)"],
  ["price.essay.stepPrice", "Insho: har qadam narxi"],
  ["price.referat.base", "Referat / mustaqil ish: asosiy narx"],
  ["price.referat.basePages", "Asosiy narxga kiradigan bet"],
  ["price.referat.pagePrice", "Har qoʻshimcha bet"],
  ["price.summary.short", "Konspekt: qisqa (soʻm)"],
  ["price.summary.medium", "Konspekt: oʻrtacha (soʻm)"],
  ["price.summary.detailed", "Konspekt: batafsil (soʻm)"],
  ["signup.bonus", "Yangi foydalanuvchi bonusi"],
  ["fx.usdUzs", "1 USD kursi (AI xarajati uchun)"],
];

export default function Prices() {
  return <SettingsForm title="Narxlar" fields={FIELDS} />;
}
