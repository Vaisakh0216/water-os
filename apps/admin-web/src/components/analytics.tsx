import type { ReactNode } from "react";

/*
 * Server-rendered pieces of the dashboard: stat tiles with a delta, a sparkline,
 * and a horizontal bar list. Text always uses the text colours; colour only
 * marks the bars and lines.
 */

/** Change against the previous period. `goodWhenUp` decides whether up is green or red. */
export function Delta({ now, before, goodWhenUp = true, label, noChange, onBrand = false, points = false, pointUnit = "pt" }: {
  now: number; before: number; goodWhenUp?: boolean; label: string; noChange: string; onBrand?: boolean;
  /** Show the change in percentage points (for rates) instead of a percent of the old value. */
  points?: boolean;
  pointUnit?: string;
}) {
  const diff = points ? (now - before) * 100 : before === 0 ? (now === 0 ? 0 : 100) : ((now - before) / before) * 100;
  const rounded = Math.round(diff * 10) / 10;
  if (rounded === 0) return <p className={`text-xs ${onBrand ? "text-white/80" : "text-mute"}`}>{noChange} · {label}</p>;
  const up = rounded > 0;
  const good = up === goodWhenUp;
  const tone = onBrand ? "bg-white/20 text-white" : good ? "bg-ok-soft text-ok-ink" : "bg-bad-soft text-bad-ink";
  return (
    <p className={`flex flex-wrap items-center gap-1.5 text-xs ${onBrand ? "text-white/80" : "text-mute"}`}>
      <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold ${tone}`} dir="ltr">
        <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true"><path d={up ? "M6 2l4 5H2z" : "M6 10L2 5h8z"} fill="currentColor" /></svg>
        {up ? "+" : "−"}{Math.abs(rounded).toLocaleString("en", { maximumFractionDigits: 1 })}{points ? ` ${pointUnit}` : "%"}
      </span>
      {label}
    </p>
  );
}

export function StatTile({ label, value, hint, delta }: { label: string; value: ReactNode; hint?: string; delta?: ReactNode }) {
  return (
    <div className="grid content-start gap-1 rounded-[28px] border border-rule bg-surface p-5">
      <div className="text-[13px] text-mute" title={hint}>{label}</div>
      <div className="text-[28px] leading-tight font-semibold tracking-tight">{value}</div>
      {delta}
    </div>
  );
}

/** A small trend line. The last point is marked. */
export function Sparkline({ values, className = "", color = "currentColor" }: { values: number[]; className?: string; color?: string }) {
  if (values.length < 2) return null;
  const w = 160, h = 40, max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 8) + 4, h - 4 - (v / max) * (h - 8)] as const);
  const last = pts[pts.length - 1]!;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden="true" >
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" opacity="0.7" />
      <circle cx={last[0]} cy={last[1]} r="4" fill={color} />
    </svg>
  );
}

export interface BarRow { key: string; label: ReactNode; value: number; display: string; title: string; lead?: ReactNode }

/** Horizontal bars, longest first, each with its value at the tip. */
export function BarList({ rows, color = "var(--color-brand)", empty }: { rows: BarRow[]; color?: string; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-mute">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto] items-center gap-3" title={r.title} aria-label={r.title}>
          <span className="flex min-w-0 items-center gap-2 text-sm">
            {r.lead}
            <span className="truncate">{r.label}</span>
          </span>
          <span className="h-3 overflow-hidden">
            <span className="block h-3 rounded-e-[4px] hover:brightness-110" style={{ width: `${Math.max(1, (r.value / max) * 100)}%`, background: color }} />
          </span>
          <span className="text-end text-sm font-medium tabular-nums">{r.display}</span>
        </li>
      ))}
    </ul>
  );
}

export function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="card grid content-start gap-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
