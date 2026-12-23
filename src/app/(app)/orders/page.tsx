import Link from "next/link";
import { ProductPic } from "@/components/ProductPic";
import { ORDER_CHANNELS, ORDER_STATUSES, type OrderStatus } from "@water-os/validation";
import { ErrorNote, PageTitle, Pager, StatusTag, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtMoney, fmtNumber, getDict, pick } from "@/lib/i18n";
import type { CustomerRow, OrderRow, Page, Product } from "@/lib/types";
import { createOrderAction } from "./actions";

type SP = { status?: string; page?: string; new?: string; error?: string; customerId?: string };

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { lang, t } = await getDict();
  const sp = await searchParams;
  const status = (ORDER_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as OrderStatus) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const qs = new URLSearchParams({ page: String(page), pageSize: "25", ...(status ? { status } : {}) });
  const [data, customers, products] = await Promise.all([
    api<Page<OrderRow>>(`/orders?${qs}`),
    sp.new ? api<Page<CustomerRow>>("/customers?pageSize=100") : null,
    sp.new ? api<Product[]>("/products") : null,
  ]);
  const filterHref = (s?: string) => (s ? `/orders?status=${s}` : "/orders");

  return (
    <>
      <PageTitle action={<Link href={sp.new ? "/orders" : "/orders?new=1"} className="btn-primary">{t.orders.new}</Link>}>{t.nav.orders}</PageTitle>

      {customers && products && (
        <form action={createOrderAction} className="card grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><ErrorNote message={sp.error} /></div>
          <label className="md:col-span-2"><span className="label">{t.orders.customer}</span>
            <select className="field" name="customerId" required defaultValue={sp.customerId ?? ""}>
              <option value="" disabled>—</option>
              {customers.items.map((c) => <option key={c.id} value={c.id}>{pick(lang, c.name, c.nameAr)} · {c.code}</option>)}
            </select>
          </label>
          <label><span className="label">{t.orders.date}</span><input className="field" type="date" name="deliveryDate" required defaultValue={today()} /></label>
          <label><span className="label">{t.orders.slot}</span><input className="field" name="slot" placeholder="8-10" dir="ltr" /></label>
          <label><span className="label">{t.orders.channel}</span>
            <select className="field" name="channel" defaultValue="manual">{ORDER_CHANNELS.map((c) => <option key={c} value={c}>{t.channels[c]}</option>)}</select>
          </label>
          <label><span className="label">{t.orders.notes}</span><input className="field" name="notes" /></label>
          <fieldset className="grid gap-2 md:col-span-2">
            <legend className="label">{t.orders.items}</legend>
            {products.filter((p) => p.active).map((p) => (
              <label key={p.id} className="flex items-center justify-between gap-3 rounded-2xl border border-rule px-3 py-2">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid size-12 flex-none place-items-center rounded-xl bg-tint p-1"><ProductPic product={p} className="h-full w-full" /></span>
                  <span className="min-w-0">{pick(lang, p.name, p.nameAr)} <span className="block text-xs text-mute">{t.common.aed} {fmtMoney(lang, p.unitPrice)}</span></span>
                </span>
                <input className="field w-24 text-center" type="number" min={0} max={10000} name={`qty:${p.id}`} defaultValue={0} aria-label={`${t.orders.qty} ${p.name}`} />
              </label>
            ))}
          </fieldset>
          <div className="md:col-span-2"><button className="btn-primary">{t.orders.create}</button></div>
        </form>
      )}

      <nav className="flex flex-wrap gap-2" aria-label={t.orders.status}>
        {[undefined, ...ORDER_STATUSES].map((s) => (
          <Link key={s ?? "all"} href={filterHref(s)} className={`btn ${s === status ? "border-brand bg-brand text-white" : ""}`}>{s ? t.statuses[s] : t.orders.all}</Link>
        ))}
      </nav>

      <section className="card">
        {data.items.length === 0 ? <p className="text-mute">{t.orders.empty}</p> : (
          <Table head={[t.orders.number, t.orders.customer, t.orders.channel, t.orders.qty, t.orders.date, t.orders.status, t.orders.total]}>
            {data.items.map((o) => (
              <tr key={o.id}>
                <td className="td"><Link href={`/orders/${o.id}`} className="font-semibold hover:underline">{o.orderNumber}</Link></td>
                <td className="td">{pick(lang, o.customer, o.customerAr)}</td>
                <td className="td"><span className="tag">{t.channels[o.channel]}</span></td>
                <td className="td text-end tabular-nums">{fmtNumber(lang, o.quantity)}</td>
                <td className="td whitespace-nowrap">{o.deliveryDate} {o.slot && <span className="text-xs text-mute">· <bdi dir="ltr">{o.slot}</bdi></span>}</td>
                <td className="td"><StatusTag status={o.status} label={t.statuses[o.status]} /></td>
                <td className="td text-end tabular-nums">{fmtMoney(lang, o.totalAmount)}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => `/orders?${new URLSearchParams({ ...(status ? { status } : {}), page: String(p) })}`} labels={t.common} />
    </>
  );
}
