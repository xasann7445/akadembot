"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, Bold, BringToFront, Copy, Group, Italic, Minus, Plus, Redo2, SendToBack, Trash2, Ungroup, Underline, Undo2, X } from "lucide-react";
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
  type ElementOverride,
  type Run,
  type SlideLayout,
  type TypedDeck,
} from "@akadembot/shared";
import { usePreferences } from "../preferences";
import { SlideView } from "../slide-view";
import { Swatches, patched, type Ovs } from "./slide-editor";

type Dir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type TextEl = Extract<DeckElement, { kind: "text" }>;
const HANDLES: Dir[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pct = (e: DeckElement) => ({ x: (e.x / SLIDE_W) * 100, y: (e.y / SLIDE_H) * 100, w: (e.w / SLIDE_W) * 100, h: (e.h / SLIDE_H) * 100 });
const MIN_PX = 12;
const SNAP = 1;
const rad = (d: number) => (d * Math.PI) / 180;
/** Aylantirilgan elementning slayd foizidagi koʻrinadigan (aylanma) qutisi: chegaradan chiqmaslik uchun */
const vbox = (e: DeckElement) => {
  const b = pct(e);
  if (!e.rot) return b;
  const c = Math.abs(Math.cos(rad(e.rot)));
  const s = Math.abs(Math.sin(rad(e.rot)));
  const w = ((e.w * c + e.h * s) / SLIDE_W) * 100;
  const h = ((e.w * s + e.h * c) / SLIDE_H) * 100;
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
};
const isShape = (e: DeckElement) => e.kind === "rect" || e.kind === "ellipse" || e.kind === "poly";
const GUIDE = "#ec4899";

// ---------- rich text <-> DOM ----------

const rgbHex = (rgb: string): string | undefined => {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb);
  return m ? [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase() : undefined;
};
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Element matnini (boʻlaklar yoki qatorlar) tahrir maydoni HTML iga aylantiradi. */
function runsToHtml(el: TextEl, px: number): string {
  const runs: Run[] = el.runs?.length ? el.runs : [{ t: el.lines.join("\n") }];
  return runs
    .map((r) => {
      const st = [r.c ? `color:#${r.c}` : "", r.b !== undefined ? `font-weight:${r.b ? 700 : 400}` : "", r.i !== undefined ? `font-style:${r.i ? "italic" : "normal"}` : "", r.u ? "text-decoration:underline" : "", r.s ? `font-size:${r.s * px}px` : ""].filter(Boolean).join(";");
      return `<span${r.s ? ` data-sz="${r.s}"` : ""}${st ? ` style="${st}"` : ""}>${escHtml(r.t).replace(/\n/g, "<br>")}</span>`;
    })
    .join("");
}

/** Tahrir maydonidan boʻlaklar: faqat element qiymatidan farq qiladigan uslublar saqlanadi. */
function domToRuns(root: HTMLElement, el: TextEl): Run[] {
  const out: Run[] = [];
  const same = (a: Run, b: Omit<Run, "t">) => a.c === b.c && a.b === b.b && a.i === b.i && a.u === b.u && a.s === b.s;
  const push = (t: string, node?: Node) => {
    const fmt: Omit<Run, "t"> = {};
    const p = node?.parentElement;
    if (p) {
      const cs = getComputedStyle(p);
      const c = rgbHex(cs.color);
      if (c && c !== el.color.toUpperCase()) fmt.c = c;
      const b = Number(cs.fontWeight) >= 600 || cs.fontWeight === "bold";
      if (b !== Boolean(el.bold)) fmt.b = b;
      const i = cs.fontStyle === "italic";
      if (i !== Boolean(el.italic)) fmt.i = i;
      const u = cs.textDecorationLine.includes("underline");
      if (u !== Boolean(el.underline)) fmt.u = u;
      const sz = p.closest("[data-sz]") as HTMLElement | null;
      if (sz && root.contains(sz) && Number(sz.dataset.sz) > 0) fmt.s = Number(sz.dataset.sz);
    }
    const last = out[out.length - 1];
    if (last && same(last, fmt)) last.t += t;
    else out.push({ t, ...fmt });
  };
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      const t = (n.textContent ?? "").replace(/\u00a0/g, " ");
      if (t) push(t, n);
      return;
    }
    if (!(n instanceof HTMLElement)) return;
    if (n.tagName === "BR") return push("\n");
    if ((n.tagName === "DIV" || n.tagName === "P") && out.length && !out[out.length - 1]!.t.endsWith("\n")) push("\n");
    n.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);
  const last = out[out.length - 1];
  if (last) last.t = last.t.replace(/\n+$/, "");
  return out.filter((r) => r.t);
}

interface RichApi {
  exec: (cmd: "bold" | "italic" | "underline" | "foreColor", value?: string) => void;
  size: (pt: number) => void;
}

function RichEditor({ el, cw, api, onDone }: { el: TextEl; cw: number; api: React.MutableRefObject<RichApi | null>; onDone: (runs: Run[]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const done = useRef(false);
  const px = cw / (SLIDE_W * 72);
  const b = pct(el);

  useEffect(() => {
    const node = ref.current!;
    node.innerHTML = runsToHtml(el, px);
    node.focus();
    const r = document.createRange();
    r.selectNodeContents(node);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(r);
    const onSel = () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount && node.contains(sel.anchorNode)) range.current = sel.getRangeAt(0).cloneRange();
    };
    document.addEventListener("selectionchange", onSel);
    const restore = () => {
      node.focus();
      const sel = window.getSelection();
      if (range.current && sel) {
        sel.removeAllRanges();
        sel.addRange(range.current);
      }
    };
    api.current = {
      exec(cmd, value) {
        restore();
        document.execCommand("styleWithCSS", false, "true");
        document.execCommand(cmd, false, value);
      },
      size(pt) {
        restore();
        document.execCommand("styleWithCSS", false, "true");
        document.execCommand("fontSize", false, "7");
        node.querySelectorAll<HTMLElement>('[style*="xxx-large"], font[size="7"]').forEach((n) => {
          n.removeAttribute("size");
          n.style.fontSize = `${pt * px}px`;
          n.dataset.sz = String(pt);
        });
      },
    };
    return () => {
      document.removeEventListener("selectionchange", onSel);
      api.current = null;
    };
    // faqat ochilganda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone(ref.current ? domToRuns(ref.current, el) : []);
  };

  return (
    <div
      ref={ref}
      data-testid="rich-editor"
      contentEditable
      suppressContentEditableWarning
      onBlur={(e) => {
        if ((e.relatedTarget as HTMLElement | null)?.closest("[data-ribbon]")) return;
        finish();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") finish();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        left: `${b.x}%`,
        top: `${b.y}%`,
        width: `${b.w}%`,
        minHeight: `${b.h}%`,
        transform: el.rot ? `rotate(${el.rot}deg)` : undefined,
        background: "rgba(255,255,255,0.96)",
        color: `#${el.color}`,
        outline: "2px solid #ef4444",
        fontFamily: `${el.font}, Arial, sans-serif`,
        fontSize: el.size * px,
        fontWeight: el.bold ? 700 : 400,
        fontStyle: el.italic ? "italic" : "normal",
        textDecoration: el.underline ? "underline" : "none",
        textAlign: el.align ?? "left",
        lineHeight: 1.22,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        padding: 2,
        zIndex: 20,
      }}
    />
  );
}

// ---------- miniatura ----------

const Thumb = memo(function Thumb({ deck, base, ov, active, n, onPick }: { deck: TypedDeck; base: SlideLayout; ov: Record<string, ElementOverride> | undefined; active: boolean; n: number; onPick: () => void }) {
  const layout = useMemo(() => layoutWithOverrides(base, ov), [base, ov]);
  return (
    <button type="button" onClick={onPick} data-testid="thumb" aria-label={String(n)} className={`relative block w-full overflow-hidden rounded-md border-2 ${active ? "border-brand" : "border-line hover:border-brand/50"}`}>
      <SlideView deck={deck} index={n - 1} layout={layout} />
      <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">{n}</span>
    </button>
  );
});

// ---------- tahrirlagich ----------

interface Clip {
  src: string;
  ov: ElementOverride;
}

/**
 * `variant="admin"`: shablon sozlash sahifasiga joylangan (bitta slayd turi, miniaturalarsiz, yopish tugmasiz);
 * `state` — shablon element sozlamalari ({ "0": { id: override } }), deck — shu turdagi namuna (shablon override larisiz).
 */
export function DesktopEditor({ deck, state, start, onClose, variant = "user" }: { deck: TypedDeck; state: Ovs; start: number; onClose?: () => void; variant?: "user" | "admin" }) {
  const embedded = variant === "admin";
  const { t } = usePreferences();
  const [index, setIndex] = useState(start);
  const [sel, setSel] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState({ w: 900, h: 600 });
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const rich = useRef<RichApi | null>(null);
  const clip = useRef<Clip[]>([]);
  const pasted = useRef(0);
  const actions = useRef<Record<string, () => void>>({});
  const selRef = useRef(sel);
  selRef.current = sel;

  const baseDeck = useMemo(() => ({ ...deck, overrides: undefined }), [deck]);
  const bases = useMemo(() => deck.slides.map((_, i) => renderDeckSlide(baseDeck, i)), [deck.slides, baseDeck]);
  const base = bases[index]!;
  const slideOv = state.ov[String(index)];
  const layout = useMemo(() => layoutWithOverrides(base, slideOv), [base, slideOv]);
  const baseBox = useMemo(() => new Map(editableOf(base, embedded).map((e) => [e.id!, pct(e)])), [base, embedded]);
  const ordered = useMemo(() => editableOf(layout, embedded), [layout, embedded]);
  const byId = useMemo(() => new Map(ordered.map((e) => [e.id!, e])), [ordered]);
  const selected = sel.map((id) => byId.get(id)).filter((e): e is DeckElement => Boolean(e));
  const first = selected[0];
  const palette = useMemo(() => {
    const p = paletteFor(deckTheme(deck), false);
    return [...new Set([...p.accents, p.accent, p.accent2, p.title, p.text])].slice(0, 6);
  }, [deck]);

  // Koʻrinish oʻlchami va zoom
  useEffect(() => {
    const node = viewport.current!;
    const ro = new ResizeObserver(() => setView({ w: node.clientWidth, h: node.clientHeight }));
    ro.observe(node);
    setView({ w: node.clientWidth, h: node.clientHeight });
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom((z) => clamp(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.25, 4));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      node.removeEventListener("wheel", wheel);
    };
  }, []);
  const fitW = Math.max(240, Math.min(view.w - 48, ((view.h - 48) * SLIDE_W) / SLIDE_H));
  const cw = fitW * zoom;
  const ch = (cw * SLIDE_H) / SLIDE_W;

  useEffect(() => {
    setSel([]);
    setEditing(null);
  }, [index]);

  const expand = (ids: string[]): string[] => {
    const groups = new Set(ids.map((id) => slideOv?.[id]?.group).filter(Boolean));
    return groups.size ? [...new Set([...ids, ...ordered.filter((e) => groups.has(slideOv?.[e.id!]?.group)).map((e) => e.id!)])] : ids;
  };

  /** Sichqoncha harakati: boshida begin, oxirida end (bitta undo qadam) */
  const track = (e: React.PointerEvent, onMove: (ev: PointerEvent, rect: DOMRect) => void) => {
    const rect = canvas.current!.getBoundingClientRect();
    state.begin();
    const move = (ev: PointerEvent) => onMove(ev, rect);
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      setGuides({ v: [], h: [] });
      state.end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    void e;
  };

  /** Piksel markazi/oʻlchamidan override (asl joyga nisbatan) */
  const place = (o: ElementOverride, id: string, cx: number, cy: number, w: number, h: number, rect: DOMRect, size: boolean): ElementOverride => {
    const bb = baseBox.get(slideOv?.[id]?.copyOf ?? id) ?? { x: 0, y: 0, w: 0, h: 0 };
    return {
      ...o,
      dx: ((cx - w / 2) / rect.width) * 100 - bb.x,
      dy: ((cy - h / 2) / rect.height) * 100 - bb.y,
      ...(size ? { w: (w / rect.width) * 100, h: (h / rect.height) * 100 } : {}),
    };
  };

  const startMove = (e: React.PointerEvent, ids: string[], snap: boolean) => {
    const startAll = state.ov;
    const sx = e.clientX;
    const sy = e.clientY;
    const boxes = ids.map((id) => vbox(byId.get(id)!));
    const L = Math.min(...boxes.map((b) => b.x));
    const R = Math.max(...boxes.map((b) => b.x + b.w));
    const T = Math.min(...boxes.map((b) => b.y));
    const B = Math.max(...boxes.map((b) => b.y + b.h));
    const others = ordered.filter((x) => !ids.includes(x.id!)).map(vbox);
    const xs = [0, 50, 100, ...others.flatMap((b) => [b.x, b.x + b.w / 2, b.x + b.w])];
    const ys = [0, 50, 100, ...others.flatMap((b) => [b.y, b.y + b.h / 2, b.y + b.h])];
    let moved = false;
    track(e, (ev, rect) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      moved = true;
      let ddx = ((ev.clientX - sx) / rect.width) * 100;
      let ddy = ((ev.clientY - sy) / rect.height) * 100;
      const vs: number[] = [];
      const hs: number[] = [];
      if (snap && !ev.altKey) {
        const best = (mine: number[], targets: number[], d: number) => {
          let pick: { delta: number; at: number } | null = null;
          for (const m of mine) for (const tg of targets) if (Math.abs(tg - (m + d)) <= SNAP && (!pick || Math.abs(tg - (m + d)) < Math.abs(pick.delta))) pick = { delta: tg - (m + d), at: tg };
          return pick;
        };
        const bx = best([L, (L + R) / 2, R], xs, ddx);
        const by = best([T, (T + B) / 2, B], ys, ddy);
        if (bx) {
          ddx += bx.delta;
          vs.push(bx.at);
        }
        if (by) {
          ddy += by.delta;
          hs.push(by.at);
        }
      }
      ddx = clamp(ddx, -L, 100 - R);
      ddy = clamp(ddy, -T, 100 - B);
      setGuides({ v: vs, h: hs });
      let next = startAll;
      const so = startAll[String(index)] ?? {};
      for (const id of ids) next = patched(next, index, [id], (o) => ({ ...o, dx: (so[id]?.dx ?? 0) + ddx, dy: (so[id]?.dy ?? 0) + ddy }));
      state.live(next);
    });
  };

  const startResize = (e: React.PointerEvent, ids: string[], dir: Dir) => {
    e.stopPropagation();
    const startAll = state.ov;
    const rectNow = canvas.current!.getBoundingClientRect();
    const k = rectNow.width / SLIDE_W;
    const sxp = e.clientX;
    const syp = e.clientY;
    const sxd = dir.includes("e") ? 1 : dir.includes("w") ? -1 : 0;
    const syd = dir.includes("s") ? 1 : dir.includes("n") ? -1 : 0;
    const geo = (el: DeckElement) => ({ id: el.id!, cx: (el.x + el.w / 2) * k, cy: (el.y + el.h / 2) * k, w: el.w * k, h: el.h * k, rot: el.rot ?? 0 });
    const items0 = ids.map((id) => geo(byId.get(id)!));
    if (ids.length === 1) {
      const g = items0[0]!;
      const th = rad(g.rot);
      track(e, (ev, rect) => {
        const dxp = ev.clientX - sxp;
        const dyp = ev.clientY - syp;
        const ldx = dxp * Math.cos(th) + dyp * Math.sin(th);
        const ldy = -dxp * Math.sin(th) + dyp * Math.cos(th);
        let w = sxd ? Math.max(MIN_PX, g.w + sxd * ldx) : g.w;
        let h = syd ? Math.max(MIN_PX, g.h + syd * ldy) : g.h;
        const lx = (sxd * (w - g.w)) / 2;
        const ly = (syd * (h - g.h)) / 2;
        let cx = g.cx + lx * Math.cos(th) - ly * Math.sin(th);
        let cy = g.cy + lx * Math.sin(th) + ly * Math.cos(th);
        if (!g.rot) {
          const l = Math.max(0, cx - w / 2);
          const r = Math.min(rect.width, cx + w / 2);
          const tp = Math.max(0, cy - h / 2);
          const bt = Math.min(rect.height, cy + h / 2);
          w = Math.max(MIN_PX, r - l);
          h = Math.max(MIN_PX, bt - tp);
          cx = l + w / 2;
          cy = tp + h / 2;
        }
        state.live(patched(startAll, index, [g.id], (o) => ({ ...place(o, g.id, cx, cy, w, h, rect, false), ...(sxd ? { w: (w / rect.width) * 100 } : {}), ...(syd ? { h: (h / rect.height) * 100 } : {}) })));
      });
      return;
    }
    // Koʻp tanlov: umumiy ramka boʻyicha hammasi birga masshtablanadi
    const L = Math.min(...items0.map((g) => g.cx - g.w / 2));
    const R = Math.max(...items0.map((g) => g.cx + g.w / 2));
    const T = Math.min(...items0.map((g) => g.cy - g.h / 2));
    const B = Math.max(...items0.map((g) => g.cy + g.h / 2));
    track(e, (ev, rect) => {
      const dxp = ev.clientX - sxp;
      const dyp = ev.clientY - syp;
      const nL = sxd < 0 ? clamp(L + dxp, 0, R - MIN_PX) : L;
      const nR = sxd > 0 ? clamp(R + dxp, L + MIN_PX, rect.width) : R;
      const nT = syd < 0 ? clamp(T + dyp, 0, B - MIN_PX) : T;
      const nB = syd > 0 ? clamp(B + dyp, T + MIN_PX, rect.height) : B;
      const fx = (nR - nL) / (R - L);
      const fy = (nB - nT) / (B - T);
      let next = startAll;
      for (const g of items0) next = patched(next, index, [g.id], (o) => place(o, g.id, nL + (g.cx - L) * fx, nT + (g.cy - T) * fy, g.w * fx, g.h * fy, rect, true));
      state.live(next);
    });
  };

  const startRotate = (e: React.PointerEvent, ids: string[]) => {
    e.stopPropagation();
    const startAll = state.ov;
    const rect0 = canvas.current!.getBoundingClientRect();
    const k = rect0.width / SLIDE_W;
    const g = ids.map((id) => {
      const el = byId.get(id)!;
      return { id, cx: (el.x + el.w / 2) * k, cy: (el.y + el.h / 2) * k, w: el.w * k, h: el.h * k, rot: el.rot ?? 0 };
    });
    const L = Math.min(...g.map((x) => x.cx - x.w / 2));
    const R = Math.max(...g.map((x) => x.cx + x.w / 2));
    const T = Math.min(...g.map((x) => x.cy - x.h / 2));
    const B = Math.max(...g.map((x) => x.cy + x.h / 2));
    const gcx = g.length === 1 ? g[0]!.cx : (L + R) / 2;
    const gcy = g.length === 1 ? g[0]!.cy : (T + B) / 2;
    const ang = (ev: PointerEvent | React.PointerEvent) => (Math.atan2(ev.clientY - rect0.top - gcy, ev.clientX - rect0.left - gcx) * 180) / Math.PI;
    const a0 = ang(e);
    track(e, (ev, rect) => {
      let delta = ang(ev) - a0;
      if (ev.shiftKey) delta = g.length === 1 ? Math.round((g[0]!.rot + delta) / 15) * 15 - g[0]!.rot : Math.round(delta / 15) * 15;
      let next = startAll;
      for (const x of g) {
        const dx = x.cx - gcx;
        const dy = x.cy - gcy;
        const c = Math.cos(rad(delta));
        const s = Math.sin(rad(delta));
        let cx = gcx + dx * c - dy * s;
        let cy = gcy + dx * s + dy * c;
        const rot = (((x.rot + delta) % 360) + 540) % 360 - 180;
        if (g.length === 1) {
          // Aylantirilgan element ham slayd chegarasidan chiqmaydi
          const hw = (x.w * Math.abs(Math.cos(rad(rot))) + x.h * Math.abs(Math.sin(rad(rot)))) / 2;
          const hh = (x.w * Math.abs(Math.sin(rad(rot))) + x.h * Math.abs(Math.cos(rad(rot)))) / 2;
          if (hw * 2 <= rect.width) cx = clamp(cx, hw, rect.width - hw);
          if (hh * 2 <= rect.height) cy = clamp(cy, hh, rect.height - hh);
        }
        next = patched(next, index, [x.id], (o) => ({ ...place(o, x.id, cx, cy, x.w, x.h, rect, false), rot: Math.abs(rot) < 0.01 ? undefined : Math.round(rot * 10) / 10 }));
      }
      state.live(next);
    });
  };

  const toggle = (id: string) =>
    setSel((s) => {
      const group = expand([id]);
      return s.includes(id) ? s.filter((x) => !group.includes(x)) : [...new Set([...s, ...group])];
    });

  const onElementDown = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setMenu(null);
    if (editing) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey) return toggle(id);
    if (sel.includes(id)) return startMove(e, sel, true);
    const group = expand([id]);
    setSel(group);
    startMove(e, group, true);
  };

  // Boʻsh joyda: marquee (toʻrtburchak bilan tanlash)
  const onBackDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setMenu(null);
    const rect = canvas.current!.getBoundingClientRect();
    const additive = e.ctrlKey || e.metaKey || e.shiftKey;
    const before = additive ? sel : [];
    if (!additive) setSel([]);
    const sx = e.clientX;
    const sy = e.clientY;
    const to = (cx: number, cy: number) => ({ x: ((cx - rect.left) / rect.width) * 100, y: ((cy - rect.top) / rect.height) * 100 });
    const a = to(sx, sy);
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      const b = to(ev.clientX, ev.clientY);
      const r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
      setMarquee(r);
      const hit = ordered.filter((x) => {
        const p = pct(x);
        return p.x >= r.x && p.y >= r.y && p.x + p.w <= r.x + r.w && p.y + p.h <= r.y + r.h;
      });
      setSel([...new Set([...before, ...expand(hit.map((x) => x.id!))])]);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setMarquee(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // ----- amallar -----
  const apply = (patch: ElementOverride) => {
    if (sel.length) state.commit(patched(state.ov, index, sel, (o) => ({ ...o, ...patch })), `style:${sel.join()}:${Object.keys(patch).join()}`);
  };
  const dropSel = () => {
    if (!sel.length) return;
    state.commit(patched(state.ov, index, sel, (o) => (o.copyOf ? undefined : { ...o, hidden: true })));
    setSel([]);
  };
  const copySel = () => {
    clip.current = sel.map((id) => ({ src: slideOv?.[id]?.copyOf ?? id, ov: slideOv?.[id] ?? {} }));
    pasted.current = 0;
  };
  const paste = () => {
    if (!clip.current.length) return;
    pasted.current += 1;
    const stamp = Date.now().toString(36);
    const regroup = new Map<string, string>();
    const made: string[] = [];
    let next = state.ov;
    clip.current.forEach((c, i) => {
      if (!baseBox.has(c.src)) return;
      const id = `${c.src}~c${stamp}${i}`;
      const group = c.ov.group ? (regroup.get(c.ov.group) ?? (regroup.set(c.ov.group, `g${stamp}${regroup.size}`), regroup.get(c.ov.group)!)) : undefined;
      next = patched(next, index, [id], () => ({ ...c.ov, copyOf: c.src, dx: (c.ov.dx ?? 0) + 1.5 * pasted.current, dy: (c.ov.dy ?? 0) + 2 * pasted.current, hidden: undefined, z: undefined, group }));
      made.push(id);
    });
    if (made.length) {
      state.commit(next);
      setSel(made);
    }
  };
  const duplicate = () => {
    copySel();
    paste();
  };
  const cut = () => {
    copySel();
    dropSel();
  };
  const groupSel = () => state.commit(patched(state.ov, index, sel, (o) => ({ ...o, group: `g${Date.now().toString(36)}` })));
  const ungroupSel = () => state.commit(patched(state.ov, index, sel, (o) => ({ ...o, group: undefined })));
  const reorder = (dir: 1 | -1) => {
    const ids = ordered.map((e) => e.id!);
    const pick = (i: number) => sel.includes(ids[i]!);
    if (dir === 1) for (let i = ids.length - 2; i >= 0; i--) if (pick(i) && !pick(i + 1)) [ids[i], ids[i + 1]] = [ids[i + 1]!, ids[i]!];
    if (dir === -1) for (let i = 1; i < ids.length; i++) if (pick(i) && !pick(i - 1)) [ids[i], ids[i - 1]] = [ids[i - 1]!, ids[i]!];
    let next = state.ov;
    ids.forEach((id, i) => (next = patched(next, index, [id], (o) => ({ ...o, z: i }))));
    state.commit(next);
  };
  const resetSlide = () => {
    const next = { ...state.ov };
    delete next[String(index)];
    state.commit(next);
    setSel([]);
  };
  const resetSel = () => state.commit(patched(state.ov, index, sel, () => undefined));
  const grouped = sel.some((id) => slideOv?.[id]?.group);
  actions.current = { copy: copySel, cut, paste, duplicate, drop: dropSel, group: groupSel, ungroup: ungroupSel };

  const finishEdit = (id: string, runs: Run[]) => {
    setEditing(null);
    const el = byId.get(id);
    if (!el || el.kind !== "text" || runs.length === 0) return;
    const plain = runs.map((r) => r.t).join("");
    const formatted = runs.some((r) => r.c || r.b !== undefined || r.i !== undefined || r.u !== undefined || r.s);
    if (!formatted && !el.runs && plain.trim() === el.lines.join("\n").trim()) return;
    state.commit(patched(state.ov, index, [id], (o) => ({ ...o, text: plain.trim(), runs: formatted ? runs : undefined })));
  };

  // ----- klaviatura -----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target instanceof HTMLInputElement ? !["color", "checkbox", "radio", "range", "button"].includes(target.type) : false;
      if (target && (target.isContentEditable || typing || /^(TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const eat = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (mod && (key === "z" || key === "y")) {
        eat();
        if (key === "y" || e.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (mod && key === "a") {
        eat();
        setSel(editableOf(layoutRef.current, embedded).map((x) => x.id!));
        return;
      }
      if (e.key === "PageDown" || e.key === "PageUp") {
        eat();
        setIndex((i) => clamp(i + (e.key === "PageDown" ? 1 : -1), 0, deck.slides.length - 1));
        return;
      }
      if (mod && key === "v") {
        eat();
        actions.current.paste!();
        return;
      }
      const s = selRef.current;
      if (s.length === 0) return;
      if (mod && ["c", "x", "d", "g"].includes(key)) {
        eat();
        actions.current[key === "c" ? "copy" : key === "x" ? "cut" : key === "d" ? "duplicate" : e.shiftKey ? "ungroup" : "group"]!();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        eat();
        actions.current.drop!();
        return;
      }
      if (e.key === "Escape") {
        eat();
        setSel([]);
        setMenu(null);
        return;
      }
      const dir = e.key === "ArrowLeft" ? [-1, 0] : e.key === "ArrowRight" ? [1, 0] : e.key === "ArrowUp" ? [0, -1] : e.key === "ArrowDown" ? [0, 1] : null;
      if (!dir) return;
      eat();
      const step = e.shiftKey ? 2 : 0.5;
      const boxes = s.map((id) => byIdRef.current.get(id)).filter((x): x is DeckElement => Boolean(x)).map(vbox);
      if (!boxes.length) return;
      const ddx = clamp(dir[0]! * step, -Math.min(...boxes.map((b) => b.x)), 100 - Math.max(...boxes.map((b) => b.x + b.w)));
      const ddy = clamp(dir[1]! * step, -Math.min(...boxes.map((b) => b.y)), 100 - Math.max(...boxes.map((b) => b.y + b.h)));
      state.commit(patched(state.ov, indexRef.current, s, (o) => ({ ...o, dx: (o.dx ?? 0) + ddx, dy: (o.dy ?? 0) + ddy })), `key:${s.join()}`);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state, deck.slides.length, embedded]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const byIdRef = useRef(byId);
  byIdRef.current = byId;
  const indexRef = useRef(index);
  indexRef.current = index;

  // ----- ribbon -----
  const btn = "grid size-8 shrink-0 place-items-center rounded-md border border-transparent hover:bg-surface-2 disabled:opacity-40";
  const on = "bg-brand/15 border-brand/40";
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const text = first?.kind === "text" ? first : undefined;
  const allText = selected.length > 0 && selected.every((e) => e.kind === "text");
  const allShape = selected.length > 0 && selected.every(isShape);
  const allLine = selected.length > 0 && selected.every((e) => e.kind === "line");
  const fmt = (cmd: "bold" | "italic" | "underline") => {
    if (editing) return rich.current?.exec(cmd);
    if (!text) return;
    if (cmd === "bold") apply({ bold: !text.bold });
    else if (cmd === "italic") apply({ italic: !text.italic });
    else apply({ underline: !text.underline });
  };
  const sizeBy = (delta: number, abs?: number) => {
    if (!text) return;
    const v = clamp(abs ?? Math.round(text.size) + delta, 6, 200);
    if (editing) rich.current?.size(v);
    else apply({ fontSize: v });
  };
  const statusText = state.status === "saving" ? t.tasks.ed.saving : state.status === "saved" ? t.tasks.ed.saved : state.status === "failed" ? t.tasks.ed.failed : "";

  const close = () => {
    void state.flush();
    onClose?.();
  };
  const frame = (() => {
    if (selected.length < 2) return null;
    const b = selected.map(vbox);
    const x = Math.min(...b.map((v) => v.x));
    const y = Math.min(...b.map((v) => v.y));
    return { x, y, w: Math.max(...b.map((v) => v.x + v.w)) - x, h: Math.max(...b.map((v) => v.y + v.h)) - y };
  })();

  const handleEls = (ids: string[], extra?: { w: number; h: number }) =>
    HANDLES.filter((d) => !(extra && extra.h < 0.3 && /[ns]/.test(d)) && !(extra && extra.w < 0.3 && /[ew]/.test(d)))
      .map((d) => (
        <span
          key={d}
          data-handle={d}
          onPointerDown={(e) => e.button === 0 && startResize(e, ids, d)}
          style={{
            position: "absolute",
            width: 16,
            height: 16,
            left: d.includes("w") ? 0 : d.includes("e") ? "100%" : "50%",
            top: d.includes("n") ? 0 : d.includes("s") ? "100%" : "50%",
            transform: "translate(-50%, -50%)",
            cursor: `${d}-resize`,
            display: "grid",
            placeItems: "center",
            zIndex: 10,
          }}
        >
          <span style={{ width: 9, height: 9, background: "#fff", border: "2px solid #ef4444", borderRadius: 2 }} />
        </span>
      ));
  const rotateHandle = (ids: string[]) => (
    <span data-handle="rotate" onPointerDown={(e) => e.button === 0 && startRotate(e, ids)} style={{ position: "absolute", left: "50%", top: -30, width: 16, height: 16, transform: "translateX(-50%)", cursor: "grab", zIndex: 10 }}>
      <span style={{ display: "block", width: 12, height: 12, margin: 2, borderRadius: 99, background: "#fff", border: "2px solid #ef4444" }} />
    </span>
  );

  const menuItems: [string, () => void, boolean?][] = [
    [t.tasks.ed.copy, copySel],
    [t.tasks.ed.cut, cut],
    [t.tasks.ed.paste, paste, clip.current.length === 0],
    [t.tasks.ed.del, dropSel],
    [grouped ? t.tasks.ed.ungroup : t.tasks.ed.group, grouped ? ungroupSel : groupSel, !grouped && sel.length < 2],
    [t.tasks.ed.forward, () => reorder(1)],
    [t.tasks.ed.backward, () => reorder(-1)],
    [t.tasks.ed.resetEl, resetSel],
  ];

  return (
    <div className={embedded ? "relative flex h-[78vh] min-h-[480px] flex-col overflow-hidden rounded-lg border border-line bg-surface-2 text-text" : "fixed inset-0 z-[100] flex flex-col bg-surface-2 text-text"} data-testid={embedded ? "element-editor" : "pro-editor"} onContextMenu={(e) => e.preventDefault()}>
      {/* Asboblar paneli */}
      <div data-ribbon className="flex flex-wrap items-center gap-1 border-b border-line bg-surface px-3 py-2">
        {!embedded && (
        <button type="button" onClick={close} className={`${btn} mr-2`} aria-label={t.tasks.ed.close} title={t.tasks.ed.close} data-testid="editor-close">
          <X className="size-4" />
        </button>
        )}
        <button type="button" onMouseDown={keep} className={btn} onClick={state.undo} disabled={!state.canUndo} aria-label={t.tasks.ed.undo} title={`${t.tasks.ed.undo} (Ctrl+Z)`}>
          <Undo2 className="size-4" />
        </button>
        <button type="button" onMouseDown={keep} className={btn} onClick={state.redo} disabled={!state.canRedo} aria-label={t.tasks.ed.redo} title={`${t.tasks.ed.redo} (Ctrl+Y)`}>
          <Redo2 className="size-4" />
        </button>
        <span className="mx-1 h-6 w-px bg-line" />
        <select
          aria-label={t.tasks.ed.font}
          disabled={!allText}
          value={text && FONT_CHOICES.includes(text.font as (typeof FONT_CHOICES)[number]) ? text.font : ""}
          onChange={(e) => e.target.value && apply({ fontFamily: e.target.value })}
          className="h-8 rounded-md border border-line bg-surface px-1 text-sm disabled:opacity-40"
        >
          <option value="">{text?.font ?? "—"}</option>
          {FONT_CHOICES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <button type="button" onMouseDown={keep} className={btn} disabled={!allText} onClick={() => sizeBy(-1)} aria-label="−">
          <Minus className="size-4" />
        </button>
        <input type="number" aria-label={t.tasks.ed.size} disabled={!allText} value={text ? Math.round(text.size) : ""} onChange={(e) => Number(e.target.value) >= 6 && sizeBy(0, Number(e.target.value))} className="h-8 w-12 rounded-md border border-line bg-surface px-1 text-center text-sm disabled:opacity-40" />
        <button type="button" onMouseDown={keep} className={btn} disabled={!allText} onClick={() => sizeBy(1)} aria-label="+">
          <Plus className="size-4" />
        </button>
        <button type="button" onMouseDown={keep} data-testid="fmt-bold" className={`${btn} ${text?.bold ? on : ""}`} disabled={!allText} onClick={() => fmt("bold")} aria-label={t.tasks.ed.bold} title={`${t.tasks.ed.bold} (B)`}>
          <Bold className="size-4" />
        </button>
        <button type="button" onMouseDown={keep} className={`${btn} ${text?.italic ? on : ""}`} disabled={!allText} onClick={() => fmt("italic")} aria-label={t.tasks.ed.italic} title={t.tasks.ed.italic}>
          <Italic className="size-4" />
        </button>
        <button type="button" onMouseDown={keep} className={`${btn} ${text?.underline ? on : ""}`} disabled={!allText} onClick={() => fmt("underline")} aria-label={t.tasks.ed.underline} title={t.tasks.ed.underline}>
          <Underline className="size-4" />
        </button>
        {(["left", "center", "right"] as const).map((a) => {
          const Icon = a === "left" ? AlignLeft : a === "center" ? AlignCenter : AlignRight;
          return (
            <button key={a} type="button" onMouseDown={keep} className={`${btn} ${text && (text.align ?? "left") === a ? on : ""}`} disabled={!allText} onClick={() => apply({ align: a })} aria-label={t.tasks.ed[a]} title={t.tasks.ed[a]}>
              <Icon className="size-4" />
            </button>
          );
        })}
        <span className="mx-1 h-6 w-px bg-line" />
        {allText && text && <Swatches label={t.tasks.ed.textColor} colors={palette} value={text.color} onPick={(c) => (editing ? rich.current?.exec("foreColor", `#${c}`) : apply({ color: c }))} />}
        {allShape && first && (first.kind === "rect" || first.kind === "ellipse" || first.kind === "poly") && (
          <>
            <Swatches label={t.tasks.ed.fill} colors={palette} value={first.fill} onPick={(c) => apply({ fill: c })} />
            {first.kind !== "poly" && <Swatches label={t.tasks.ed.line} colors={palette} value={first.stroke?.color ?? "000000"} onPick={(c) => apply({ lineColor: c, ...(first.stroke ? {} : { lineWidth: 1 }) })} />}
          </>
        )}
        {allLine && first?.kind === "line" && <Swatches label={t.tasks.ed.line} colors={palette} value={first.color} onPick={(c) => apply({ lineColor: c })} />}
        <span className="mx-1 h-6 w-px bg-line" />
        <button type="button" onMouseDown={keep} className={btn} disabled={!sel.length} onClick={() => reorder(1)} aria-label={t.tasks.ed.forward} title={t.tasks.ed.forward}>
          <BringToFront className="size-4" />
        </button>
        <button type="button" onMouseDown={keep} className={btn} disabled={!sel.length} onClick={() => reorder(-1)} aria-label={t.tasks.ed.backward} title={t.tasks.ed.backward}>
          <SendToBack className="size-4" />
        </button>
        <button type="button" onMouseDown={keep} className={btn} disabled={grouped ? false : sel.length < 2} onClick={grouped ? ungroupSel : groupSel} aria-label={grouped ? t.tasks.ed.ungroup : t.tasks.ed.group} title={grouped ? t.tasks.ed.ungroup : t.tasks.ed.group}>
          {grouped ? <Ungroup className="size-4" /> : <Group className="size-4" />}
        </button>
        <button type="button" onMouseDown={keep} className={btn} disabled={!sel.length} onClick={duplicate} aria-label={t.tasks.ed.duplicate} title={`${t.tasks.ed.duplicate} (Ctrl+D)`}>
          <Copy className="size-4" />
        </button>
        <button type="button" onMouseDown={keep} className={btn} disabled={!sel.length} onClick={dropSel} aria-label={t.tasks.ed.del} title={`${t.tasks.ed.del} (Delete)`} data-testid="editor-delete">
          <Trash2 className="size-4" />
        </button>
        <button type="button" className="h-8 rounded-md border border-line px-2 text-sm hover:bg-surface-2 disabled:opacity-40" disabled={!slideOv} onClick={resetSlide} data-testid="reset-slide">
          {t.tasks.ed.resetSlide}
        </button>
        <span className="ml-auto text-xs text-muted" role="status" data-testid="save-status">
          {embedded ? "" : statusText}
        </span>
      </div>

      <div className="flex min-h-0 flex-1">
        {!embedded && (
        <aside className="w-44 shrink-0 space-y-2 overflow-y-auto border-r border-line bg-surface p-2">
          {deck.slides.map((_, i) => (
            <Thumb key={i} deck={baseDeck as TypedDeck} base={bases[i]!} ov={state.ov[String(i)]} active={i === index} n={i + 1} onPick={() => setIndex(i)} />
          ))}
        </aside>
        )}
        <div ref={viewport} className="relative flex min-w-0 flex-1 overflow-auto p-6" onPointerDown={onBackDown} data-testid="viewport">
          <div ref={canvas} className="relative m-auto shrink-0 select-none shadow-lg" style={{ width: cw, height: ch }} data-testid="canvas">
            <SlideView deck={baseDeck as TypedDeck} index={index} layout={layout} />
            <div className="absolute inset-0">
              {ordered.map((el) => {
                  const b = pct(el);
                  const w = Math.max(b.w, 1.8);
                  const h = Math.max(b.h, 1.8);
                  const isSel = sel.includes(el.id!);
                  const single = isSel && sel.length === 1 && !editing;
                  return (
                    <div
                      key={el.id}
                      data-eid={el.id}
                      data-kind={el.kind}
                      data-selected={isSel ? "1" : undefined}
                      onPointerDown={(e) => onElementDown(e, el.id!)}
                      onDoubleClick={() => {
                        if (el.kind === "text") {
                          setSel(expand([el.id!]));
                          setEditing(el.id!);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!sel.includes(el.id!)) setSel(expand([el.id!]));
                        setMenu({ x: e.clientX, y: e.clientY });
                      }}
                      style={{
                        position: "absolute",
                        left: `${b.x - (w - b.w) / 2}%`,
                        top: `${b.y - (h - b.h) / 2}%`,
                        width: `${w}%`,
                        height: `${h}%`,
                        transform: el.rot ? `rotate(${el.rot}deg)` : undefined,
                        cursor: isSel ? "move" : "default",
                        outline: isSel ? "2px dashed #ef4444" : "1px dotted rgba(239,68,68,.55)",
                      }}
                      className={isSel ? "" : "hover:outline hover:outline-1 hover:outline-red-400"}
                    >
                      {single && handleEls([el.id!], b)}
                      {single && rotateHandle([el.id!])}
                      {single && (
                        <span data-testid="size-label" style={{ position: "absolute", left: "50%", top: "100%", transform: "translate(-50%, 14px)", whiteSpace: "nowrap", pointerEvents: "none" }} className="rounded bg-red-500 px-1.5 py-0.5 text-[11px] text-white">
                          {Math.round(b.w)}×{Math.round(b.h)}%
                        </span>
                      )}
                    </div>
                  );
                })}
              {frame && !editing && (
                <div data-testid="multi-frame" style={{ position: "absolute", left: `${frame.x}%`, top: `${frame.y}%`, width: `${frame.w}%`, height: `${frame.h}%`, outline: "1px dashed #ef4444", pointerEvents: "none" }}>
                  <div style={{ pointerEvents: "auto" }}>
                    {handleEls(sel, frame)}
                    {rotateHandle(sel)}
                  </div>
                </div>
              )}
              {marquee && <div style={{ position: "absolute", left: `${marquee.x}%`, top: `${marquee.y}%`, width: `${marquee.w}%`, height: `${marquee.h}%`, border: "1px solid #ef4444", background: "rgba(239,68,68,.12)", pointerEvents: "none" }} />}
              {guides.v.map((x) => (
                <div key={`v${x}`} data-testid="guide" style={{ position: "absolute", left: `${x}%`, top: 0, bottom: 0, width: 1, background: GUIDE, pointerEvents: "none" }} />
              ))}
              {guides.h.map((y) => (
                <div key={`h${y}`} data-testid="guide" style={{ position: "absolute", top: `${y}%`, left: 0, right: 0, height: 1, background: GUIDE, pointerEvents: "none" }} />
              ))}
              {editing && byId.get(editing)?.kind === "text" && <RichEditor el={byId.get(editing) as TextEl} cw={cw} api={rich} onDone={(runs) => finishEdit(editing, runs)} />}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-line bg-surface px-3 py-1 text-sm">
        <span data-testid="slide-no">
          {index + 1} / {deck.slides.length}
        </span>
        <span className="ml-auto flex items-center gap-1">
          <button type="button" className={btn} onClick={() => setZoom((z) => clamp(z / 1.1, 0.25, 4))} aria-label="−">
            <Minus className="size-4" />
          </button>
          <span className="w-12 text-center tabular-nums" data-testid="zoom">
            {Math.round(zoom * 100)}%
          </span>
          <button type="button" className={btn} onClick={() => setZoom((z) => clamp(z * 1.1, 0.25, 4))} aria-label="+">
            <Plus className="size-4" />
          </button>
          <button type="button" className="h-8 rounded-md border border-line px-2 hover:bg-surface-2" onClick={() => setZoom(1)}>
            {t.tasks.ed.fit}
          </button>
        </span>
      </div>

      {menu && (
        <div className="fixed z-[110] min-w-44 rounded-lg border border-line bg-surface py-1 shadow-xl" style={{ left: menu.x, top: menu.y }} data-testid="ctx-menu" onPointerDown={(e) => e.stopPropagation()}>
          {menuItems.map(([label, fn, disabled]) => (
            <button
              key={label}
              type="button"
              disabled={disabled}
              onClick={() => {
                fn();
                setMenu(null);
              }}
              className="block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-2 disabled:opacity-40"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
