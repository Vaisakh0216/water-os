import Link from "next/link";
import { Icon } from "@water-os/ui";
import { ErrorNote, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtNumber, getDict } from "@/lib/i18n";
import { canManageDrivers } from "@/lib/roles";
import type { Me } from "@/lib/types";
import { createDriverAction, resetDriverPasswordAction, setDriverActiveAction, updateDriverAction } from "./actions";

interface DriverRow {
  id: string; name: string; email: string; phone: string | null; active: boolean;
  routes30: number; delivered30: number; failed30: number; lastRouteDate: string | null; openRoutes: number;
}

type SP = { new?: string; edit?: string; all?: string; done?: string; error?: string };
const DONE = ["added", "saved", "activated", "deactivated", "passwordSet"] as const;

export default async function DriversPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { lang, t } = await getDict();
  const sp = await searchParams;
  const [rows, me] = await Promise.all([api<DriverRow[]>("/drivers?status=all"), api<Me>("/auth/me")]);
  const canEdit = canManageDrivers(me.user.role);
  const showAll = Boolean(sp.all);
  const inactive = rows.filter((d) => !d.active).length;
  const list = showAll ? rows : rows.filter((d) => d.active || d.id === sp.edit);
  const done = DONE.find((d) => d === sp.done);
  const locale = lang === "ar" ? "ar-AE" : "en-GB";
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const q = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    if (showAll) p.set("all", "1");
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v); else p.delete(k);
    const s = p.toString();
    return s ? `/drivers?${s}` : "/drivers";
  };

  return (
    <>
      <PageTitle action={canEdit && <Link href={sp.new ? q({}) : q({ new: "1" })} className="btn-primary">{t.drivers.add}</Link>}>{t.nav.drivers}</PageTitle>
      {done && <p role="status" className="rounded-3xl bg-ok-soft px-5 py-3 text-sm font-semibold text-ok">{t.drivers[done]}</p>}
      {!sp.new && !sp.edit && <ErrorNote message={sp.error} />}
      {!canEdit && <p className="text-sm text-mute">{t.drivers.viewOnly}</p>}

      {canEdit && sp.new && (
        <form action={createDriverAction} className="card grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><ErrorNote message={sp.error} /></div>
          <label><span className="label">{t.drivers.name}</span><input className="field" name="name" required maxLength={120} autoComplete="off" /></label>
          <label><span className="label">{t.drivers.phone}</span><input className="field" name="phone" type="tel" dir="ltr" placeholder="+971 50 000 0000" autoComplete="off" /></label>
          <label><span className="label">{t.drivers.email}</span><input className="field" name="email" type="email" required dir="ltr" autoComplete="off" /></label>
          <label><span className="label">{t.drivers.password}</span><input className="field" name="password" type="text" required minLength={8} dir="ltr" autoComplete="new-password" />
            <span className="mt-1 block text-xs text-mute">{t.drivers.passwordHint}</span></label>
          <div className="flex gap-2 md:col-span-2"><button className="btn-primary">{t.drivers.create}</button><Link href={q({})} className="btn">{t.drivers.close}</Link></div>
        </form>
      )}

      {rows.length === 0 ? <p className="card text-mute">{t.drivers.empty}</p> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((d) => {
            const editing = canEdit && sp.edit === d.id;
            const initials = d.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
            return (
              <section key={d.id} className={`card grid content-start gap-4 ${editing ? "md:col-span-2 xl:col-span-3" : ""} ${d.active ? "" : "bg-tint"}`}>
                <div className="flex items-start gap-3">
                  <span className={`grid size-12 flex-none place-items-center rounded-full text-sm font-semibold ${d.active ? "bg-brand-soft text-brand-deep" : "bg-chip text-mute"}`}>{initials}</span>
                  <div className="min-w-0 flex-1">
                    <h2 className="flex flex-wrap items-center gap-2 font-semibold">{d.name}{!d.active && <span className="tag">{t.drivers.inactive}</span>}</h2>
                    <p className="truncate text-sm text-mute" dir="ltr">{d.email}</p>
                    {d.phone && <a className="text-sm text-brand-deep" href={`tel:${d.phone.replace(/\s/g, "")}`} dir="ltr">{d.phone}</a>}
                  </div>
                  {canEdit && (
                    <Link href={editing ? q({}) : q({ edit: d.id })} className="grid size-10 flex-none place-items-center rounded-full bg-chip" aria-label={editing ? t.drivers.close : `${t.drivers.edit} ${d.name}`}>
                      <Icon name={editing ? "x" : "pencil"} className="size-5" />
                    </Link>
                  )}
                </div>
                <div className={`grid gap-1.5 ${editing ? "max-w-md" : ""}`}>
                <p className="text-xs text-mute">{t.drivers.last30}</p>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {([["routes30", d.routes30], ["delivered30", d.delivered30], ["failed30", d.failed30]] as const).map(([k, v]) => (
                    <div key={k} className="rounded-2xl bg-tint px-2 py-2">
                      <dt className="text-[11px] text-mute">{t.drivers[k]}</dt>
                      <dd className={`text-lg font-semibold tabular-nums ${k === "failed30" && v > 0 ? "text-bad-ink" : ""}`}>{fmtNumber(lang, v)}</dd>
                    </div>
                  ))}
                </dl>
                </div>
                <p className="flex flex-wrap justify-between gap-2 text-sm text-mute">
                  <span>{t.drivers.lastRoute}: <b className="font-medium text-ink">{d.lastRouteDate ? day(d.lastRouteDate) : t.drivers.never}</b></span>
                  <span>{t.drivers.openRoutes}: <b className="font-medium text-ink">{fmtNumber(lang, d.openRoutes)}</b></span>
                </p>

                {editing && (
                  <div className="grid gap-4 border-t border-rule pt-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <ErrorNote message={sp.error} />
                    <form action={updateDriverAction} className="grid gap-3 md:grid-cols-3 md:items-end lg:col-start-1">
                      <input type="hidden" name="id" value={d.id} />
                      <label><span className="label">{t.drivers.name}</span><input className="field" name="name" required maxLength={120} defaultValue={d.name} /></label>
                      <label><span className="label">{t.drivers.email}</span><input className="field" name="email" type="email" required dir="ltr" defaultValue={d.email} /></label>
                      <label><span className="label">{t.drivers.phone}</span><input className="field" name="phone" type="tel" dir="ltr" defaultValue={d.phone ?? ""} /></label>
                      <div className="md:col-span-3"><button className="btn-primary">{t.drivers.save}</button></div>
                    </form>
                    <div className="grid content-start gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
                      <form action={resetDriverPasswordAction} className="grid gap-2 rounded-2xl bg-tint p-3">
                        <input type="hidden" name="id" value={d.id} />
                        <label><span className="label">{t.drivers.resetPassword}</span><input className="field" name="password" type="text" required minLength={8} dir="ltr" autoComplete="new-password" placeholder={t.drivers.newPassword} /></label>
                        <button className="btn">{t.drivers.setPassword}</button>
                      </form>
                      <form action={setDriverActiveAction} className="grid gap-2 rounded-2xl bg-tint p-3">
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="active" value={String(!d.active)} />
                        {d.active && <p className="text-xs text-mute">{t.drivers.deactivateHint}</p>}
                        <button className={d.active ? "btn text-bad-ink" : "btn-primary"} disabled={d.active && d.openRoutes > 0}>{d.active ? t.drivers.deactivate : t.drivers.activate}</button>
                      </form>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      {inactive > 0 && (
        <Link href={showAll ? "/drivers" : "/drivers?all=1"} className="justify-self-start text-sm font-medium text-brand-deep underline">
          {showAll ? t.drivers.hideInactive : t.drivers.showInactive} ({fmtNumber(lang, inactive)})
        </Link>
      )}
    </>
  );
}
