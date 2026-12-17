"use client";

import { useEffect, useState } from "react";
import { FileDown, Gift, MousePointerClick, PenLine } from "lucide-react";
import { useAuth } from "./auth";
import { Modal } from "./modal";
import { usePreferences } from "./preferences";

const KEY = "ab.onboarded";

/** Yangi foydalanuvchiga 3–4 qadamli qisqa tanishtiruv: bir marta, oʻtkazib yuborsa boʻladi. */
export function Onboarding() {
  const { t } = usePreferences();
  const { me } = useAuth();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(KEY) === "1";
    } catch {
      // localStorage yopiq boʻlishi mumkin (maxfiy oyna)
    }
    // Avtomatlashtirilgan testlarda (webdriver) oʻzi chiqmaydi; ?tanishuv=1 bilan majburan ochiladi.
    const forced = new URLSearchParams(window.location.search).has("tanishuv");
    if (forced || (!seen && !navigator.webdriver)) setOpen(true);
  }, []);

  const close = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // localStorage yopiq boʻlishi mumkin (maxfiy oyna)
    }
    setOpen(false);
  };

  const steps = [
    { icon: MousePointerClick, ...t.ux.tour[0] },
    { icon: PenLine, ...t.ux.tour[1] },
    { icon: FileDown, ...t.ux.tour[2] },
    ...(me.freeJobAvailable ? [{ icon: Gift, ...t.ux.tour[3] }] : []),
  ];
  const current = steps[Math.min(step, steps.length - 1)]!;
  const last = step >= steps.length - 1;
  const Icon = current.icon;

  return (
    <Modal open={open} title={t.ux.tourTitle} onClose={close}>
      <div data-testid="onboarding" className="space-y-4 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Icon className="size-8" aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold text-muted">
          {step + 1}/{steps.length}
        </p>
        <h2 className="text-xl font-bold">{current.title}</h2>
        <p className="text-base text-muted">{current.text}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          {last ? <span /> : (
            <button type="button" onClick={close} className="btn border border-line text-muted">
              {t.ux.tourSkip}
            </button>
          )}
          <button type="button" onClick={() => (last ? close() : setStep(step + 1))} className="btn bg-brand text-on-brand hover:bg-brand-strong">
            {last ? t.ux.start : t.ux.tourNext}
          </button>
        </div>
      </div>
    </Modal>
  );
}
