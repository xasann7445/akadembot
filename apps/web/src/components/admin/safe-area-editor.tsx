"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { MIN_SAFE, dragSafe, type SafeArea, type SafeHandle } from "@akadembot/shared";

const HANDLES: { h: Exclude<SafeHandle, "move">; style: React.CSSProperties; cursor: string; label: string }[] = [
  { h: "nw", style: { left: 0, top: 0 }, cursor: "nwse-resize", label: "Chap yuqori burchak" },
  { h: "n", style: { left: "50%", top: 0 }, cursor: "ns-resize", label: "Yuqori tomon" },
  { h: "ne", style: { left: "100%", top: 0 }, cursor: "nesw-resize", label: "Oʻng yuqori burchak" },
  { h: "e", style: { left: "100%", top: "50%" }, cursor: "ew-resize", label: "Oʻng tomon" },
  { h: "se", style: { left: "100%", top: "100%" }, cursor: "nwse-resize", label: "Oʻng pastki burchak" },
  { h: "s", style: { left: "50%", top: "100%" }, cursor: "ns-resize", label: "Pastki tomon" },
  { h: "sw", style: { left: 0, top: "100%" }, cursor: "nesw-resize", label: "Chap pastki burchak" },
  { h: "w", style: { left: 0, top: "50%" }, cursor: "ew-resize", label: "Chap tomon" },
];

/**
 * Slayd ustida xavfsiz hudud ramkasi: ichidan ushlab surish, 4 burchak va 4 tomondagi tutqichlardan oʻlchamini oʻzgartirish.
 * Pointer Events: sichqoncha, sensorli ekran va qalam bir xil ishlaydi. Klaviatura: strelkalar suradi, Shift+strelka oʻlchamni oʻzgartiradi.
 * Ramka slayddan chiqmaydi va MIN_SAFE dan kichrayamaydi (`dragSafe`).
 */
export function SafeAreaEditor({ area, onChange, onCommit, children, label }: { area: SafeArea; onChange: (a: SafeArea) => void; onCommit?: () => void; children: ReactNode; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: SafeHandle; start: SafeArea; px: number; py: number; id: number } | null>(null);

  const down = (handle: SafeHandle) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();
    // Barmoq tutqichdan chiqib ketsa ham hodisalar shu elementga keladi.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // faol boʻlmagan pointer (masalan sintetik hodisa): capture siz ham ishlaydi
    }
    drag.current = { handle, start: area, px: e.clientX, py: e.clientY, id: e.pointerId };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const rect = box.current?.getBoundingClientRect();
    if (!d || d.id !== e.pointerId || !rect?.width) return;
    const next = dragSafe(d.start, d.handle, ((e.clientX - d.px) / rect.width) * 100, ((e.clientY - d.py) / rect.height) * 100);
    if (next.x !== area.x || next.y !== area.y || next.w !== area.w || next.h !== area.h) onChange(next);
  };
  const up = (e: PointerEvent<HTMLElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    onCommit?.();
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const v = dir[e.key];
    if (!v) return;
    e.preventDefault();
    onChange(dragSafe(area, e.shiftKey ? "se" : "move", v[0], v[1]));
  };
  const events = { onPointerMove: move, onPointerUp: up, onPointerCancel: up };

  return (
    <div ref={box} className="relative select-none overflow-hidden rounded-lg border border-line" data-testid="safe-editor">
      {children}
      <div className="absolute inset-0 bg-black/10" style={{ clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${area.x}% ${area.y}%, ${area.x}% ${area.y + area.h}%, ${area.x + area.w}% ${area.y + area.h}%, ${area.x + area.w}% ${area.y}%, ${area.x}% ${area.y}%)` }} aria-hidden="true" />
      <div
        role="group"
        tabIndex={0}
        aria-label={`${label}: chapdan ${area.x}%, yuqoridan ${area.y}%, kenglik ${area.w}%, balandlik ${area.h}%. Strelkalar suradi, Shift bilan oʻlcham oʻzgaradi.`}
        className="absolute cursor-move border-2 border-dashed border-red-500 outline-none focus-visible:ring-2 focus-visible:ring-red-500/50"
        style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%`, touchAction: "none" }}
        onPointerDown={down("move")}
        onKeyDown={key}
        {...events}
        data-testid="safe-frame"
      >
        {HANDLES.map(({ h, style, cursor, label: l }) => (
          // Koʻrinadigan nuqta kichik, ushlash joyi (sensorli ekran uchun) kattaroq.
          <span
            key={h}
            aria-label={l}
            className="absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            style={{ ...style, cursor, touchAction: "none" }}
            onPointerDown={down(h)}
            {...events}
            data-testid={`safe-handle-${h}`}
          >
            <span className="size-3 rounded-sm border-2 border-red-500 bg-white shadow" />
          </span>
        ))}
      </div>
      <p className="pointer-events-none absolute bottom-1 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] text-white" aria-hidden="true">
        {area.w}×{area.h}% (min {MIN_SAFE.w}×{MIN_SAFE.h})
      </p>
    </div>
  );
}
