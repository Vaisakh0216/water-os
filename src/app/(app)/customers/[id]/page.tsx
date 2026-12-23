import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { ErrorNote, Kpi, PageTitle, StatusTag, Table } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtMoney, fmtNumber, getDict, pick } from "@/lib/i18n";
import type { CustomerDetail } from "@/lib/types";
import { updateLocationAction } from "../actions";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { lang, t } = await getDict();
  const { id } = await params;
  const { error } = await searchParams;
  const c = await api<CustomerDetail>(`/customers/${id}`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  });
  const qr = await QRCode.toString(`wos:customer:${c.code}`, { type: "svg", margin: 1, color: { dark: "#111111", light: "#ffffff" } });
  return (
    <>
      <Link href="/customers" className="text-sm font-semibold text-mute"><span className="inline-block rtl:rotate-180">←</span> {t.common.back}</Link>
      <PageTitle action={<Link className="btn-primary" href={`/orders?new=1&customerId=${c.id}`}>{t.orders.new}</Link>}>{pick(lang, c.name, c.nameAr)}</PageTitle>
      <p className="-mt-3 text-mute">{c.code} · {t.types[c.type]} · <span dir="ltr">{c.phone}</span> · {c.address}</p>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {c.balances.map((b, i) => (
          <Kpi key={b.productId} hero={i === 0} label={`${t.customers.balances} · ${pick(lang, b.product, b.productAr)}`} value={fmtNumber(lang, b.held)} sub={`${t.bottles.deposit}: ${t.common.aed} ${fmtMoney(lang, b.deposit)}`} />
        ))}
      </div>

      <ErrorNote message={error} />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card flex flex-wrap items-center gap-5">
          {/* SVG generated on the server from the customer code only. */}
          <div className="size-32 flex-none overflow-hidden rounded-2xl bg-white p-2" dangerouslySetInnerHTML={{ __html: qr }} />
          <div className="max-w-md flex-1">
            <h2 className="text-lg font-semibold">{t.customers.doorQr} · {c.code}</h2>
            <p className="text-sm text-mute">{t.customers.doorQrHint}</p>
          </div>
        </section>
        <form action={updateLocationAction} className="card grid content-start gap-3">
          <input type="hidden" name="id" value={c.id} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t.customers.location}</h2>
            {c.latitude != null && c.longitude != null && (
              <a className="text-sm font-semibold underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${c.latitude},${c.longitude}`}>{t.customers.openMap}</a>
            )}
          </div>
          <p className="text-sm text-mute">{c.latitude == null ? t.customers.locationNone : t.customers.locationUse}</p>
          <div className="grid grid-cols-2 gap-3">
            <label><span className="label">{t.customers.latitude}</span><input className="field" name="latitude" inputMode="decimal" required dir="ltr" defaultValue={c.latitude ?? ""} placeholder="25.2048" /></label>
            <label><span className="label">{t.customers.longitude}</span><input className="field" name="longitude" inputMode="decimal" required dir="ltr" defaultValue={c.longitude ?? ""} placeholder="55.2708" /></label>
          </div>
          <button className="btn w-fit">{t.customers.saveLocation}</button>
        </form>
      </div>

      <section className="card">
        <h2 className="mb-3 text-lg font-semibold">{t.customers.plans}</h2>
        {c.plans.length === 0 ? <p className="text-sm text-mute">{t.customers.plansNone}</p> : (
          <ul className="grid gap-2">
            {c.plans.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface px-4 py-3 text-sm">
                <span><b>{p.quantity} × {pick(lang, p.product, p.productAr)}</b> · {t.customers.every} {p.everyWeeks} {t.customers.weeks} · {t.customers.weekdays[p.weekday]}{p.slot && <> · <bdi dir="ltr">{p.slot}</bdi></>}</span>
                <span className={`tag ${p.active ? "bg-brand-soft text-brand-deep" : ""}`}>{p.active ? `${t.customers.nextOn}: ${p.nextDate}` : t.customers.paused}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">{t.customers.recentOrders}</h2>
          <Table head={[t.orders.number, t.orders.date, t.orders.status, t.orders.total]}>
            {c.recentOrders.map((o) => (
              <tr key={o.id}>
                <td className="td"><Link href={`/orders/${o.id}`} className="font-semibold hover:underline">{o.orderNumber}</Link></td>
                <td className="td">{o.deliveryDate}</td>
                <td className="td"><StatusTag status={o.status} label={t.statuses[o.status]} /></td>
                <td className="td text-end tabular-nums">{fmtMoney(lang, o.totalAmount)}</td>
              </tr>
            ))}
          </Table>
        </section>
        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">{t.customers.recentMovements}</h2>
          <Table head={[t.bottles.when, t.orders.product, t.bottles.change]}>
            {c.recentMovements.map((m) => (
              <tr key={m.id}>
                <td className="td text-xs">{new Date(m.occurredAt).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" })}</td>
                <td className="td">{t.movements[m.type]}<div className="text-xs text-mute">{m.note}</div></td>
                <td className={`td text-end font-semibold tabular-nums ${m.quantity < 0 ? "text-bad" : "text-ok"}`} dir="ltr">{m.quantity > 0 ? "+" : ""}{m.quantity}</td>
              </tr>
            ))}
          </Table>
        </section>
      </div>
    </>
  );
}
