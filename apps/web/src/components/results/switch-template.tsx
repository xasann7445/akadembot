"use client";

import { useState } from "react";
import { Palette } from "lucide-react";
import { api, errorCode } from "@/lib/api";
import type { JobDetailDto } from "@akadembot/shared";
import { usePreferences } from "../preferences";
import { Modal } from "../modal";
import { DeckTemplates } from "../wizard/choice-steps";

/**
 * «Shablonni almashtirish»: matn oʻzgarmaydi, AI chaqirilmaydi, pul yechilmaydi — server shu JSON ni yangi
 * shablonda qayta chizadi va .pptx ni yangilaydi (PDF keyin soʻralsa yangidan yasaladi).
 */
export function SwitchTemplate({ job, onDone }: { job: JobDetailDto; onDone: () => void }) {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = String(job.input.template ?? "");

  const choose = async (slug: string) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/jobs/${job.id}/template`, { method: "POST", body: { template: slug } });
      setOpen(false);
      onDone();
    } catch (e) {
      const code = errorCode(e);
      setError(code === "template_unavailable" ? t.tasks.switchUnavailable : code === "template_locked" ? t.tasks.lockedNote : t.tasks.switchFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn border border-line" onClick={() => (setError(null), setOpen(true))} data-testid="switch-template">
        <Palette className="size-4" aria-hidden="true" />
        {t.tasks.switchTemplate}
      </button>
      <Modal open={open} wide title={t.tasks.switchTitle} onClose={() => !busy && setOpen(false)}>
        <p className="mb-3 text-sm text-muted">{t.tasks.switchNote}</p>
        {error && (
          <p role="alert" className="mb-3 rounded-lg bg-accent/10 p-3 text-sm text-accent" data-testid="switch-error">
            {error}
          </p>
        )}
        {busy ? (
          <p role="status" className="py-10 text-center text-muted" data-testid="switch-busy">
            {t.tasks.switching}
          </p>
        ) : (
          <div className="max-h-[65vh] overflow-y-auto pr-1">
            <DeckTemplates value={current} hide={current} random={false} onChange={(slug) => void choose(slug)} />
          </div>
        )}
      </Modal>
    </>
  );
}
