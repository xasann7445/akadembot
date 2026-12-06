"use client";

import { useRef, useState } from "react";
import { FileText, X } from "lucide-react";
import type { FileRef, WizardStep } from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { Dropzone } from "../dropzone";
import { usePreferences } from "../preferences";
import { ErrorNote } from "../ui";

const DOCUMENT_ACCEPT =
  ".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Mobil brauzerlar uchun sodda accept: kengaytma va MIME turi birga. */
const acceptFor = (accept?: string[]) => (accept?.length ? DOCUMENT_ACCEPT : undefined);

export function FileStep({ step, value, onChange }: { step: WizardStep; value: FileRef[]; onChange: (value: FileRef[]) => void }) {
  const { t } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(value);
  latest.current = value;
  const max = step.maxFiles ?? 1;

  const add = async (files: File[]) => {
    setError(null);
    setBusy(true);
    let current = latest.current;
    try {
      for (const file of files.slice(0, max - current.length)) {
        if (file.size > (step.maxSizeMb ?? 20) * 1024 * 1024) {
          setError("file_too_large");
          continue;
        }
        const form = new FormData();
        form.append("file", file);
        const uploaded = await api<FileRef>("/uploads/source", { method: "POST", form });
        // Matnsiz (skaner) fayl bu qadamda qabul qilinmaydi.
        if (step.rejectWarnings && uploaded.warning) {
          setError(uploaded.warning);
          continue;
        }
        current = [...current, uploaded];
        onChange(current);
      }
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <Dropzone accept={acceptFor(step.accept)} multiple={max > 1} busy={busy} disabled={value.length >= max} onFiles={(f) => void add(f)} />
      <ErrorNote code={error} />
      <ul className="space-y-2">
        {value.map((file) => (
          <li key={file.id} className="card flex items-start gap-3 p-3">
            <FileText className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-medium">{file.name}</span>
              {file.warning && (
                <span className="block text-sm text-accent">{file.warning === "scanned_pdf" ? t.wizard.scanned : t.wizard.emptySource}</span>
              )}
            </span>
            <button type="button" aria-label={`${t.wizard.remove}: ${file.name}`} onClick={() => onChange(value.filter((f) => f.id !== file.id))} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-surface-2">
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
