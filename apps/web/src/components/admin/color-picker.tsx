"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type MouseEvent } from "react";
import { RotateCcw, X } from "lucide-react";
import { COLOR_ROLES, pickRole } from "@akadembot/shared";

/** Bosilgan element: rol, karta raqami va hozirgi rangi */
export interface Picked {
  role: string;
  item?: number;
  color?: string;
}

const LONG_PRESS = 550;

/** SVG elementining koʻrinadigan rangi (fill yoki chiziq rangi) */
function colorOf(el: Element): string | undefined {
  const node = el.matches("[fill],[stroke]") ? el : el.querySelector("[fill]:not([fill-opacity='0']),[stroke]");
  const v = node?.getAttribute("fill") && node.getAttribute("fill") !== "none" && node.getAttribute("fill-opacity") !== "0" ? node.getAttribute("fill") : node?.getAttribute("stroke");
  return v?.startsWith("#") ? v.slice(1).toUpperCase() : undefined;
}

/**
 * Slayd ustida element tanlash: 3 marta tez bosish (sichqoncha) yoki uzoq bosish (sensorli ekran).
 * Ustida boshqa qatlam (xavfsiz hudud ramkasi) boʻlsa ham ostidagi element topiladi (elementsFromPoint).
 * Tanlangan rol (va karta) elementlari ramka bilan belgilanadi.
 */
export function ColorPickArea({ onPick, selected, children, testId }: { onPick: (p: Picked) => void; selected?: { role: string; item?: number } | null; children: ReactNode; testId?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const [marks, setMarks] = useState<{ x: number; y: number; w: number; h: number }[]>([]);

  const pickAt = (x: number, y: number) => {
    const root = box.current;
    if (!root) return;
    const hit = document
      .elementsFromPoint(x, y)
      .map((el) => el.closest("[data-role]"))
      .find((el): el is Element => Boolean(el) && root.contains(el));
    if (!hit) return;
    const role = pickRole(hit.getAttribute("data-role")!);
    if (!COLOR_ROLES.some((r) => r.role === role)) return;
    const item = Number(hit.getAttribute("data-item")) || undefined;
    onPick({ role, ...(item ? { item } : {}), ...(colorOf(hit) ? { color: colorOf(hit) } : {}) });
  };

  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") return;
    cancel();
    const { clientX: x, clientY: y } = e;
    press.current = { x, y, timer: window.setTimeout(() => (press.current = null, pickAt(x, y)), LONG_PRESS) };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10) cancel();
  };
  const click = (e: MouseEvent<HTMLDivElement>) => {
    if (e.detail === 3) pickAt(e.clientX, e.clientY);
  };
  useEffect(() => cancel, []);

  // Tanlangan elementlar atrofida ramka (rasm qayta chizilganda ham joyida)
  useLayoutEffect(() => {
    const root = box.current;
    if (!root || !selected) return setMarks([]);
    const measure = () => {
      const base = root.getBoundingClientRect();
      const roles = selected.role === "table" ? ["table", "tableHead"] : [selected.role];
      const nodes = [...root.querySelectorAll(roles.map((r) => `[data-role="${r}"]`).join(","))].filter((n) => !selected.item || Number(n.getAttribute("data-item")) === selected.item);
      setMarks(
        nodes
          .map((n) => n.getBoundingClientRect())
          .filter((r) => r.width > 0 || r.height > 0)
          .map((r) => ({ x: r.left - base.left - 3, y: r.top - base.top - 3, w: Math.max(6, r.width + 6), h: Math.max(6, r.height + 6) })),
      );
    };
    measure();
    const obs = new MutationObserver(measure);
    // Faqat slayd (birinchi bola) kuzatiladi: belgilash ramkalarining oʻzi qayta oʻlchashga olib kelmasin
    if (root.firstElementChild) obs.observe(root.firstElementChild, { childList: true, subtree: true, attributes: true });
    window.addEventListener("resize", measure);
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [selected]);

  return (
    <div
      ref={box}
      className="relative"
      onClickCapture={click}
      onPointerDownCapture={down}
      onPointerMoveCapture={move}
      onPointerUpCapture={cancel}
      onPointerCancelCapture={cancel}
      onContextMenu={(e) => e.preventDefault()}
      data-testid={testId}
    >
      {children}
      {marks.map((m, i) => (
        <span key={i} aria-hidden="true" className="pointer-events-none absolute rounded-sm border-2 border-sky-500 shadow-[0_0_0_1px_white]" style={{ left: m.x, top: m.y, width: m.w, height: m.h }} data-testid="color-mark" />
      ))}
    </div>
  );
}

const PRESETS = ["111111", "FFFFFF", "C0392B", "E67E22", "F1C40F", "27AE60", "16A085", "2980B9", "8E44AD", "2C3E50", "7F8C8D", "D35400"];

/** Rang oynasi: tayyor ranglar, fondan olingan ranglar, hex, standartga qaytarish. Oʻzgarish darhol preview da. */
export function ColorPanel({
  title,
  item,
  scopeLabel,
  value,
  fromBackground,
  onlyItem,
  setOnlyItem,
  onChange,
  onReset,
  onResetAll,
  onClose,
}: {
  title: string;
  item?: number;
  scopeLabel: string;
  value: string;
  fromBackground: string[];
  onlyItem: boolean;
  setOnlyItem: (v: boolean) => void;
  onChange: (hex: string) => void;
  onReset: () => void;
  onResetAll: () => void;
  onClose: () => void;
}) {
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const swatch = (c: string, group: string) => (
    <button
      key={`${group}-${c}`}
      type="button"
      title={`#${c}`}
      aria-label={`#${c}`}
      className={`size-7 rounded-md border ${c === value ? "ring-2 ring-sky-500 ring-offset-1" : "border-line"}`}
      style={{ background: `#${c}` }}
      onClick={() => onChange(c)}
      data-testid={`swatch-${group}-${c}`}
    />
  );
  return (
    <div role="dialog" aria-label={`Rang: ${title}`} className="fixed inset-x-2 bottom-2 z-50 space-y-3 rounded-xl border border-line bg-surface p-4 shadow-xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-80" data-testid="color-panel">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-muted">{scopeLabel}</p>
        </div>
        <button type="button" className="rounded p-1 hover:bg-black/5" aria-label="Yopish" onClick={onClose} data-testid="color-close">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      {item ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyItem} onChange={(e) => setOnlyItem(e.target.checked)} data-testid="color-only-item" />
          Faqat {item}-karta (ustun, boʻlak)
        </label>
      ) : null}
      <div>
        <p className="mb-1 text-xs text-muted">Tayyor ranglar</p>
        <div className="flex flex-wrap gap-1.5">{PRESETS.map((c) => swatch(c, "preset"))}</div>
      </div>
      {fromBackground.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted">Fondan olingan</p>
          <div className="flex flex-wrap gap-1.5">{fromBackground.map((c) => swatch(c, "bg"))}</div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <input type="color" aria-label="Rang tanlash" className="h-9 w-12 cursor-pointer rounded border border-line" value={`#${value}`} onChange={(e) => onChange(e.target.value.slice(1).toUpperCase())} />
        <label className="flex flex-1 items-center gap-1 text-sm">
          #
          <input
            className="field w-full py-1.5 font-mono text-sm uppercase"
            value={hex}
            maxLength={7}
            aria-label="Hex rang"
            onChange={(e) => {
              const v = e.target.value.replace("#", "").toUpperCase();
              setHex(v);
              if (/^[0-9A-F]{6}$/.test(v)) onChange(v);
            }}
            data-testid="color-hex"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn border border-line text-sm" onClick={onReset} data-testid="color-reset">
          <RotateCcw className="size-4" aria-hidden="true" /> Standartga qaytarish
        </button>
        <button type="button" className="btn border border-line text-sm" onClick={onResetAll} data-testid="color-reset-all">
          Hammasini standartga qaytarish
        </button>
      </div>
      <p className="text-xs text-muted">Rang shu shablonning hamma slaydida, .pptx va PDF da ishlatiladi. Saqlashni unutmang.</p>
    </div>
  );
}
