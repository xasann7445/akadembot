"use client";

import { useCallback, useRef, useState } from "react";
import { MoreHorizontal, Table2 } from "lucide-react";
import { formatSom, type AdminOverviewDto, type AdminPoint } from "@akadembot/shared";
import { RangePicker } from "./shell";

const SERIES = [
  { key: "users", label: "Foydalanuvchilar", color: "var(--series-1)" },
  { key: "revenue", label: "Tushum", color: "var(--series-2)" },
  { key: "jobs", label: "Ishlar", color: "var(--series-3)" },
] as const;
type Key = (typeof SERIES)[number]["key"];

const PAD = { left: 52, right: 74, top: 18, bottom: 28 };

/** Grafik konteyner kengligida chiziladi (1 birlik = 1px): telefonda ham yozuvlar kichrayib ketmaydi. */
function useWidth() {
  const [width, setWidth] = useState(800);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!node) return;
    observer.current = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width));
    });
    observer.current.observe(node);
  }, []);
  return [width, ref] as const;
}

const cumulative = (points: AdminPoint[], key: Key) => {
  let sum = 0;
  return points.map((p) => (sum += p[key]));
};

/** Har nuqtada: shu paytgacha yigʻindi oldingi davrning shu paytigacha yigʻindisidan necha foiz farq qiladi. Baza 0 boʻlsa null. */
function percents(data: AdminOverviewDto, key: Key): (number | null)[] {
  const now = cumulative(data.points, key);
  const before = cumulative(data.previousPoints, key);
  return now.map((v, i) => (before[i] ? (v / before[i]! - 1) * 100 : null));
}

/** Silliq chiziq: qoʻshni nuqtalar oʻrtasidan oʻtuvchi kubik egri chiziq. */
function path(points: [number, number][]) {
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`;
      const [px, py] = points[i - 1]!;
      const mid = (px + x) / 2;
      return `C${mid},${py} ${mid},${y} ${x},${y}`;
    })
    .join(" ");
}

function niceStep(max: number) {
  const power = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= max) ?? max;
}

const label = (iso: string, hourly: boolean) => {
  // Toshkent vaqti (UTC+5)
  const d = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  const two = (n: number) => String(n).padStart(2, "0");
  return hourly ? `${two(d.getUTCHours())}:00` : `${two(d.getUTCDate())}.${two(d.getUTCMonth() + 1)}`;
};
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v) >= 100 ? Math.round(Math.abs(v)) : Math.abs(Math.round(v * 10) / 10)}%`;

export function Trends({ data, reload }: { data: AdminOverviewDto; reload: () => unknown }) {
  const [table, setTable] = useState(false);
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const hourly = data.range === "today";
  const [W, chartRef] = useWidth();
  const H = W < 500 ? 230 : 280;

  const pct = Object.fromEntries(SERIES.map((s) => [s.key, percents(data, s.key)])) as Record<Key, (number | null)[]>;
  const comparable = SERIES.some((s) => pct[s.key].some((v) => v !== null));
  // Oldingi davrda maʼlumot boʻlmasa foiz yoʻq: chiziqlar yigʻindini koʻrsatadi, har biri oʻz eng katta qiymatiga nisbatan.
  const values = Object.fromEntries(
    SERIES.map((s) => {
      if (comparable) return [s.key, pct[s.key]];
      const sums = cumulative(data.points, s.key);
      const max = sums.at(-1) ?? 0;
      return [s.key, sums.map((v) => (max ? (v / max) * 100 : null))];
    }),
  ) as Record<Key, (number | null)[]>;
  const all = SERIES.flatMap((s) => values[s.key].filter((v): v is number => v !== null));
  const empty = all.length === 0 || data.points.every((p) => !p.users && !p.revenue && !p.jobs);

  const top = comparable ? niceStep(Math.max(10, ...all.map(Math.abs))) : 100;
  const low = comparable ? -top : 0;
  const ticks = comparable ? [top, top / 2, 0, -top / 2, -top] : [100, 50, 0];
  const n = data.points.length;
  const x = (i: number) => PAD.left + (n < 2 ? 0 : (i / (n - 1)) * (W - PAD.left - PAD.right));
  const y = (v: number) => PAD.top + ((top - v) / (top - low)) * (H - PAD.top - PAD.bottom);
  const every = Math.ceil(n / Math.max(2, Math.floor((W - PAD.left - PAD.right) / 72)));

  const total = (key: Key) => cumulative(data.points, key).at(-1) ?? 0;
  const ends = SERIES.flatMap((s) => {
    const i = values[s.key].reduce<number>((last, v, k) => (v === null ? last : k), -1);
    if (i < 0) return [];
    const v = values[s.key][i]!;
    return [{ ...s, i, at: y(v), text: comparable ? signed(v) : formatSom(total(s.key)) }];
  }).sort((a, b) => a.at - b.at);
  // Oxiridagi yorliqlar bir-birining ustiga tushmasin.
  const labels = ends.map((e) => e.at);
  for (let i = 1; i < labels.length; i++) labels[i] = Math.max(labels[i]!, labels[i - 1]! + 16);

  const pill = "btn rounded-full border border-line bg-surface font-medium";
  return (
    <section className="card p-5 sm:p-7" data-testid="admin-trends">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-semibold">Trendlar</h2>
        <div className="relative">
          <button type="button" aria-label="Trendlar menyusi" aria-expanded={menu} onClick={() => setMenu(!menu)} className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2">
            <MoreHorizontal className="size-5" aria-hidden="true" />
          </button>
          {menu && (
            <div className="admin-rise absolute left-0 top-12 z-10 w-40 rounded-2xl border border-line bg-surface p-1">
              <button
                type="button"
                className="flex min-h-11 w-full items-center rounded-xl px-3 text-sm hover:bg-surface-2"
                onClick={() => {
                  setMenu(false);
                  void reload();
                }}
              >
                Yangilash
              </button>
            </div>
          )}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" aria-pressed={table} onClick={() => setTable(!table)} className={`${pill} ${table ? "!bg-brand-soft text-brand-strong" : ""}`} data-testid="admin-trends-table-toggle">
            <Table2 className="size-4" aria-hidden="true" />
            Jadval
          </button>
          <RangePicker icon={false} testId="admin-trends-range" />
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: s.color }} aria-hidden="true" />
            {s.label}
          </li>
        ))}
      </ul>

      {table ? (
        <div className="mt-4 max-h-96 overflow-auto">
          <table className="w-full text-sm tabular-nums" data-testid="admin-trends-table">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-2 pr-3 font-medium">{hourly ? "Soat" : "Sana"}</th>
                {SERIES.map((s) => (
                  <th key={s.key} className="py-2 pl-3 text-right font-medium">
                    {s.key === "revenue" ? "Tushum, soʻm" : s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...data.points].reverse().map((p) => (
                <tr key={p.at} className="border-t border-line">
                  <td className="py-2 pr-3">{label(p.at, hourly)}</td>
                  {SERIES.map((s) => (
                    <td key={s.key} className="py-2 pl-3 text-right">
                      {formatSom(p[s.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : empty ? (
        <p className="grid min-h-48 place-items-center text-center text-muted" data-testid="admin-trends-empty">
          Bu davrda hali maʼlumot yoʻq.
        </p>
      ) : (
        <div className="relative mt-4" ref={chartRef}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full touch-pan-y select-none"
            role="img"
            aria-label="Trendlar grafigi"
            onPointerLeave={() => setHover(null)}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const px = ((e.clientX - box.left) / box.width) * W;
              setHover(Math.min(n - 1, Math.max(0, Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (n - 1)))));
            }}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" />
                {comparable && (
                  <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">
                    {signed(t)}
                  </text>
                )}
              </g>
            ))}
            {data.points.map((p, i) =>
              i % every === 0 ? (
                <text key={p.at} x={x(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--muted)">
                  {label(p.at, hourly)}
                </text>
              ) : null,
            )}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--muted)" strokeDasharray="3 3" opacity="0.6" />}
            {SERIES.map((s) => {
              const points = values[s.key].flatMap((v, i): [number, number][] => (v === null ? [] : [[x(i), y(v)]]));
              return points.length ? <path key={`${s.key}-${data.range}`} className="admin-draw" pathLength={1} d={path(points)} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" /> : null;
            })}
            {ends.map((e, k) => (
              <g key={e.key}>
                <circle cx={x(e.i)} cy={e.at} r="4.5" fill={e.color} />
                <text x={x(e.i) + 9} y={labels[k]! + 4} fontSize="12" fontWeight="600" fill="var(--text)">
                  {e.text}
                </text>
              </g>
            ))}
          </svg>
          {hover !== null && data.points[hover] && (
            <div className="pointer-events-none absolute top-0 z-10 min-w-40 rounded-2xl border border-line bg-surface p-3 text-xs" style={x(hover) < W / 2 ? { left: `calc(${(x(hover) / W) * 100}% + 12px)` } : { right: `calc(${100 - (x(hover) / W) * 100}% + 12px)` }}>
              <p className="mb-1 text-muted">{label(data.points[hover]!.at, hourly)}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="flex items-center gap-2 py-0.5">
                  <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                  <span className="flex-1">{s.label}</span>
                  <span className="font-semibold tabular-nums">{formatSom(data.points[hover]![s.key])}</span>
                </p>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">{comparable ? "Foiz: oldingi teng davrning shu nuqtagacha boʻlgan yigʻindisiga nisbatan." : "Oldingi davrda maʼlumot yoʻq: chiziqlar davr boshidan yigʻindini koʻrsatadi, har biri oʻz miqyosida."}</p>
        </div>
      )}
    </section>
  );
}
