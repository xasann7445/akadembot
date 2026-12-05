"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import type { JobDetailDto } from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { usePreferences } from "../preferences";
import { ErrorNote, Spinner } from "../ui";

/** Faqat serverda LibreOffice boʻlsa va PDF hali yoʻq boʻlsa koʻrinadi. */
export function PdfButton({ job, onDone }: { job: JobDetailDto; onDone: () => void }) {
  const { t } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!job.pdfAvailable || job.files.some((f) => f.kind === "PDF")) return null;

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/jobs/${job.id}/pdf`, { method: "POST" });
      onDone();
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => void make()} disabled={busy} className="btn border border-line">
        {busy ? <Spinner /> : <FileDown className="size-4" aria-hidden="true" />}
        {busy ? t.tasks.pdfBusy : t.tasks.pdf}
      </button>
      <ErrorNote code={error} />
    </>
  );
}
