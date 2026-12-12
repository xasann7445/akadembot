"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, Bold, BringToFront, Copy, Group, Italic, Minus, MousePointerClick, Plus, Redo2, RotateCcw, SendToBack, Trash2, Ungroup, Undo2 } from "lucide-react";
import {
  FONT_CHOICES,
  SLIDE_H,
  SLIDE_W,
  deckTheme,
  editableOf,
  layoutWithOverrides,
  paletteFor,
  renderDeckSlide,
  type DeckElement,
  type DeckOverrides,
  type ElementOverride,
  type TypedDeck,
} from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { usePreferences } from "../preferences";
import { SlideView } from "../slide-view";

// ---------- holat: override lar, tarix (undo/redo), avtomatik saqlash ----------

const HISTORY = 50;
type Status = "idle" | "saving" | "saved" | "failed";

/** `save`: boshqa joyga saqlash (masalan, admin shablon sozlamasi); berilmasa taqdimot natijasiga PATCH. */
export function useOverrides(jobId: string, initial: DeckOverrides | undefined, opts: { save?: (ov: DeckOverrides) => Promise<unknown> | void; onChange?: (ov: DeckOverrides) => void } = {}) {
  const [ov, setOv] = useState<DeckOverrides>(initial ?? {});
  const [status, setStatus] = useState<Status>("idle");
  const cur = useRef(ov);
  const past = useRef<DeckOverrides[]>([]);
  const future = useRef<DeckOverrides[]>([]);
  const gesture = useRef<DeckOverrides | null>(null);
  const last = useRef({ key: "", t: 0 });
  const dirty = useRef(false);
  const inflight = useRef(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [, bump] = useState(0);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || inflight.current) return;
    dirty.current = false;
    inflight.current = true;
    setStatus("saving");
    try {
      if (optsRef.current.save) await optsRef.current.save(cur.current);
      else await api(`/jobs/${jobId}/overrides`, { method: "PATCH", body: { overrides: cur.current } });
      inflight.current = false;
      setStatus(dirty.current ? "saving" : "saved");
      // Soʻrov ketayotganda yana oʻzgargan boʻlsa: tinchlangach yana bir marta
      if (dirty.current) timer.current = setTimeout(() => void flush(), 1500);
    } catch (e) {
      inflight.current = false;
      setStatus("failed");
      // Fayl yetkazilgan: tahrir qotgan, qayta urinilmaydi
      if (errorCode(e) === "template_locked") return;
      dirty.current = true;
      timer.current = setTimeout(() => void flush(), 4000);
    }
  }, [jobId]);

  const set = useCallback(
    (next: DeckOverrides) => {
      cur.current = next;
      setOv(next);
      optsRef.current.onChange?.(next);
      dirty.current = true;
      clearTimeout(timer.current);
      // .pptx server tomonda qayta yasaladi: tahrir tugaguncha (1.5 s) kutiladi
      timer.current = setTimeout(() => void flush(), 1500);
    },
    [flush],
  );

  const push = (prev: DeckOverrides) => {
    past.current.push(prev);
    if (past.current.length > HISTORY) past.current.shift();
    future.current = [];
    bump((n) => n + 1);
  };

  useEffect(() => () => void flush(), [flush]);

  return {
    ov,
    status,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    flush,
    /** Bir martalik oʻzgarish; bir xil `key` bilan tez-tez kelsa bitta qadamga birlashadi (rang tanlagich) */
    commit(next: DeckOverrides, key?: string) {
      const now = Date.now();
      if (!(key && last.current.key === key && now - last.current.t < 700)) push(cur.current);
      last.current = { key: key ?? "", t: now };
      set(next);
    },
    /** Sudrash: boshida begin, harakatda live, oxirida end (bitta qadam) */
    begin() {
      gesture.current = cur.current;
    },
    live: set,
    end() {
      if (gesture.current && JSON.stringify(gesture.current) !== JSON.stringify(cur.current)) push(gesture.current);
      gesture.current = null;
    },
    undo() {
      const prev = past.current.pop();
      if (!prev) return;
      future.current.push(cur.current);
      set(prev);
      bump((n) => n + 1);
    },
    redo() {
      const next = future.current.pop();
      if (!next) return;
      past.current.push(cur.current);
      set(next);
      bump((n) => n + 1);
    },
  };
}

export type Ovs = ReturnType<typeof useOverrides>;

/** Berilgan elementlarning override ini oʻzgartiradi; boʻsh qolganlari oʻchadi. */
export function patched(all: DeckOverrides, slide: number, ids: string[], fn: (o: ElementOverride) => ElementOverride | undefined): DeckOverrides {
  const key = String(slide);
  const els = { ...(all[key] ?? {}) };
  for (const id of ids) {
    const raw = fn(els[id] ?? {});
    const n = raw && (Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined)) as ElementOverride);
    if (n && Object.keys(n).length) els[id] = n;
    else delete els[id];
  }
  const next = { ...all };
  if (Object.keys(els).length) next[key] = els;
  else delete next[key];
  return next;
}

// ---------- tahrirlagich ----------

type Dir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
const HANDLES: Dir[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const pct = (e: DeckElement) => ({ x: (e.x / SLIDE_W) * 100, y: (e.y / SLIDE_H) * 100, w: (e.w / SLIDE_W) * 100, h: (e.h / SLIDE_H) * 100 });
const MIN = 1;
const HIT = 1.8;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const isShape = (e: DeckElement) => e.kind === "rect" || e.kind === "ellipse" || e.kind === "poly";

export function SlideEditor({ deck, index, state, imageUrl }: { deck: TypedDeck; index: number; state: Ovs; imageUrl?: string | null }) {
  const { t } = usePreferences();
  const box = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [multi, setMulti] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [coarse, setCoarse] = useState(false);
  const lastType = useRef("mouse");
  const lastTap = useRef({ id: "", t: 0 });
  const selRef = useRef(sel);
  selRef.current = sel;
  const actions = useRef({ duplicate: () => {}, group: () => {}, ungroup: () => {}, drop: () => {} });

  useEffect(() => setCoarse(window.matchMedia("(pointer: coarse)").matches), []);
  // Slayd almashganda tanlov bekor
  useEffect(() => {
    setSel([]);
    setEditing(null);
  }, [index]);

  const base = useMemo(() => renderDeckSlide({ ...deck, overrides: undefined }, index), [deck, index]);
  const slideOv = state.ov[String(index)];
  const layout = useMemo(() => layoutWithOverrides(base, slideOv), [base, slideOv]);
  const baseBox = useMemo(() => new Map(editableOf(base).map((e) => [e.id!, pct(e)])), [base]);
  const items = useMemo(() => editableOf(layout).sort((a, b) => b.w * b.h - a.w * a.h), [layout]);
  const byId = useMemo(() => new Map(items.map((e) => [e.id!, e])), [items]);
  /** Guruhdagi elementlar birga tanlanadi */
  const expand = (ids: string[]): string[] => {
    const groups = new Set(ids.map((id) => slideOv?.[id]?.group).filter(Boolean));
    return groups.size ? [...new Set([...ids, ...items.filter((e) => groups.has(slideOv?.[e.id!]?.group)).map((e) => e.id!)])] : ids;
  };
  const selected = sel.map((id) => byId.get(id)).filter((e): e is DeckElement => Boolean(e));

  const palette = useMemo(() => {
    const p = paletteFor(deckTheme(deck), false);
    return [...new Set([...p.accents, p.accent, p.accent2, p.title, p.text])].slice(0, 6);
  }, [deck]);

  // ----- sudrash va oʻlchamni oʻzgartirish -----
  const gestureOf = (e: React.PointerEvent, kind: "move" | Dir, ids: string[]) => {
    const rect = box.current!.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const start = new Map(ids.map((id) => [id, pct(byId.get(id)!)]));
    const startAll = state.ov;
    const startOv = startAll[String(index)] ?? {};
    state.begin();
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      moved = true;
      const dx = ((ev.clientX - sx) / rect.width) * 100;
      const dy = ((ev.clientY - sy) / rect.height) * 100;
      if (kind === "move") {
        const boxes = [...start.values()];
        const ddx = clamp(dx, -Math.min(...boxes.map((b) => b.x)), 100 - Math.max(...boxes.map((b) => b.x + b.w)));
        const ddy = clamp(dy, -Math.min(...boxes.map((b) => b.y)), 100 - Math.max(...boxes.map((b) => b.y + b.h)));
        // Har element oʻz boshlangʻich dx/dy sidan hisoblanadi
        let next = startAll;
        for (const id of ids) next = patched(next, index, [id], (o) => ({ ...o, dx: (startOv[id]?.dx ?? 0) + ddx, dy: (startOv[id]?.dy ?? 0) + ddy }));
        state.live(next);
      } else {
        const id = ids[0]!;
        const b = start.get(id)!;
        let { x, y, w, h } = b;
        if (kind.includes("e")) w = clamp(b.w + dx, MIN, 100 - b.x);
        if (kind.includes("w")) {
          x = clamp(b.x + dx, 0, b.x + b.w - MIN);
          w = b.x + b.w - x;
        }
        if (kind.includes("s")) h = clamp(b.h + dy, MIN, 100 - b.y);
        if (kind.includes("n")) {
          y = clamp(b.y + dy, 0, b.y + b.h - MIN);
          h = b.y + b.h - y;
        }
        const bb = baseBox.get(startOv[id]?.copyOf ?? id)!;
        state.live(
          patched(startAll, index, [id], (o) => ({
            ...o,
            dx: x - bb.x,
            dy: y - bb.y,
            ...(kind.includes("e") || kind.includes("w") ? { w } : {}),
            ...(kind.includes("s") || kind.includes("n") ? { h } : {}),
          })),
        );
      }
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      state.end();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  const toggle = (id: string) =>
    setSel((s) => {
      const group = expand([id]);
      return s.includes(id) ? s.filter((x) => !group.includes(x)) : [...new Set([...s, ...group])];
    });

  const onDown = (e: React.PointerEvent, id: string) => {
    if (editing) return;
    lastType.current = e.pointerType;
    const additive = multi || e.ctrlKey || e.metaKey || e.shiftKey;
    if (e.pointerType === "mouse") {
      e.stopPropagation();
      if (additive) return toggle(id);
      if (sel.includes(id)) return gestureOf(e, "move", sel);
      const group = expand([id]);
      setSel(group);
      return gestureOf(e, "move", group);
    }
    // Barmoq: tanlangan element ustida sudrash — harakat; qolgani scroll va bosish (onClick)
    if (sel.includes(id) && !multi) {
      e.stopPropagation();
      gestureOf(e, "move", sel);
    }
  };

  const onClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const now = Date.now();
    const el = byId.get(id);
    if (el?.kind === "text" && lastTap.current.id === id && now - lastTap.current.t < 350) {
      lastTap.current = { id: "", t: 0 };
      setSel(expand([id]));
      setEditing(id);
      return;
    }
    lastTap.current = { id, t: now };
    if (lastType.current === "mouse") return;
    if (multi || e.ctrlKey || e.shiftKey) toggle(id);
    else setSel(expand([id]));
  };

  const onBackDown = (e: React.PointerEvent) => {
    lastType.current = e.pointerType;
    if (e.pointerType === "mouse" && !multi && !e.ctrlKey && !e.metaKey && !e.shiftKey) setSel([]);
  };
  const onBackClick = () => {
    if (lastType.current !== "mouse" && !multi) setSel([]);
  };

  // ----- klaviatura -----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && (key === "z" || key === "y")) {
        e.preventDefault();
        e.stopPropagation();
        if (key === "y" || e.shiftKey) state.redo();
        else state.undo();
        return;
      }
      const s = selRef.current;
      if (s.length === 0) return;
      if (mod && (key === "g" || key === "d")) {
        e.preventDefault();
        e.stopPropagation();
        actions.current[key === "d" ? "duplicate" : e.shiftKey ? "ungroup" : "group"]();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        e.stopPropagation();
        actions.current.drop();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setSel([]);
        return;
      }
      const dir = e.key === "ArrowLeft" ? [-1, 0] : e.key === "ArrowRight" ? [1, 0] : e.key === "ArrowUp" ? [0, -1] : e.key === "ArrowDown" ? [0, 1] : null;
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();
      const step = e.shiftKey ? 2 : 0.5;
      const boxes = s.map((id) => byId.get(id)).filter((x): x is DeckElement => Boolean(x)).map(pct);
      if (boxes.length === 0) return;
      const ddx = clamp(dir[0]! * step, -Math.min(...boxes.map((b) => b.x)), 100 - Math.max(...boxes.map((b) => b.x + b.w)));
      const ddy = clamp(dir[1]! * step, -Math.min(...boxes.map((b) => b.y)), 100 - Math.max(...boxes.map((b) => b.y + b.h)));
      state.commit(
        patched(state.ov, index, s, (o) => ({ ...o, dx: (o.dx ?? 0) + ddx, dy: (o.dy ?? 0) + ddy })),
        `key:${s.join()}`,
      );
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state, byId, index]);

  // ----- stil -----
  const apply = (patch: ElementOverride) => {
    if (sel.length === 0) return;
    state.commit(patched(state.ov, index, sel, (o) => ({ ...o, ...patch })), `style:${sel.join()}:${Object.keys(patch).join()}`);
  };
  const first = selected[0];
  const allText = selected.length > 0 && selected.every((e) => e.kind === "text");
  const allShape = selected.length > 0 && selected.every(isShape);
  const allLine = selected.length > 0 && selected.every((e) => e.kind === "line");
  const hasOv = (ids: string[]) => ids.some((id) => slideOv?.[id]);
  const resetSel = () => state.commit(patched(state.ov, index, sel, () => undefined));
  const resetSlide = () => {
    const next = { ...state.ov };
    delete next[String(index)];
    state.commit(next);
  };

  const dropSel = () => {
    state.commit(patched(state.ov, index, sel, (o) => (o.copyOf ? undefined : { ...o, hidden: true })));
    setSel([]);
  };
  const duplicate = () => {
    const stamp = Date.now().toString(36);
    const regroup = new Map<string, string>();
    const made: string[] = [];
    let next = state.ov;
    sel.forEach((id, i) => {
      const o = slideOv?.[id] ?? {};
      const copy = `${id.split("~c")[0]}~c${stamp}${i}`;
      const group = o.group ? (regroup.get(o.group) ?? (regroup.set(o.group, `g${stamp}${regroup.size}`), regroup.get(o.group)!)) : undefined;
      next = patched(next, index, [copy], () => ({ ...o, copyOf: o.copyOf ?? id, dx: (o.dx ?? 0) + 1.5, dy: (o.dy ?? 0) + 2, hidden: undefined, z: undefined, group }));
      made.push(copy);
    });
    state.commit(next);
    setSel(made);
  };
  const groupSel = () => state.commit(patched(state.ov, index, sel, (o) => ({ ...o, group: `g${Date.now().toString(36)}` })));
  const ungroupSel = () => state.commit(patched(state.ov, index, sel, (o) => ({ ...o, group: undefined })));
  /** Qatlam: tanlanganlar bir qadam oldinga/orqaga; barcha elementlarga yangi tartib raqami yoziladi */
  const reorder = (dir: 1 | -1) => {
    const ids = editableOf(layout).map((e) => e.id!);
    const pick = (i: number) => sel.includes(ids[i]!);
    if (dir === 1) for (let i = ids.length - 2; i >= 0; i--) if (pick(i) && !pick(i + 1)) [ids[i], ids[i + 1]] = [ids[i + 1]!, ids[i]!];
    if (dir === -1) for (let i = 1; i < ids.length; i++) if (pick(i) && !pick(i - 1)) [ids[i], ids[i - 1]] = [ids[i - 1]!, ids[i]!];
    let next = state.ov;
    ids.forEach((id, i) => (next = patched(next, index, [id], (o) => ({ ...o, z: i }))));
    state.commit(next);
  };
  actions.current = { duplicate, group: groupSel, ungroup: ungroupSel, drop: dropSel };
  const grouped = sel.some((id) => slideOv?.[id]?.group);

  const finishEdit = (id: string, text: string | null) => {
    setEditing(null);
    if (text === null) return;
    const el = byId.get(id);
    if (!el || el.kind !== "text" || text.trim() === el.lines.join("\n").trim()) return;
    state.commit(patched(state.ov, index, [id], (o) => ({ ...o, text: text.trim() })));
  };

  const handleSize = coarse ? 44 : 18;
  const statusText = state.status === "saving" ? t.tasks.ed.saving : state.status === "saved" ? t.tasks.ed.saved : state.status === "failed" ? t.tasks.ed.failed : "";
  const btn = "grid size-9 place-items-center rounded-lg border border-line hover:bg-surface-2 disabled:opacity-40";

  return (
    <div data-testid="slide-editor">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={state.undo} disabled={!state.canUndo} aria-label={t.tasks.ed.undo} title={t.tasks.ed.undo}>
          <Undo2 className="size-4" />
        </button>
        <button type="button" className={btn} onClick={state.redo} disabled={!state.canRedo} aria-label={t.tasks.ed.redo} title={t.tasks.ed.redo}>
          <Redo2 className="size-4" />
        </button>
        <button type="button" aria-pressed={multi} onClick={() => setMulti((m) => !m)} className={`inline-flex h-9 items-center gap-1 rounded-lg border px-3 text-sm ${multi ? "border-brand bg-brand/10 font-semibold" : "border-line hover:bg-surface-2"}`}>
          <MousePointerClick className="size-4" aria-hidden="true" />
          {t.tasks.ed.multi}
        </button>
        <button type="button" className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3 text-sm hover:bg-surface-2 disabled:opacity-40" onClick={resetSlide} disabled={!slideOv}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {t.tasks.ed.resetSlide}
        </button>
        {sel.length > 0 && (
          <>
            <button type="button" className={btn} onClick={() => reorder(1)} aria-label={t.tasks.ed.forward} title={t.tasks.ed.forward}>
              <BringToFront className="size-4" />
            </button>
            <button type="button" className={btn} onClick={() => reorder(-1)} aria-label={t.tasks.ed.backward} title={t.tasks.ed.backward}>
              <SendToBack className="size-4" />
            </button>
            <button type="button" className={btn} onClick={grouped ? ungroupSel : groupSel} disabled={!grouped && sel.length < 2} aria-label={grouped ? t.tasks.ed.ungroup : t.tasks.ed.group} title={`${grouped ? t.tasks.ed.ungroup : t.tasks.ed.group} (Ctrl+${grouped ? "Shift+" : ""}G)`}>
              {grouped ? <Ungroup className="size-4" /> : <Group className="size-4" />}
            </button>
            <button type="button" className={btn} onClick={duplicate} aria-label={t.tasks.ed.duplicate} title={`${t.tasks.ed.duplicate} (Ctrl+D)`}>
              <Copy className="size-4" />
            </button>
            <button type="button" className={btn} onClick={dropSel} aria-label={t.tasks.ed.del} title={`${t.tasks.ed.del} (Delete)`}>
              <Trash2 className="size-4" />
            </button>
          </>
        )}
        <span className="ml-auto text-xs text-muted" role="status">
          {statusText}
        </span>
      </div>

      <div ref={box} className="relative select-none overflow-hidden rounded-lg border border-line" onPointerDown={onBackDown} onClick={onBackClick}>
        <SlideView deck={deck} index={index} layout={layout} ids imageUrl={imageUrl} />
        <div className="absolute inset-0">
          {items.map((el) => {
            const b = pct(el);
            const w = Math.max(b.w, HIT);
            const h = Math.max(b.h, HIT);
            const isSel = sel.includes(el.id!);
            return (
              <div
                key={el.id}
                data-eid={el.id}
                onPointerDown={(e) => onDown(e, el.id!)}
                onClick={(e) => onClick(e, el.id!)}
                style={{
                  position: "absolute",
                  left: `${b.x - (w - b.w) / 2}%`,
                  top: `${b.y - (h - b.h) / 2}%`,
                  width: `${w}%`,
                  height: `${h}%`,
                  touchAction: isSel && !multi ? "none" : "pan-y",
                  cursor: isSel ? "move" : "pointer",
                  outline: isSel ? "2px dashed #ef4444" : "1px dotted rgba(239,68,68,.55)",
                  outlineOffset: 0,
                }}
                className={isSel ? "" : "hover:outline hover:outline-1 hover:outline-red-400"}
              >
                {isSel && sel.length === 1 && !editing &&
                  HANDLES.filter((d) => (el.kind === "text" ? d === "e" || d === "w" : true))
                    .filter((d) => !(b.h < 0.3 && /[ns]/.test(d)) && !(b.w < 0.3 && /[ew]/.test(d)))
                    .map((d) => (
                      <span
                        key={d}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          gestureOf(e, d, [el.id!]);
                        }}
                        style={{
                          position: "absolute",
                          width: handleSize,
                          height: handleSize,
                          left: d.includes("w") ? 0 : d.includes("e") ? "100%" : "50%",
                          top: d.includes("n") ? 0 : d.includes("s") ? "100%" : "50%",
                          transform: "translate(-50%, -50%)",
                          touchAction: "none",
                          cursor: `${d}-resize`,
                          display: "grid",
                          placeItems: "center",
                        }}
                      >
                        <span style={{ width: 10, height: 10, background: "#fff", border: "2px solid #ef4444", borderRadius: 2 }} />
                      </span>
                    ))}
              </div>
            );
          })}
          {(() => {
            const el = editing ? byId.get(editing) : undefined;
            return editing && el?.kind === "text" ? <TextEditor el={el} box={box} onDone={(text) => finishEdit(editing, text)} /> : null;
          })()}
        </div>
      </div>

      {selected.length > 0 ? (
        <div className="sticky bottom-0 z-10 mt-3 space-y-2 rounded-xl border border-line bg-surface p-3 shadow-lg" data-testid="style-panel">
          <div className="flex flex-wrap items-center gap-3">
            {allText && first?.kind === "text" && (
              <>
                <Swatches label={t.tasks.ed.textColor} colors={palette} value={first.color} onPick={(c) => apply({ color: c })} />
                <select
                  aria-label={t.tasks.ed.font}
                  value={FONT_CHOICES.includes(first.font as (typeof FONT_CHOICES)[number]) ? first.font : ""}
                  onChange={(e) => e.target.value && apply({ fontFamily: e.target.value })}
                  className="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
                >
                  {!FONT_CHOICES.includes(first.font as (typeof FONT_CHOICES)[number]) && <option value="">{first.font}</option>}
                  {FONT_CHOICES.map((f) => (
                    <option key={f} value={f} style={{ fontFamily: f }}>
                      {f}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1" aria-label={t.tasks.ed.size}>
                  <button type="button" className={btn} onClick={() => apply({ fontSize: Math.max(6, Math.round(first.size) - 1) })} aria-label="−">
                    <Minus className="size-4" />
                  </button>
                  <input
                    type="number"
                    min={6}
                    max={200}
                    value={Math.round(first.size)}
                    onChange={(e) => Number(e.target.value) >= 6 && apply({ fontSize: Math.min(200, Number(e.target.value)) })}
                    className="h-9 w-14 rounded-lg border border-line bg-surface px-1 text-center text-sm"
                    aria-label={t.tasks.ed.size}
                  />
                  <button type="button" className={btn} onClick={() => apply({ fontSize: Math.min(200, Math.round(first.size) + 1) })} aria-label="+">
                    <Plus className="size-4" />
                  </button>
                </div>
                <button type="button" aria-pressed={Boolean(first.bold)} className={`${btn} ${first.bold ? "bg-brand/10" : ""}`} onClick={() => apply({ bold: !first.bold })} aria-label={t.tasks.ed.bold} title={t.tasks.ed.bold}>
                  <Bold className="size-4" />
                </button>
                <button type="button" aria-pressed={Boolean(first.italic)} className={`${btn} ${first.italic ? "bg-brand/10" : ""}`} onClick={() => apply({ italic: !first.italic })} aria-label={t.tasks.ed.italic} title={t.tasks.ed.italic}>
                  <Italic className="size-4" />
                </button>
                {(["left", "center", "right"] as const).map((a) => {
                  const Icon = a === "left" ? AlignLeft : a === "center" ? AlignCenter : AlignRight;
                  return (
                    <button key={a} type="button" aria-pressed={(first.align ?? "left") === a} className={`${btn} ${(first.align ?? "left") === a ? "bg-brand/10" : ""}`} onClick={() => apply({ align: a })} aria-label={t.tasks.ed[a]} title={t.tasks.ed[a]}>
                      <Icon className="size-4" />
                    </button>
                  );
                })}
              </>
            )}
            {allShape && first && (first.kind === "rect" || first.kind === "ellipse" || first.kind === "poly") && (
              <>
                <Swatches label={t.tasks.ed.fill} colors={palette} value={first.fill} onPick={(c) => apply({ fill: c })} />
                {first.kind !== "poly" && (
                  <>
                    <Swatches label={t.tasks.ed.line} colors={palette} value={first.stroke?.color ?? "000000"} onPick={(c) => apply({ lineColor: c, ...(first.stroke ? {} : { lineWidth: 1 }) })} />
                    <Width value={first.stroke?.width ?? 0} onChange={(v) => apply({ lineWidth: v })} label={t.tasks.ed.width} />
                  </>
                )}
              </>
            )}
            {allLine && first?.kind === "line" && (
              <>
                <Swatches label={t.tasks.ed.line} colors={palette} value={first.color} onPick={(c) => apply({ lineColor: c })} />
                <Width value={first.width} onChange={(v) => apply({ lineWidth: Math.max(0.25, v) })} label={t.tasks.ed.width} />
              </>
            )}
            <button type="button" className="ml-auto inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3 text-sm hover:bg-surface-2 disabled:opacity-40" onClick={resetSel} disabled={!hasOv(sel)}>
              <RotateCcw className="size-4" aria-hidden="true" />
              {t.tasks.ed.resetEl}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted">{t.tasks.ed.hint}</p>
      )}
    </div>
  );
}

export function Swatches({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (hex: string) => void }) {
  const { t } = usePreferences();
  const list = [...new Set([...colors, "FFFFFF", "000000"])];
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <span className="mr-1 text-xs text-muted">{label}</span>
      {list.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          aria-label={`#${c}`}
          aria-pressed={value.toUpperCase() === c}
          className={`size-7 rounded-full border ${value.toUpperCase() === c ? "ring-2 ring-brand ring-offset-1" : "border-line"}`}
          style={{ background: `#${c}` }}
        />
      ))}
      <input type="color" aria-label={t.tasks.ed.custom} title={t.tasks.ed.custom} value={`#${value.toLowerCase()}`} onChange={(e) => onPick(e.target.value.replace("#", "").toUpperCase())} className="size-7 cursor-pointer rounded border border-line bg-transparent p-0" />
    </div>
  );
}

function Width({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <label className="flex items-center gap-1 text-xs text-muted">
      {label}
      <input type="number" min={0} max={20} step={0.5} value={value} onChange={(e) => onChange(clamp(Number(e.target.value) || 0, 0, 20))} className="h-9 w-14 rounded-lg border border-line bg-surface px-1 text-center text-sm text-text" />
    </label>
  );
}

/** Matnni shu yerning oʻzida tahrirlash: blur yoki Ctrl+Enter saqlaydi, Esc bekor qiladi. */
function TextEditor({ el, box, onDone }: { el: DeckElement & { kind: "text" }; box: React.RefObject<HTMLDivElement | null>; onDone: (text: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const width = box.current?.getBoundingClientRect().width ?? 1;
  const px = (el.size * width) / (SLIDE_W * 72);
  const b = pct(el);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.focus();
    const range = document.createRange();
    range.selectNodeContents(node);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(range);
  }, []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(save ? (ref.current?.innerText ?? "") : null);
  };
  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") finish(false);
        else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) finish(true);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        left: `${b.x}%`,
        top: `${b.y}%`,
        width: `${b.w}%`,
        minHeight: `${b.h}%`,
        background: "rgba(255,255,255,0.95)",
        color: "#111",
        outline: "2px solid #ef4444",
        fontFamily: `${el.font}, Arial, sans-serif`,
        fontSize: px,
        fontWeight: el.bold ? 700 : 400,
        fontStyle: el.italic ? "italic" : "normal",
        textAlign: el.align ?? "left",
        lineHeight: 1.22,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        padding: 2,
      }}
    >
      {el.lines.join("\n")}
    </div>
  );
}
