import { Kpi, PageTitle, StatusTag } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtMoney, fmtNumber, getDict } from "@/lib/i18n";
import type { OrderStatus } from "@water-os/validation";

interface Summary {
  today: { planned: number; delivered: number; failed: number; outForDelivery: number; revenue: string };
  bottles: { withCustomers: number; collectedToday: number };
  customers: { active: number };
  byStatus: { status: OrderStatus; n: number }[];
}

export default async function OverviewPage() {
  const { lang, t } = await getDict();
  const s = await api<Summary>("/dashboard/summary");
  const max = Math.max(1, ...s.byStatus.map((b) => b.n));
  return (
    <>
      <PageTitle>{t.nav.overview}</PageTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <Kpi hero label={t.overview.delivered} value={fmtNumber(lang, s.today.delivered)} sub={`${t.overview.planned}: ${fmtNumber(lang, s.today.planned)}`} />
        <Kpi label={t.overview.bottles} value={fmtNumber(lang, s.bottles.withCustomers)} sub={`${t.overview.collected}: ${fmtNumber(lang, s.bottles.collectedToday)}`} />
        <Kpi label={t.overview.revenue} value={`${t.common.aed} ${fmtMoney(lang, s.today.revenue)}`} />
        <Kpi label={t.overview.customers} value={fmtNumber(lang, s.customers.active)} sub={`${t.overview.failed}: ${fmtNumber(lang, s.today.failed)}`} />
      </div>
      <section className="card">
        <h2 className="mb-4 text-lg font-semibold">{t.overview.byStatus}</h2>
        {s.byStatus.length === 0 ? <p className="text-mute">{t.overview.none}</p> : (
          <div className="grid gap-3">
            {s.byStatus.map((b) => (
              <div key={b.status} className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)_auto] items-center gap-3">
                <StatusTag status={b.status} label={t.statuses[b.status]} />
                <div className="h-3 overflow-hidden rounded-lg bg-tint"><div className="h-full rounded-lg bg-brand" style={{ width: `${(b.n / max) * 100}%` }} /></div>
                <b>{fmtNumber(lang, b.n)}</b>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
