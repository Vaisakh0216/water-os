import Link from "next/link";
import { ErrorNote } from "@/components/ui";
import { ProductPic } from "@/components/ProductPic";
import { fmtMoney, fmtNumber, pick, type getDict } from "@/lib/i18n";
import type { CustomerRow, OrderDetail, Product } from "@/lib/types";
import { addStopAction, deleteStopAction, updateStopAction } from "./actions";

type T = Awaited<ReturnType<typeof getDict>>;

function Items({ products, lang, t, qty }: { products: Product[]; lang: T["lang"]; t: T["t"]; qty: (id: string) => number }) {
  return (
    <fieldset className="grid gap-2 md:col-span-2">
      <legend className="label">{t.dispatch.items}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {products.map((p) => (
          <label key={p.id} className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-3 py-2">
            <span className="grid size-10 flex-none place-items-center rounded-xl bg-tint p-1"><ProductPic product={p} className="h-full w-full" /></span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-sm font-medium">{pick(lang, p.name, p.nameAr)}</b>
              <span className="text-xs text-mute">{t.common.aed} {fmtMoney(lang, p.unitPrice)}</span>
            </span>
            <input className="field w-20 text-center" type="number" min={0} max={10000} name={`qty:${p.id}`} defaultValue={qty(p.id)} aria-label={`${t.orders.qty} ${p.name}`} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Position({ count, current, t, lang }: { count: number; current?: number; t: T["t"]; lang: T["lang"] }) {
  return (
    <label><span className="label">{t.dispatch.position}</span>
      <select className="field" name="position" defaultValue={current ?? ""}>
        {current === undefined && <option value="">{t.dispatch.positionEnd}</option>}
        {Array.from({ length: count }, (_, i) => <option key={i} value={i + 1}>{fmtNumber(lang, i + 1)}</option>)}
      </select>
    </label>
  );
}

export function AddStopForm({ d, date, routeId, onTheRoad, stopCount, customers, products, error, closeHref }: {
  d: T; date: string; routeId: string; onTheRoad: boolean; stopCount: number; customers: CustomerRow[]; products: Product[]; error?: string; closeHref: string;
}) {
  const { lang, t } = d;
  return (
    <form action={addStopAction} className="mt-3 grid gap-4 rounded-3xl border border-brand/30 bg-brand-soft/40 p-4 md:grid-cols-2">
      <h3 className="font-semibold md:col-span-2">{t.dispatch.addStop}</h3>
      <div className="md:col-span-2"><ErrorNote message={error} /></div>
      <input type="hidden" name="date" value={date} /><input type="hidden" name="routeId" value={routeId} />
      <label className="md:col-span-2"><span className="label">{t.dispatch.customer}</span>
        <select className="field" name="customerId" required defaultValue="">
          <option value="" disabled>—</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{pick(lang, c.name, c.nameAr)} · {c.code}{c.area ? ` · ${c.area}` : ""}</option>)}
        </select>
      </label>
      <Items products={products} lang={lang} t={t} qty={() => 0} />
      <label><span className="label">{t.dispatch.slot}</span><input className="field" name="slot" maxLength={40} placeholder={t.dispatch.slotHint} /></label>
      <Position count={stopCount + 1} t={t} lang={lang} />
      <label className="md:col-span-2"><span className="label">{t.dispatch.notes}</span><input className="field" name="notes" maxLength={1000} /></label>
      {onTheRoad && <p className="text-sm text-brand-deep md:col-span-2">{t.dispatch.onTheRoadHint}</p>}
      <div className="flex gap-2 md:col-span-2"><button className="btn-primary">{t.dispatch.addStopSave}</button><Link href={closeHref} className="btn">{t.dispatch.cancel}</Link></div>
    </form>
  );
}

export function EditStopForm({ d, date, routeId, order, sequence, stopCount, products, error, closeHref }: {
  d: T; date: string; routeId: string; order: OrderDetail; sequence: number; stopCount: number; products: Product[]; error?: string; closeHref: string;
}) {
  const { lang, t } = d;
  const qty = new Map(order.items.map((i) => [i.productId, i.quantity]));
  // Show products on the order even if they are now off sale, so nothing silently disappears.
  const shown = products.filter((p) => p.active || qty.has(p.id));
  const origItems = order.items.map((i) => `${i.productId}:${i.quantity}`).sort().join(",");
  return (
    <div className="grid gap-3 rounded-3xl border border-brand/30 bg-brand-soft/40 p-4">
      <h3 className="font-semibold">{t.dispatch.editStop} · <bdi dir="ltr">{order.orderNumber}</bdi> · {pick(lang, order.customer.name, order.customer.nameAr)}</h3>
      <ErrorNote message={error} />
      <form action={updateStopAction} className="grid gap-4 md:grid-cols-2">
        <input type="hidden" name="date" value={date} /><input type="hidden" name="routeId" value={routeId} /><input type="hidden" name="orderId" value={order.id} />
        <input type="hidden" name="origItems" value={origItems} /><input type="hidden" name="origPosition" value={sequence} />
        <Items products={shown} lang={lang} t={t} qty={(id) => qty.get(id) ?? 0} />
        <label><span className="label">{t.dispatch.slot}</span><input className="field" name="slot" maxLength={40} defaultValue={order.slot ?? ""} placeholder={t.dispatch.slotHint} /></label>
        <Position count={stopCount} current={sequence} t={t} lang={lang} />
        <label className="md:col-span-2"><span className="label">{t.dispatch.notes}</span><input className="field" name="notes" maxLength={1000} defaultValue={order.notes ?? ""} /></label>
        <div className="flex gap-2 md:col-span-2"><button className="btn-primary">{t.dispatch.saveStop}</button><Link href={closeHref} className="btn">{t.dispatch.cancel}</Link></div>
      </form>
      <form action={deleteStopAction} className="grid gap-2 border-t border-brand/20 pt-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <input type="hidden" name="date" value={date} /><input type="hidden" name="routeId" value={routeId} /><input type="hidden" name="orderId" value={order.id} />
        <label><span className="label">{t.dispatch.deleteReason}</span><input className="field" name="reason" required maxLength={300} /></label>
        <button className="btn text-bad-ink">{t.dispatch.deleteConfirm}</button>
        <p className="text-xs text-mute md:col-span-2">{t.dispatch.deleteHint}</p>
      </form>
    </div>
  );
}
