"use client";

import { useState } from "react";
import { formatSom } from "@akadembot/shared";

const shortDate = (iso: string) => `${iso.slice(8)}.${iso.slice(5, 7)}`;

/**
 * Kunlik ustunli grafik: bitta koʻrsatkich, bitta oʻq. Manfiy qiymat (zarar)
 * noldan pastga va boshqa rangda. Qiymat ustun ustiga borilganda koʻrinadi,
 * toʻliq raqamlar pastdagi jadvalda.
 */
export function BarChart({ title, total, data, format }: { title: string; total: string; data: { date: string; value: number }[]; format: (n: number) => string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...data.map((d) => d.value));
  const min = Math.min(0, ...data.map((d) => d.value));
  const range = max - min || 1;
  const height = 120;
  const zero = (max / range) * height;
  const step = 300 / data.length;
  const shown = active === null ? null : data[active]!;

  return (
    <figure className="card p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">
          30 kun: <strong className="tabular-nums text-text">{total}</strong>
        </span>
      </figcaption>
      <p className="mt-1 h-5 text-sm tabular-nums" aria-live="polite">
        {shown && (
          <>
            <span className="text-muted">{shortDate(shown.date)}: </span>
            <strong>{format(shown.value)}</strong>
          </>
        )}
      </p>
      <svg viewBox={`0 0 300 ${height + 2}`} preserveAspectRatio="none" className="mt-1 h-32 w-full" role="img" aria-label={`${title}, 30 kun, jami ${total}`} onMouseLeave={() => setActive(null)}>
        {data.map((d, i) => {
          const size = (Math.abs(d.value) / range) * height;
          const x = i * step + 1;
          const width = step - 2;
          const radius = Math.min(2.5, size, width / 2);
          const up = d.value >= 0;
          const end = up ? zero - size : zero + size;
          const sign = up ? 1 : -1;
          // Uchi yumaloq, asosi (nol chizigʻi) tekis.
          const path = `M${x} ${zero} V${end + sign * radius} Q${x} ${end} ${x + radius} ${end} H${x + width - radius} Q${x + width} ${end} ${x + width} ${end + sign * radius} V${zero} Z`;
          return (
            <g key={d.date} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}>
              <rect x={i * step} y={0} width={step} height={height + 2} fill="transparent" />
              {size > 0 && <path d={path} fill={up ? "var(--chart-pos)" : "var(--chart-neg)"} opacity={active === null || active === i ? 1 : 0.45} />}
            </g>
          );
        })}
        <line x1={0} x2={300} y1={zero} y2={zero} stroke="var(--line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="flex justify-between text-xs text-muted">
        <span>{shortDate(data[0]!.date)}</span>
        <span>eng koʻpi: {formatSom(max)}</span>
        <span>{shortDate(data.at(-1)!.date)}</span>
      </p>
    </figure>
  );
}
