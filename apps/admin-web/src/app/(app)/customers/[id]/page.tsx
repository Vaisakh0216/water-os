import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Kpi, PageTitle, StatusTag, Table } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtMoney, fmtNumber, getDict, pick } from "@/lib/i18n";
import type { CustomerDetail } from "@/lib/types";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { lang, t } = await getDict();
  const { id } = await params;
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

      <section className="card flex flex-wrap items-center gap-5">
        {/* SVG generated on the server from the customer code only. */}
        <div className="size-32 flex-none overflow-hidden rounded-2xl bg-white p-2" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="max-w-md">
          <h2 className="text-lg font-bold">{t.customers.doorQr} · {c.code}</h2>
          <p className="text-sm text-mute">{t.customers.doorQrHint}</p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-lg font-bold">{t.customers.recentOrders}</h2>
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
          <h2 className="mb-3 text-lg font-bold">{t.customers.recentMovements}</h2>
          <Table head={[t.bottles.when, t.orders.product, t.bottles.change]}>
            {c.recentMovements.map((m) => (
              <tr key={m.id}>
                <td className="td text-xs">{new Date(m.occurredAt).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="td">{t.movements[m.type]}<div className="text-xs text-mute">{m.note}</div></td>
                <td className={`td text-end font-bold tabular-nums ${m.quantity < 0 ? "text-bad" : "text-ok"}`} dir="ltr">{m.quantity > 0 ? "+" : ""}{m.quantity}</td>
              </tr>
            ))}
          </Table>
        </section>
      </div>
    </>
  );
}
