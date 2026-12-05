"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Upload } from "lucide-react";
import { usePreferences } from "./preferences";
import { Spinner } from "./ui";

/** Fayl tanlash: bosish, sudrab tashlash, ixtiyoriy ravishda Ctrl+V va kamera. */
export function Dropzone({
  accept,
  multiple,
  busy,
  disabled,
  paste,
  camera,
  hint,
  onFiles,
}: {
  accept?: string;
  multiple?: boolean;
  busy?: boolean;
  disabled?: boolean;
  paste?: boolean;
  camera?: boolean;
  hint?: string;
  onFiles: (files: File[]) => void;
}) {
  const { t } = usePreferences();
  const input = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const callback = useRef(onFiles);
  callback.current = onFiles;
  const blocked = busy || disabled;

  useEffect(() => {
    if (!paste || blocked) return;
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      callback.current(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [paste, blocked]);

  const take = (list: FileList | null) => {
    if (list?.length && !blocked) onFiles(Array.from(list));
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${over ? "border-brand bg-brand-soft" : "border-line"}`}
    >
      <Upload className="size-7 text-brand" aria-hidden="true" />
      <p className="text-sm text-muted">{hint ?? t.wizard.dropFiles}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={blocked} className="btn border border-line">
          {busy && <Spinner />}
          {busy ? t.wizard.uploading : t.wizard.chooseFiles}
        </button>
        {camera && (
          <button type="button" onClick={() => cameraInput.current?.click()} disabled={blocked} className="btn border border-line sm:hidden">
            <Camera className="size-4" aria-hidden="true" />
            {t.wizard.camera}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        data-testid="file-input"
        multiple={multiple}
        accept={accept}
        className="hidden"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      {camera && (
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            take(e.target.files);
            e.target.value = "";
          }}
        />
      )}
    </div>
  );
}
