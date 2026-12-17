"use client";

import type { ServiceCategory } from "@akadembot/shared";
import { usePreferences } from "@/components/preferences";
import { ServiceGrid } from "@/components/services";

const CATEGORIES: ServiceCategory[] = ["presentations", "documents", "tests"];

export default function CreatePage() {
  const { t } = usePreferences();
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{t.ux.createTitle}</h1>
        <p className="text-base text-muted">{t.ux.createText}</p>
      </header>
      {CATEGORIES.map((category) => (
        <section key={category} className="space-y-2">
          <h2 className="text-base font-semibold text-muted">{t.categories[category]}</h2>
          <ServiceGrid category={category} />
        </section>
      ))}
    </div>
  );
}
