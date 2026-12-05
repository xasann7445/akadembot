"use client";

import type { SettingKey } from "@akadembot/shared";
import { SettingsForm } from "@/components/admin/settings-form";

const FIELDS: [SettingKey, string][] = [
  ["referral.inviterBonus", "Doʻst birinchi ish olganda (soʻm)"],
  ["referral.percent", "Doʻst toʻlovidan foiz (0–100)"],
  ["referral.months", "Foiz necha oy beriladi"],
];

export default function ReferralSettings() {
  return <SettingsForm title="Referal sozlamalari" fields={FIELDS} />;
}
