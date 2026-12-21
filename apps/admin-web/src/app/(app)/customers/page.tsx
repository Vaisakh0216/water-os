import Link from "next/link";
import { CUSTOMER_TYPES } from "@water-os/validation";
import { ErrorNote, PageTitle, Pager, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtNumber, getDict, pick } from "@/lib/i18n";
import type { CustomerRow, Page } from "@/lib/types";
import { createCustomerAction } from "./actions";

type SP = { search?: string; type?: string; page?: string; new?: string; error?: string };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { lang, t } = await getDict();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const qs = new URLSearchParams({ page: String(page), pageSize: "25" });
  if (sp.search) qs.set("search", sp.search);
  if (sp.type && (CUSTOMER_TYPES as readonly string[]).includes(sp.type)) qs.set("type", sp.type);
  const data = await api<Page<CustomerRow>>(`/customers?${qs}`);
  const href = (p: number) => `/customers?${new URLSearchParams({ ...(sp.search ? { search: sp.search } : {}), ...(sp.type ? { type: sp.type } : {}), page: String(p) })}`;

  return (
    <>
      <PageTitle action={<Link href={sp.new ? "/customers" : "/customers?new=1"} className="btn-primary">{t.customers.add}</Link>}>{t.nav.customers}</PageTitle>

      {sp.new && (
        <form action={createCustomerAction} className="card grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><ErrorNote message={sp.error} /></div>
          <label><span className="label">{t.customers.name}</span><input className="field" name="name" required /></label>
          <label><span className="label">{t.customers.nameAr}</span><input className="field" name="nameAr" dir="rtl" /></label>
          <label><span className="label">{t.customers.type}</span>
            <select className="field" name="type" defaultValue="household">{CUSTOMER_TYPES.map((c) => <option key={c} value={c}>{t.types[c]}</option>)}</select>
          </label>
          <label><span className="label">{t.customers.phone}</span><input className="field" name="phone" required inputMode="tel" dir="ltr" placeholder="+971 50 000 0000" /></label>
          <label className="md:col-span-2"><span className="label">{t.customers.address}</span><input className="field" name="address" required /></label>
          <label><span className="label">{t.customers.area}</span><input className="field" name="area" /></label>
          <label><span className="label">{t.customers.email}</span><input className="field" name="email" type="email" dir="ltr" /></label>
          <div className="md:col-span-2"><button className="btn-primary">{t.customers.save}</button></div>
        </form>
      )}

      <form className="flex flex-wrap gap-2" role="search">
        <input className="field max-w-sm bg-sun placeholder:text-sun-ink" name="search" defaultValue={sp.search} placeholder={t.customers.search} aria-label={t.customers.search} />
        <select className="field w-auto" name="type" defaultValue={sp.type ?? ""} aria-label={t.customers.type}>
          <option value="">{t.orders.all}</option>
          {CUSTOMER_TYPES.map((c) => <option key={c} value={c}>{t.types[c]}</option>)}
        </select>
        <button className="btn">{t.customers.search.split(" ")[0]}</button>
      </form>

      <section className="card">
        {data.items.length === 0 ? <p className="text-mute">{t.customers.empty}</p> : (
          <Table head={[t.customers.name, t.customers.type, t.customers.phone, t.customers.area, t.customers.depot, t.customers.held]}>
            {data.items.map((c) => (
              <tr key={c.id}>
                <td className="td"><Link href={`/customers/${c.id}`} className="font-bold hover:underline">{pick(lang, c.name, c.nameAr)}</Link><div className="text-xs text-mute">{c.code}</div></td>
                <td className="td"><span className="tag">{t.types[c.type]}</span></td>
                <td className="td whitespace-nowrap" dir="ltr">{c.phone}</td>
                <td className="td">{c.area}</td>
                <td className="td">{c.depot ? pick(lang, c.depot, c.depotAr) : "—"}</td>
                <td className="td text-end font-semibold tabular-nums">{fmtNumber(lang, c.bottlesHeld)}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} href={href} labels={t.common} />
    </>
  );
}
