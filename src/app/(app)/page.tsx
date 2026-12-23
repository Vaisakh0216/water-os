import Link from "next/link";
import { ANALYTICS_PERIODS, type FailureReason, type OrderChannel, type OrderStatus } from "@water-os/validation";
import { ColumnChart } from "@/components/ColumnChart";
import { BarList, Delta, Panel, Sparkline, StatTile } from "@/components/analytics";
import { ProductPic } from "@/components/ProductPic";
import { PageTitle } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtMoney, fmtNumber, getDict, pick } from "@/lib/i18n";

interface Summary {
  today: { planned: number; delivered: number; failed: number; outForDelivery: number; revenue: string };
  bottles: { withCustomers: number; collectedToday: number };
  customers: { active: number };
  byStatus: { status: OrderStatus; n: number }[];
}

interface Totals {
  revenue: string; delivered: number; failed: number; orders: number; onTime: number; withSlot: number; units: number;
  newCustomers: number; deliveredFull: number; collectedEmpty: number;
}

interface Analytics {
  range: { from: string; to: string; days: number };
  current: Totals;
  previous: Totals;
  daily: { date: string; revenue: string; delivered: number; failed: number }[];
  channels: { channel: OrderChannel; orders: number; revenue: string }[];
  products: { id: string; sku: string; name: string; nameAr: string | null; sizeLitres: string; isReturnable: boolean; imageVersion: number | null; units: number; revenue: string }[];
  failureReasons: { reason: FailureReason; n: number }[];
  topCustomers: { id: string; code: string; name: string; nameAr: string | null; type: "household" | "corporate" | "hotel" | "distributor"; orders: number; revenue: string }[];
  areas: { area: string; orders: number; revenue: string }[];
  standing: { bottlesOut: number; depositsHeld: string; activePlans: number; activeCustomers: number; vanShortage: string };
}

const rate = (a: number, b: number) => (b > 0 ? a / b : 0);
const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { lang, t } = await getDict();
  const sp = await searchParams;
  const days = (ANALYTICS_PERIODS as readonly number[]).includes(Number(sp.days)) ? Number(sp.days) : 30;
  const [s, a] = await Promise.all([
    api<Summary>("/dashboard/summary"),
    // Drivers may not see business analytics; they get today's numbers only.
    api<Analytics>(`/dashboard/analytics?days=${days}`).catch((e) => {
      if (e instanceof ApiError && e.status === 403) return null;
      throw e;
    }),
  ]);
  const aed = t.common.aed;
  const money = (n: number | string) => `${aed} ${fmtMoney(lang, n)}`;
  const wholeMoney = (n: number | string) => `${aed} ${Number(n).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { maximumFractionDigits: 0 })}`;
  const vs = t.analytics.vsPrevious(days);
  const A = t.analytics;

  const today = (
    <section className="card flex flex-wrap items-center gap-x-8 gap-y-3 p-5">
      <h2 className="text-base font-semibold">{A.today}</h2>
      {[
        [A.todayPlanned, s.today.planned],
        [A.todayOut, s.today.outForDelivery],
        [A.todayDelivered, s.today.delivered],
        [A.todayFailed, s.today.failed],
      ].map(([label, n]) => (
        <div key={String(label)} className="flex items-baseline gap-2">
          <b className="text-2xl font-semibold">{fmtNumber(lang, n as number)}</b>
          <span className="text-sm text-mute">{label}</span>
        </div>
      ))}
      <span className="text-sm text-mute">{money(s.today.revenue)}</span>
      <Link href="/dispatch" className="btn ms-auto min-h-10">{A.openDispatch}</Link>
    </section>
  );

  if (!a) {
    return (
      <>
        <PageTitle>{t.nav.overview}</PageTitle>
        {today}
      </>
    );
  }

  const c = a.current, p = a.previous;
  const success = rate(c.delivered, c.delivered + c.failed), successBefore = rate(p.delivered, p.delivered + p.failed);
  const onTime = rate(c.onTime, c.withSlot), onTimeBefore = rate(p.onTime, p.withSlot);
  const avg = rate(Number(c.revenue), c.delivered), avgBefore = rate(Number(p.revenue), p.delivered);
  const returned = rate(c.collectedEmpty, c.deliveredFull);
  const dailyRevenue = a.daily.map((d) => Number(d.revenue));
  const dailyAverage = dailyRevenue.reduce((x, y) => x + y, 0) / Math.max(1, dailyRevenue.length);

  return (
    <>
      <PageTitle>{t.nav.overview}</PageTitle>

      <nav className="flex flex-wrap items-center gap-2" aria-label={A.period}>
        {ANALYTICS_PERIODS.map((n) => (
          <Link key={n} href={`/?days=${n}`} aria-current={n === days ? "page" : undefined} className={`chip ${n === days ? "border-brand bg-brand text-white" : ""}`}>
            {A.days(n)}
          </Link>
        ))}
        <span className="text-xs text-mute" dir="ltr">{a.range.from} → {a.range.to}</span>
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
        <section className="grid content-between gap-3 rounded-[28px] bg-brand p-6 text-white shadow-[0_12px_30px_#3b8fd640]">
          <div>
            <p className="text-sm text-white/85">{A.revenue} · {A.days(days)}</p>
            <p className="mt-1 text-[clamp(40px,4.4vw,56px)] leading-none font-semibold tracking-tight">{wholeMoney(c.revenue)}</p>
          </div>
          <Sparkline values={dailyRevenue} className="h-auto w-full" color="#fff" />
          <Delta now={Number(c.revenue)} before={Number(p.revenue)} label={vs} noChange={A.noChange} onBrand />
        </section>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
          <StatTile label={A.deliveries} value={fmtNumber(lang, c.delivered)} delta={<Delta now={c.delivered} before={p.delivered} label={vs} noChange={A.noChange} />} />
          <StatTile label={A.successRate} hint={A.successHint} value={pct(success)} delta={<Delta now={success} before={successBefore} points pointUnit={A.pt} label={vs} noChange={A.noChange} />} />
          <StatTile label={A.onTime} hint={A.onTimeHint} value={pct(onTime)} delta={<Delta now={onTime} before={onTimeBefore} points pointUnit={A.pt} label={vs} noChange={A.noChange} />} />
          <StatTile label={A.avgOrder} value={money(avg)} delta={<Delta now={avg} before={avgBefore} label={vs} noChange={A.noChange} />} />
          <StatTile label={A.newCustomers} value={fmtNumber(lang, c.newCustomers)} delta={<Delta now={c.newCustomers} before={p.newCustomers} label={vs} noChange={A.noChange} />} />
          <StatTile label={A.activePlans} value={fmtNumber(lang, a.standing.activePlans)} delta={<p className="text-xs text-mute">{fmtNumber(lang, a.standing.activeCustomers)} {t.overview.customers.toLowerCase()}</p>} />
        </div>
      </div>

      {today}

      {c.orders === 0 ? <p className="card text-mute">{A.noData}</p> : (
        <>
          <Panel title={A.revenueByDay}>
            <ColumnChart
              lang={lang}
              money
              currency={aed}
              points={a.daily.map((d) => ({ date: d.date, values: { revenue: Number(d.revenue) } }))}
              series={[{ key: "revenue", name: A.revenue, color: "var(--color-brand)" }]}
              average={{ value: dailyAverage, name: A.average }}
              labels={{ showTable: A.showTable, date: A.date }}
            />
          </Panel>

          <Panel title={A.deliveriesByDay}>
            <ColumnChart
              lang={lang}
              currency={aed}
              points={a.daily.map((d) => ({ date: d.date, values: { delivered: d.delivered, failed: d.failed } }))}
              series={[
                { key: "delivered", name: A.delivered, color: "var(--color-brand)" },
                { key: "failed", name: A.failed, color: "var(--color-critical)" },
              ]}
              labels={{ showTable: A.showTable, date: A.date }}
            />
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={A.topProducts}>
              <BarList
                empty={A.noData}
                rows={a.products.map((x) => ({
                  key: x.id,
                  label: pick(lang, x.name, x.nameAr),
                  lead: <span className="grid size-9 flex-none place-items-center rounded-xl bg-tint p-1"><ProductPic product={x} className="h-full w-full" /></span>,
                  value: Number(x.revenue),
                  display: wholeMoney(x.revenue),
                  title: `${pick(lang, x.name, x.nameAr)}: ${money(x.revenue)} · ${fmtNumber(lang, x.units)} ${A.units}`,
                }))}
              />
            </Panel>
            <Panel title={A.byChannel}>
              <BarList
                empty={A.noData}
                rows={a.channels.map((x) => ({
                  key: x.channel,
                  label: t.channels[x.channel],
                  value: x.orders,
                  display: fmtNumber(lang, x.orders),
                  title: `${t.channels[x.channel]}: ${fmtNumber(lang, x.orders)} ${A.orders} · ${money(x.revenue)}`,
                }))}
              />
            </Panel>
            <Panel title={A.byArea}>
              <BarList
                empty={A.noData}
                rows={a.areas.map((x) => ({
                  key: x.area,
                  label: x.area,
                  value: Number(x.revenue),
                  display: wholeMoney(x.revenue),
                  title: `${x.area}: ${money(x.revenue)} · ${fmtNumber(lang, x.orders)} ${A.orders}`,
                }))}
              />
            </Panel>
            <Panel title={A.failureReasons}>
              <BarList
                empty={A.noFailures}
                color="var(--color-critical)"
                rows={a.failureReasons.map((x) => ({
                  key: x.reason,
                  label: t.reasons[x.reason],
                  value: x.n,
                  display: fmtNumber(lang, x.n),
                  title: `${t.reasons[x.reason]}: ${fmtNumber(lang, x.n)}`,
                }))}
              />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Panel title={A.topCustomers}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr><th className="th">{A.customer}</th><th className="th text-end">{t.nav.orders}</th><th className="th text-end">{A.revenue}</th></tr></thead>
                  <tbody>
                    {a.topCustomers.map((x) => (
                      <tr key={x.id}>
                        <td className="td"><Link href={`/customers/${x.id}`} className="font-medium hover:underline">{pick(lang, x.name, x.nameAr)}</Link><span className="block text-xs text-mute">{t.types[x.type]} · <bdi dir="ltr">{x.code}</bdi></span></td>
                        <td className="td text-end tabular-nums">{fmtNumber(lang, x.orders)}</td>
                        <td className="td text-end tabular-nums">{money(x.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel title={A.bottles}>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-tint p-4"><div className="text-xs text-mute">{A.bottlesOut}</div><b className="text-2xl font-semibold">{fmtNumber(lang, a.standing.bottlesOut)}</b></div>
                <div className="rounded-2xl bg-tint p-4"><div className="text-xs text-mute">{A.depositsHeld}</div><b className="text-2xl font-semibold">{wholeMoney(a.standing.depositsHeld)}</b></div>
                <div className="col-span-2 rounded-2xl bg-tint p-4">
                  <div className="flex items-baseline justify-between gap-2"><span className="text-xs text-mute">{A.returnRate}</span><b className="text-2xl font-semibold">{pct(returned)}</b></div>
                  {/* Meter: the track is a lighter step of the same blue. */}
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-soft"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, returned * 100)}%` }} /></div>
                  <p className="mt-1.5 text-xs text-mute">{A.returnRateHint(fmtNumber(lang, c.collectedEmpty), fmtNumber(lang, c.deliveredFull))}</p>
                </div>
                <div className={`col-span-2 rounded-2xl p-4 ${Number(a.standing.vanShortage) > 0 ? "bg-bad-soft" : "bg-tint"}`}>
                  <div className="flex items-baseline justify-between gap-2"><span className="text-xs text-mute">{A.vanShortage}</span><b className={`text-xl font-semibold ${Number(a.standing.vanShortage) > 0 ? "text-bad-ink" : ""}`}>{money(a.standing.vanShortage)}</b></div>
                </div>
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
