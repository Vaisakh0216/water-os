import Link from "next/link";
import type { OrderStatus, RouteStatus } from "@water-os/validation";
import { ErrorNote, PageTitle, StatusTag } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtNumber, getDict, pick } from "@/lib/i18n";
import { assignAction, createRouteAction, createVanAction, moveAction, optimiseAction, startRouteAction, unassignAction } from "./actions";

interface Stop { id: string; sequence: number; orderId: string; orderNumber: string; status: OrderStatus; slot: string | null; customer: string; customerAr: string | null; area: string | null; quantity: number }
interface Route { id: string; code: string; status: RouteStatus; vehicle: string; capacity: number; driver: string; depot: string | null; depotAr: string | null; load: number; km: number; missingLocation: number; stops: Stop[] }
interface Unassigned { id: string; orderNumber: string; status: OrderStatus; slot: string | null; customer: string; customerAr: string | null; area: string | null; quantity: number }
interface Board { date: string; routes: Route[]; unassigned: Unassigned[] }
interface Van { id: string; code: string; capacity: number; depot: string | null }
interface Driver { id: string; name: string }

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type SP = { date?: string; newRoute?: string; newVan?: string; error?: string; optimised?: string };

export default async function DispatchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { lang, t } = await getDict();
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today();
  const [board, vans, drivers] = await Promise.all([
    api<Board>(`/routes?date=${date}`),
    api<Van[]>("/vehicles"),
    api<Driver[]>("/drivers"),
  ]);
  const unassigned = board.unassigned;
  const openRoutes = board.routes.filter((r) => r.status !== "completed");
  const q = (extra: string) => `/dispatch?date=${date}${extra}`;

  return (
    <>
      <PageTitle action={
        <div className="flex flex-wrap gap-2">
          <Link href={sp.newVan ? q("") : q("&newVan=1")} className="btn">{t.dispatch.addVan}</Link>
          <Link href={sp.newRoute ? q("") : q("&newRoute=1")} className="btn-primary">{t.dispatch.newRoute}</Link>
        </div>
      }>{t.nav.dispatch}</PageTitle>

      <form className="flex flex-wrap items-end gap-2">
        <label><span className="label">{t.dispatch.date}</span><input className="field w-auto" type="date" name="date" defaultValue={date} /></label>
        <button className="btn">{t.dispatch.show}</button>
        <p className="ms-auto self-center text-sm text-mute">{t.dispatch.driverApp}</p>
      </form>
      <ErrorNote message={sp.error} />
      {sp.optimised && (() => {
        const [code, before, after, missing] = sp.optimised.split("|");
        return (
          <p role="status" className="rounded-3xl bg-ok-soft px-5 py-3 text-sm font-semibold text-ok">
            {code}: {t.dispatch.optimised} {t.dispatch.before} {fmtNumber(lang, before ?? "0")} {t.dispatch.km}, {t.dispatch.after} {fmtNumber(lang, after ?? "0")} {t.dispatch.km}.
            {Number(missing) > 0 && <span className="block">{fmtNumber(lang, missing ?? "0")} {t.dispatch.noLocation}.</span>}
          </p>
        );
      })()}

      {sp.newRoute && (
        <form action={createRouteAction} className="card grid gap-4 md:grid-cols-4 md:items-end">
          <input type="hidden" name="date" value={date} />
          <label><span className="label">{t.dispatch.routeCode}</span><input className="field" name="code" required placeholder="DXB-R02" dir="ltr" /></label>
          <label><span className="label">{t.dispatch.van}</span>
            <select className="field" name="vehicleId" required>{vans.map((v) => <option key={v.id} value={v.id}>{v.code} · {v.capacity}</option>)}</select>
          </label>
          <label><span className="label">{t.dispatch.driver}</span>
            <select className="field" name="driverId" required>{drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </label>
          <button className="btn-primary">{t.dispatch.create}</button>
        </form>
      )}

      {sp.newVan && (
        <form action={createVanAction} className="card grid gap-4 md:grid-cols-4 md:items-end">
          <input type="hidden" name="date" value={date} />
          <label><span className="label">{t.dispatch.vanCode}</span><input className="field" name="code" required placeholder="V-201" dir="ltr" /></label>
          <label><span className="label">{t.dispatch.plate}</span><input className="field" name="plate" dir="ltr" /></label>
          <label><span className="label">{t.dispatch.capacity}</span><input className="field" name="capacity" type="number" min={1} max={5000} required defaultValue={200} /></label>
          <button className="btn-primary">{t.dispatch.saveVan}</button>
        </form>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <section className="card content-start">
          <h2 className="mb-3 flex items-center justify-between text-lg font-semibold">{t.dispatch.unassigned}<span className="tag bg-brand text-white">{unassigned.length}</span></h2>
          {unassigned.length === 0 ? <p className="text-mute">{t.dispatch.noneUnassigned}</p> : (
            <form action={assignAction} className="grid gap-2">
              <input type="hidden" name="date" value={date} />
              {unassigned.map((o) => (
                <label key={o.id} className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface px-3 py-2">
                  <input type="checkbox" name="orderId" value={o.id} className="size-5 accent-ink" />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{pick(lang, o.customer, o.customerAr)}</b>
                    <span className="text-xs text-mute">{o.orderNumber} · {o.area ?? "—"}{o.slot && <> · <bdi dir="ltr">{o.slot}</bdi></>}</span>
                  </span>
                  {o.status === "failed" && <StatusTag status="failed" label={t.statuses.failed} />}
                  <b className="tabular-nums">{fmtNumber(lang, o.quantity)}</b>
                </label>
              ))}
              {openRoutes.length > 0 && (
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="flex-1"><span className="label">{t.dispatch.assignTo}</span>
                    <select className="field" name="routeId">{openRoutes.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.driver} · {r.load}/{r.capacity}</option>)}</select>
                  </label>
                  <button className="btn-primary">{t.dispatch.assign}</button>
                </div>
              )}
            </form>
          )}
        </section>

        <div className="grid content-start gap-5">
          {board.routes.length === 0 && <p className="card text-mute">{t.dispatch.noRoutes}</p>}
          {board.routes.map((r) => {
            const pct = Math.min(100, (r.load / r.capacity) * 100);
            const order = r.stops.map((s) => s.orderId).join(",");
            return (
              <section key={r.id} className="card">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">{r.code}</h2>
                    <p className="text-sm text-mute">{r.driver} · {r.vehicle}{r.depot ? ` · ${pick(lang, r.depot, r.depotAr)}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`tag ${r.status === "in_progress" ? "bg-brand text-white" : r.status === "completed" ? "bg-ok-soft text-ok" : ""}`}>{t.dispatch.routeStatus[r.status]}</span>
                    {r.status === "planned" && r.stops.length > 0 && (
                      <form action={startRouteAction}><input type="hidden" name="date" value={date} /><input type="hidden" name="routeId" value={r.id} /><button className="btn-primary">{t.dispatch.start}</button></form>
                    )}
                  </div>
                </div>
                <div className="mb-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="text-mute">{t.dispatch.load}</span>
                  <div className="h-3 overflow-hidden rounded-lg bg-tint"><div className={`h-full rounded-lg ${pct > 90 ? "bg-bad" : "bg-brand"}`} style={{ width: `${pct}%` }} /></div>
                  <b className="tabular-nums" dir="ltr">{r.load} / {r.capacity}</b>
                </div>
                <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-mute" title={t.dispatch.straightLine}>{t.dispatch.distance} ≈ <b className="text-ink">{fmtNumber(lang, r.km)} {t.dispatch.km}</b></span>
                  {r.missingLocation > 0 && <span className="tag">{fmtNumber(lang, r.missingLocation)} {t.dispatch.noLocation}</span>}
                  <span className="ms-auto flex flex-wrap gap-2">
                    {r.status !== "completed" && r.stops.length > 1 && (
                      <form action={optimiseAction}><input type="hidden" name="date" value={date} /><input type="hidden" name="routeId" value={r.id} /><input type="hidden" name="code" value={r.code} /><button className="btn min-h-10 px-4">{t.dispatch.optimise}</button></form>
                    )}
                    <Link href={`/dispatch/${r.id}`} className="btn min-h-10 px-4">{t.dispatch.vanStock}</Link>
                  </span>
                </div>
                <ol className="grid gap-2">
                  {r.stops.map((s, i) => (
                    <li key={s.id} className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface px-3 py-2">
                      <span className="grid size-8 flex-none place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand-deep">{s.sequence}</span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate">{pick(lang, s.customer, s.customerAr)}</b>
                        <span className="text-xs text-mute">{s.orderNumber} · {s.area ?? "—"} · {fmtNumber(lang, s.quantity)}</span>
                      </span>
                      <StatusTag status={s.status} label={t.statuses[s.status]} />
                      {r.status !== "completed" && s.status !== "delivered" && (
                        <span className="flex gap-1">
                          {(["up", "down"] as const).map((dir) => (
                            <form key={dir} action={moveAction}>
                              <input type="hidden" name="date" value={date} /><input type="hidden" name="routeId" value={r.id} />
                              <input type="hidden" name="order" value={order} /><input type="hidden" name="index" value={i} /><input type="hidden" name="dir" value={dir} />
                              <button className="grid size-9 place-items-center rounded-full bg-chip disabled:opacity-30" disabled={dir === "up" ? i === 0 : i === r.stops.length - 1} aria-label={dir === "up" ? t.dispatch.moveUp : t.dispatch.moveDown}>{dir === "up" ? "↑" : "↓"}</button>
                            </form>
                          ))}
                          <form action={unassignAction}>
                            <input type="hidden" name="date" value={date} /><input type="hidden" name="routeId" value={r.id} /><input type="hidden" name="orderId" value={s.orderId} />
                            <button className="grid size-9 place-items-center rounded-full bg-chip" aria-label={t.dispatch.remove}>×</button>
                          </form>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
