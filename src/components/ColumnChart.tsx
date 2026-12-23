"use client";

import { useEffect, useRef, useState } from "react";

/*
 * Daily column chart for the dashboard. One series, or a stack of up to a few.
 * Follows the chart rules: one axis, columns at most 24px wide with a 4px
 * rounded top, a 2px gap between stacked parts, hairline grid, a dashed
 * reference line for the average, a hover/focus tooltip on every column and a
 * table view underneath. Time runs left to right in both languages.
 */

export interface Series { key: string; name: string; color: string }
export interface Point { date: string; values: Record<string, number> }

const H = 220;
const PAD = { top: 14, right: 12, bottom: 26, left: 48 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * pow >= v / 4)! * pow;
  return Math.ceil(v / step) * step;
}

export function ColumnChart({
  points, series, lang, money = false, currency, average, labels,
}: {
  points: Point[];
  series: Series[];
  lang: "en" | "ar";
  money?: boolean;
  currency: string;
  /** Draws a dashed reference line at this value, named in the legend row. */
  average?: { value: number; name: string };
  labels: { showTable: string; date: string; total?: string };
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const locale = lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE";
  const num = (n: number) => n.toLocaleString(locale, money ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : undefined);
  const compact = (n: number) => (n >= 10_000 ? n.toLocaleString(locale, { notation: "compact", maximumFractionDigits: 1 }) : n.toLocaleString(locale));
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const fmt = (n: number) => (money ? `${currency} ${num(n)}` : num(n));

  const totals = points.map((p) => series.reduce((s, x) => s + (p.values[x.key] ?? 0), 0));
  const max = niceMax(Math.max(...totals, average?.value ?? 0));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / Math.max(1, points.length);
  const colW = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const labelEvery = Math.ceil(points.length / Math.max(2, Math.floor(plotW / 64)));

  const tip = active === null ? null : points[active];
  const tipX = active === null ? 0 : PAD.left + band * (active + 0.5);

  return (
    <div className="grid gap-3">
      {(series.length > 1 || average) && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-mute">
          {series.length > 1 && series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-[3px]" style={{ background: s.color }} />{s.name}</li>
          ))}
          {average && (
            <li className="flex items-center gap-1.5">
              <svg width="18" height="6" aria-hidden="true"><line x1="0" y1="3" x2="18" y2="3" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 4" /></svg>
              {average.name} {fmt(average.value)}
            </li>
          )}
        </ul>
      )}
      <div ref={wrap} dir="ltr" className="relative">
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={series.map((s) => s.name).join(", ")}
          tabIndex={0}
          className="block rounded-xl outline-offset-4"
          onFocus={() => setActive((a) => a ?? points.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? points.length) - 1));
            if (e.key === "ArrowRight") setActive((a) => Math.min(points.length - 1, (a ?? -1) + 1));
          }}
          onPointerLeave={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--color-axis)" : "var(--color-grid)"} strokeWidth="1" />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-mute text-[11px] tabular-nums">{compact(t)}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const cx = PAD.left + band * (i + 0.5);
            let base = 0;
            const parts = series.map((s) => ({ s, v: p.values[s.key] ?? 0 })).filter((x) => x.v > 0);
            return (
              <g key={p.date} opacity={active === null || active === i ? 1 : 0.55}>
                {parts.map(({ s, v }, j) => {
                  const top = y(base + v);
                  const bottom = y(base) - (j > 0 ? 2 : 0); // 2px surface gap between stacked parts
                  base += v;
                  const h = Math.max(0, bottom - top);
                  const r = j === parts.length - 1 ? Math.min(4, h, colW / 2) : 0; // rounded data end only
                  const x0 = cx - colW / 2;
                  return (
                    <path
                      key={s.key}
                      fill={s.color}
                      d={`M${x0},${bottom}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + colW - r}Q${x0 + colW},${top} ${x0 + colW},${top + r}V${bottom}Z`}
                    />
                  );
                })}
                {i % labelEvery === 0 && (
                  <text x={cx} y={H - 8} textAnchor="middle" className="fill-mute text-[11px]">{day(p.date)}</text>
                )}
                {/* Hit target: the whole band, taller than the column. */}
                <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} fill="transparent" onPointerEnter={() => setActive(i)} onPointerMove={() => setActive(i)} />
              </g>
            );
          })}
          {average && average.value > 0 && (
            <line x1={PAD.left} x2={width - PAD.right} y1={y(average.value)} y2={y(average.value)} stroke="var(--color-mute)" strokeWidth="1.5" strokeDasharray="6 4" pointerEvents="none" />
          )}
        </svg>
        {tip && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-2xl border border-rule bg-surface px-3 py-2 text-xs shadow-[0_8px_24px_#1b243026]"
            style={{ left: Math.min(Math.max(tipX - 72, 0), width - 150) }}
          >
            <div className="mb-1 text-mute">{longDay(tip.date)}</div>
            {series.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-mute"><span className="inline-block h-0.5 w-3 rounded" style={{ background: s.color }} />{s.name}</span>
                <b className="font-semibold text-ink tabular-nums">{fmt(tip.values[s.key] ?? 0)}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-medium text-brand-deep">{labels.showTable}</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="th">{labels.date}</th>{series.map((s) => <th key={s.key} className="th text-end">{s.name}</th>)}</tr></thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.date}><td className="td py-1.5">{longDay(p.date)}</td>{series.map((s) => <td key={s.key} className="td py-1.5 text-end tabular-nums">{fmt(p.values[s.key] ?? 0)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
