import Link from "next/link";
import { Kpi, PageTitle, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtMoney, fmtNumber, getDict, pick } from "@/lib/i18n";
import type { Movement, Page } from "@/lib/types";

interface Summary { byProduct: { productId: string; product: string; productAr: string | null; withCustomers: number; depositHeld: string; deliveredToday: number; collectedToday: number; writtenOff: number }[] }
interface Balance { customerId: string; code: string; name: string; nameAr: string | null; held: number; deposit: string; lastMovement: string }

export default async function BottlesPage() {
  const { lang, t } = await getDict();
  const [summary, balances, moves] = await Promise.all([
    api<Summary>("/bottles/summary"),
    api<Page<Balance>>("/bottles/balances?pageSize=20"),
    api<Page<Movement>>("/bottles/movements?pageSize=20"),
  ]);
  const dt = (s: string) => new Date(s).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" });
  return (
    <>
      <PageTitle>{t.nav.bottles}</PageTitle>
      {summary.byProduct.map((p) => (
        <section key={p.productId} className="grid gap-3">
          <h2 className="font-semibold">{t.bottles.title} · {pick(lang, p.product, p.productAr)}</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
            <Kpi hero label={t.bottles.withCustomers} value={fmtNumber(lang, p.withCustomers)} />
            <Kpi label={t.bottles.deposit} value={`${t.common.aed} ${fmtMoney(lang, p.depositHeld)}`} />
            <Kpi label={t.bottles.deliveredToday} value={fmtNumber(lang, p.deliveredToday)} />
            <Kpi label={t.bottles.collectedToday} value={fmtNumber(lang, p.collectedToday)} />
            <Kpi label={t.bottles.writtenOff} value={fmtNumber(lang, p.writtenOff)} />
          </div>
        </section>
      ))}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">{t.bottles.balances}</h2>
          <Table head={[t.orders.customer, t.customers.held, t.bottles.deposit]}>
            {balances.items.map((b) => (
              <tr key={b.customerId}>
                <td className="td"><Link href={`/customers/${b.customerId}`} className="font-semibold hover:underline">{pick(lang, b.name, b.nameAr)}</Link><div className="text-xs text-mute">{b.code}</div></td>
                <td className="td text-end font-semibold tabular-nums">{fmtNumber(lang, b.held)}</td>
                <td className="td text-end tabular-nums">{fmtMoney(lang, b.deposit)}</td>
              </tr>
            ))}
          </Table>
        </section>
        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">{t.bottles.movements}</h2>
          <Table head={[t.bottles.when, t.orders.customer, t.bottles.change]}>
            {moves.items.map((m) => (
              <tr key={m.id}>
                <td className="td text-xs whitespace-nowrap">{dt(m.occurredAt)}</td>
                <td className="td">{pick(lang, m.customer ?? "", m.customerAr)}<div className="text-xs text-mute">{t.movements[m.type]}</div></td>
                <td className={`td text-end font-semibold tabular-nums ${m.quantity < 0 ? "text-bad" : "text-ok"}`} dir="ltr">{m.quantity > 0 ? "+" : ""}{m.quantity}</td>
              </tr>
            ))}
          </Table>
        </section>
      </div>
    </>
  );
}
