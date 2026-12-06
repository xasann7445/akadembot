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
  const [over, setOver] = useState(false);
  const [webview, setWebview] = useState(false);
  const [externalUrl, setExternalUrl] = useState("");
  useEffect(() => {
    // Telegram ichki brauzeri: fayl tanlash baʼzan ochilmaydi.
    const inTelegram = /Telegram/i.test(navigator.userAgent) || "TelegramWebviewProxy" in window || "TelegramWebview" in window;
    setWebview(inTelegram);
    const url = new URL(window.location.href);
    // Androidda intent havola odatiy brauzerni ochadi; boshqa tizimlarda oddiy havola.
    setExternalUrl(/Android/i.test(navigator.userAgent) ? `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.replace(":", "")};end` : url.href);
  }, []);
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
        {/* Input vizual yashirin (opacity-0), display:none emas: baʼzi mobil webviewlarda u ishlamaydi. */}
        <label className={`btn relative cursor-pointer overflow-hidden border border-line ${blocked ? "pointer-events-none opacity-60" : ""}`}>
          {busy && <Spinner />}
          {busy ? t.wizard.uploading : camera ? t.wizard.gallery : t.wizard.chooseFiles}
          <input
            type="file"
            data-testid="file-input"
            multiple={multiple}
            accept={accept}
            disabled={blocked}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            onChange={(e) => {
              take(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        {camera && (
          <label className={`btn relative cursor-pointer overflow-hidden border border-line ${blocked ? "pointer-events-none opacity-60" : ""}`}>
            <Camera className="size-4" aria-hidden="true" />
            {t.wizard.camera}
            <input
              type="file"
              data-testid="camera-input"
              accept="image/*"
              capture="environment"
              disabled={blocked}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              onChange={(e) => {
                take(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      {webview && (
        <p className="text-xs text-muted" data-testid="webview-note">
          {t.wizard.externalNote}.{" "}
          <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
            {t.wizard.openExternal}
          </a>
        </p>
      )}
    </div>
  );
}
