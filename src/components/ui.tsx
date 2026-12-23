import Link from "next/link";
import type { OrderStatus } from "@water-os/validation";

export function PageTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[clamp(24px,2.6vw,32px)] leading-tight font-semibold tracking-tight">{children}</h1>
      {action}
    </div>
  );
}

export function Kpi({ label, value, sub, hero = false }: { label: string; value: React.ReactNode; sub?: React.ReactNode; hero?: boolean }) {
  return (
    <div className={`rounded-[28px] p-5 ${hero ? "bg-brand text-white shadow-[0_12px_30px_#3b8fd640]" : "border border-rule bg-surface"}`}>
      <div className={`text-[13px] ${hero ? "text-white/85" : "text-mute"}`}>{label}</div>
      <div className="my-1 text-3xl font-semibold tracking-tight">{value}</div>
      {sub && <div className={`text-[13px] font-medium ${hero ? "text-white/85" : "text-mute"}`}>{sub}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  new: "bg-chip",
  scheduled: "bg-brand-soft text-brand-deep",
  out_for_delivery: "bg-brand text-white",
  delivered: "bg-ok-soft text-ok",
  failed: "bg-bad-soft text-bad",
  cancelled: "bg-chip text-mute line-through",
};

export function StatusTag({ status, label }: { status: OrderStatus; label: string }) {
  return <span className={`tag ${STATUS_STYLE[status]}`}>{label}</span>;
}

export function ErrorNote({ message }: { message?: string }) {
  if (!message) return null;
  return <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{message}</p>;
}

export function Pager({ page, pageSize, total, href, labels }: { page: number; pageSize: number; total: number; href: (p: number) => string; labels: { previous: string; next: string; page: string; of: string } }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      {page > 1 ? <Link className="btn" href={href(page - 1)}>{labels.previous}</Link> : <span />}
      <span className="text-mute">{labels.page} {page} {labels.of} {pages}</span>
      {page < pages ? <Link className="btn" href={href(page + 1)}>{labels.next}</Link> : <span />}
    </div>
  );
}

export function Table({ head, children }: { head: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead><tr>{head.map((h, i) => <th key={i} className="th">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
