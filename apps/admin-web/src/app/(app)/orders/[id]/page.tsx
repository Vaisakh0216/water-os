import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { OrderStatus } from "@water-os/validation";
import { ErrorNote, PageTitle, StatusTag, Table } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtMoney, getDict, pick } from "@/lib/i18n";
import type { OrderDetail } from "@/lib/types";
import { deliverAction, setStatusAction } from "../actions";

// Mirrors the API's allowed manual transitions so we only offer valid buttons.
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  new: ["scheduled", "out_for_delivery", "cancelled"],
  scheduled: ["out_for_delivery", "failed", "cancelled"],
  out_for_delivery: ["failed", "scheduled"],
  failed: ["scheduled", "cancelled"],
  delivered: [],
  cancelled: [],
};

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { lang, t } = await getDict();
  const { id } = await params;
  const { error } = await searchParams;
  const o = await api<OrderDetail>(`/orders/${id}`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  });
  const canDeliver = !["delivered", "cancelled"].includes(o.status);

  return (
    <>
      <Link href="/orders" className="text-sm font-semibold text-mute"><span className="inline-block rtl:rotate-180">←</span> {t.common.back}</Link>
      <PageTitle action={<StatusTag status={o.status} label={t.statuses[o.status]} />}>{o.orderNumber}</PageTitle>
      <p className="-mt-3 text-mute">
        <Link href={`/customers/${o.customer.id}`} className="font-semibold text-ink hover:underline">{pick(lang, o.customer.name, o.customer.nameAr)}</Link>
        {" · "}{o.customer.address} · {o.deliveryDate}{o.slot && <> · <bdi dir="ltr">{o.slot}</bdi></>} · {t.channels[o.channel]}
      </p>
      <ErrorNote message={error} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="card">
          <h2 className="mb-3 text-lg font-semibold">{t.orders.items}</h2>
          <Table head={[t.orders.product, t.orders.qty, t.orders.price, t.orders.total]}>
            {o.items.map((i) => (
              <tr key={i.id}>
                <td className="td">{pick(lang, i.product, i.productAr)}<div className="text-xs text-mute">{i.sku}</div></td>
                <td className="td text-end tabular-nums">{i.quantity}</td>
                <td className="td text-end tabular-nums">{fmtMoney(lang, i.unitPrice)}</td>
                <td className="td text-end tabular-nums">{fmtMoney(lang, i.lineTotal)}</td>
              </tr>
            ))}
            <tr><td className="td font-semibold" colSpan={3}>{t.orders.total}</td><td className="td text-end font-semibold tabular-nums">{t.common.aed} {fmtMoney(lang, o.totalAmount)}</td></tr>
          </Table>
          {o.movements.length > 0 && (
            <>
              <h3 className="mt-6 mb-2 font-semibold">{t.orders.ledger}</h3>
              <ul className="grid gap-1 text-sm">
                {o.movements.map((m) => (
                  <li key={m.id} className="flex justify-between rounded-xl bg-surface px-3 py-2">
                    <span>{t.movements[m.type]}</span>
                    <b dir="ltr" className={m.quantity < 0 ? "text-bad" : "text-ok"}>{m.quantity > 0 ? "+" : ""}{m.quantity}</b>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <div className="grid content-start gap-5">
          {canDeliver && o.deliveryOtp && (
            <section className="card">
              <h2 className="text-sm font-semibold text-mute">{t.orders.otp}</h2>
              <p className="my-1 text-4xl font-semibold tracking-[0.3em]" dir="ltr">{o.deliveryOtp}</p>
              <p className="text-xs text-mute">{t.orders.otpHint}</p>
            </section>
          )}
          {o.proofs.map((p) => (
            <section key={p.id} className={`rounded-[24px] p-5 ${p.outcome === "delivered" ? "bg-ok-soft" : "bg-bad-soft"}`}>
              <h2 className="mb-2 font-semibold">{t.orders.proof} · {t.statuses[p.outcome]}</h2>
              <ul className="grid gap-1 text-sm">
                {p.failureReason && <li>{t.orders.reason}: {t.reasons[p.failureReason as keyof typeof t.reasons] ?? p.failureReason}{p.note ? ` · ${p.note}` : ""}</li>}
                {p.otpVerified && <li>✓ {t.orders.otpOk}</li>}
                {p.customerCodeScanned && <li>✓ {t.orders.qrOk}</li>}
                {p.recipientName && <li>{p.recipientName}</li>}
                <li className="text-mute">{new Date(p.createdAt).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" })}</li>
                {p.latitude && p.longitude && (
                  <li><a className="font-semibold underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`}>{t.orders.map}</a></li>
                )}
              </ul>
            </section>
          ))}
          {o.photos.length > 0 && (
            <section className="card">
              <h2 className="mb-3 font-semibold">{t.orders.photos}</h2>
              <div className="grid grid-cols-2 gap-2">
                {o.photos.map((ph, i) => (
                  <a key={ph.id} href={`/photos/${o.id}/${ph.id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl bg-surface">
                    {/* eslint-disable-next-line @next/next/no-img-element -- served by our own authenticated proxy */}
                    <img src={`/photos/${o.id}/${ph.id}`} alt={`${t.orders.photo} ${i + 1}`} className="aspect-square w-full object-cover" loading="lazy" />
                    <span className="block px-3 py-1 text-xs text-mute">{new Date(ph.takenAt ?? ph.createdAt).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" })}</span>
                  </a>
                ))}
              </div>
            </section>
          )}
          {canDeliver && (
            <form action={deliverAction} className="grid gap-3 rounded-[28px] border-2 border-brand bg-surface p-5 shadow-[0_12px_30px_#3b8fd626]">
              <h2 className="text-lg font-semibold">{t.orders.deliver}</h2>
              <input type="hidden" name="id" value={o.id} />
              <input type="hidden" name="idempotencyKey" value={randomUUID()} />
              {o.items.map((i) => (
                <fieldset key={i.id} className="grid gap-2 rounded-2xl bg-tint p-3">
                  <legend className="sr-only">{i.product}</legend>
                  <input type="hidden" name="productId" value={i.productId} />
                  <div className="font-semibold">{pick(lang, i.product, i.productAr)}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <label><span className="label">{t.orders.deliveredFull}</span><input className="field" type="number" min={0} name={`full:${i.productId}`} defaultValue={i.quantity} /></label>
                    {i.isReturnable ? (
                      <label><span className="label">{t.orders.collectedEmpty}</span><input className="field" type="number" min={0} name={`empty:${i.productId}`} defaultValue={0} /></label>
                    ) : <input type="hidden" name={`empty:${i.productId}`} value={0} />}
                  </div>
                </fieldset>
              ))}
              <button className="btn-primary min-h-13 text-base">{t.orders.confirm}</button>
            </form>
          )}
          {NEXT[o.status].length > 0 && (
            <section className="card">
              <h2 className="mb-3 font-semibold">{t.orders.markAs}</h2>
              <div className="flex flex-wrap gap-2">
                {NEXT[o.status].map((s) => (
                  <form key={s} action={setStatusAction}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="status" value={s} />
                    <button className="btn bg-surface">{t.statuses[s]}</button>
                  </form>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
