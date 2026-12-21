import Link from "next/link";
import { notFound } from "next/navigation";
import type { RouteStatus } from "@water-os/validation";
import { ErrorNote, PageTitle, Table } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtMoney, fmtNumber, getDict, pick } from "@/lib/i18n";
import { loadVanAction, reconcileAction } from "../actions";

interface Line {
  productId: string; sku: string; product: string; productAr: string | null; isReturnable: boolean;
  ordered: number; loaded: number; delivered: number; collected: number; expectedFull: number; expectedEmpty: number;
  countedFull: number | null; countedEmpty: number | null; varianceFull: number | null; varianceEmpty: number | null; shortageValue: string;
}
interface Stock {
  route: { id: string; code: string; status: RouteStatus; routeDate: string; vehicle: string; capacity: number; driver: string; depot: string | null; depotAr: string | null };
  lines: Line[];
  loads: { id: string; productId: string; full: number; note: string | null; at: string; by: string | null }[];
  onVan: number;
  reconciled: { at: string; note: string | null; by: string | null; shortageValue: string } | null;
}

function Diff({ n, ok }: { n: number | null; ok: string }) {
  if (n === null) return <>—</>;
  if (n === 0) return <span className="tag bg-ok-soft text-ok">{ok}</span>;
  return <b className={n < 0 ? "text-bad" : "text-ink"} dir="ltr">{n > 0 ? `+${n}` : n}</b>;
}

export default async function VanStockPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { lang, t } = await getDict();
  const { id } = await params;
  const { error } = await searchParams;
  const s = await api<Stock>(`/routes/${id}/stock`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  });
  const { route } = s;
  const name = (l: Line) => pick(lang, l.product, l.productAr);
  const canLoad = route.status !== "completed";
  const canCount = route.status === "completed" && !s.reconciled;
  const counted = !!s.reconciled;

  return (
    <>
      <Link href={`/dispatch?date=${route.routeDate}`} className="text-sm font-semibold text-mute"><span className="inline-block rtl:rotate-180">←</span> {t.nav.dispatch}</Link>
      <PageTitle action={<span className={`tag ${route.status === "in_progress" ? "bg-brand text-white" : route.status === "completed" ? "bg-ok-soft text-ok" : ""}`}>{t.dispatch.routeStatus[route.status]}</span>}>
        {t.stock.title} · {route.code}
      </PageTitle>
      <p className="-mt-3 text-mute">{route.driver} · {route.vehicle}{route.depot ? ` · ${pick(lang, route.depot, route.depotAr)}` : ""} · {route.routeDate}</p>
      <ErrorNote message={error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[28px] bg-brand p-5 text-white shadow-[0_12px_30px_#3b8fd640]">
          <div className="text-[13px] text-white/85">{t.stock.onVanNow}</div>
          <div className="my-1 text-3xl font-semibold tabular-nums" dir="ltr">{fmtNumber(lang, s.onVan)} / {fmtNumber(lang, route.capacity)}</div>
        </div>
        <div className="rounded-[28px] border border-rule bg-surface p-5">
          <div className="text-[13px] font-medium text-mute">{t.stock.collected}</div>
          <div className="my-1 text-3xl font-semibold tabular-nums">{fmtNumber(lang, s.lines.reduce((n, l) => n + l.collected, 0))}</div>
        </div>
        <div className={`rounded-[28px] border p-5 ${s.reconciled && Number(s.reconciled.shortageValue) > 0 ? "border-bad-soft bg-bad-soft" : "border-rule bg-surface"}`}>
          <div className="text-[13px] font-medium text-mute">{t.stock.shortage}</div>
          <div className="my-1 text-3xl font-semibold tabular-nums">{s.reconciled ? `${t.common.aed} ${fmtMoney(lang, s.reconciled.shortageValue)}` : "—"}</div>
        </div>
      </div>

      <section className="card">
        {s.lines.length === 0 ? <p className="text-mute">{t.stock.noStock}</p> : (
          <Table head={[t.stock.product, t.stock.ordered, t.stock.loaded, t.stock.delivered, t.stock.collected, `${t.stock.onVan} (${t.stock.full} / ${t.stock.empty})`, ...(counted ? [t.stock.counted, t.stock.difference] : [])]}>
            {s.lines.map((l) => (
              <tr key={l.productId}>
                <td className="td"><b className="whitespace-nowrap">{name(l)}</b><span className="block text-xs text-mute" dir="ltr">{l.sku}</span></td>
                <td className="td tabular-nums">{fmtNumber(lang, l.ordered)}</td>
                <td className="td tabular-nums">{fmtNumber(lang, l.loaded)}</td>
                <td className="td tabular-nums">{fmtNumber(lang, l.delivered)}</td>
                <td className="td tabular-nums">{l.isReturnable ? fmtNumber(lang, l.collected) : "—"}</td>
                <td className="td tabular-nums font-semibold" dir="ltr">{l.expectedFull} / {l.isReturnable ? l.expectedEmpty : "—"}</td>
                {counted && <td className="td tabular-nums" dir="ltr">{l.countedFull ?? "—"} / {l.isReturnable ? (l.countedEmpty ?? "—") : "—"}</td>}
                {counted && (
                  <td className="td">
                    {l.varianceFull === 0 && (!l.isReturnable || l.varianceEmpty === 0) ? <Diff n={0} ok={t.stock.matches} /> : (
                      <span className="grid gap-0.5 text-xs">
                        <span>{t.stock.full}: <Diff n={l.varianceFull} ok={t.stock.matches} /></span>
                        {l.isReturnable && <span>{t.stock.empty}: <Diff n={l.varianceEmpty} ok={t.stock.matches} /></span>}
                      </span>
                    )}
                    {Number(l.shortageValue) > 0 && <span className="block text-xs text-bad">{t.common.aed} {fmtMoney(lang, l.shortageValue)}</span>}
                  </td>
                )}
              </tr>
            ))}
          </Table>
        )}
        {s.reconciled && (
          <p className="mt-4 text-sm text-mute">
            {t.stock.countedBy} {s.reconciled.by ?? "—"} · {new Date(s.reconciled.at).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" })}
            {s.reconciled.note && <span className="block">{t.stock.note}: {s.reconciled.note}</span>}
          </p>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {canLoad && (
          <form action={loadVanAction} className="card grid content-start gap-3">
            <h2 className="text-lg font-semibold">{t.stock.loadTitle}</h2>
            <p className="text-sm text-mute">{t.stock.loadHint}</p>
            <input type="hidden" name="routeId" value={route.id} />
            {s.lines.map((l) => (
              <label key={l.productId} className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2">
                <input type="hidden" name="productId" value={l.productId} />
                <span>{name(l)}</span>
                <input className="field w-28 text-center" type="number" min={0} max={5000} name={`full:${l.productId}`} defaultValue={Math.max(0, l.ordered - l.loaded)} aria-label={`${t.stock.loaded}: ${name(l)}`} />
              </label>
            ))}
            <label><span className="label">{t.stock.note}</span><input className="field" name="note" /></label>
            <button className="btn-primary" disabled={s.lines.length === 0}>{t.stock.loadSave}</button>
          </form>
        )}

        <section className="card grid content-start gap-3">
          <h2 className="text-lg font-semibold">{t.stock.countTitle}</h2>
          {!canCount && !counted && <p className="text-sm text-mute">{t.stock.finishFirst}</p>}
          {canCount && (
            <form action={reconcileAction} className="grid gap-3">
              <p className="text-sm text-mute">{t.stock.countHint}</p>
              <input type="hidden" name="routeId" value={route.id} />
              {s.lines.map((l) => (
                <div key={l.productId} className="grid gap-2 rounded-2xl bg-surface px-4 py-3">
                  <input type="hidden" name="productId" value={l.productId} />
                  <b>{name(l)}</b>
                  <div className="grid grid-cols-2 gap-3">
                    <label><span className="label">{t.stock.full}</span><input className="field" type="number" min={0} max={5000} required name={`full:${l.productId}`} /></label>
                    {l.isReturnable
                      ? <label><span className="label">{t.stock.empty}</span><input className="field" type="number" min={0} max={5000} required name={`empty:${l.productId}`} /></label>
                      : <input type="hidden" name={`empty:${l.productId}`} value="0" />}
                  </div>
                </div>
              ))}
              <label><span className="label">{t.stock.note}</span><input className="field" name="note" /></label>
              <button className="btn-primary">{t.stock.countSave}</button>
            </form>
          )}
          {counted && <p className="text-sm text-mute">{t.stock.countHint}</p>}
        </section>

        {s.loads.length > 0 && (
          <section className="card">
            <h2 className="mb-3 text-lg font-semibold">{t.stock.loads}</h2>
            <ul className="grid gap-2 text-sm">
              {s.loads.map((x) => {
                const l = s.lines.find((y) => y.productId === x.productId);
                return (
                  <li key={x.id} className="flex flex-wrap justify-between gap-2 rounded-2xl bg-surface px-4 py-2">
                    <span><b className="tabular-nums">+{fmtNumber(lang, x.full)}</b> {l ? name(l) : ""}{x.note ? ` · ${x.note}` : ""}</span>
                    <span className="text-mute">{x.by ?? "—"} · {new Date(x.at).toLocaleTimeString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { timeStyle: "short", timeZone: "Asia/Dubai" })}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
