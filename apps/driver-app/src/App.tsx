import { useCallback, useEffect, useMemo, useState } from "react";
import { FAILURE_REASONS, type FailureReason, type OrderStatus } from "@water-os/validation";
import { getSession, HttpError, loadDay, localDate, login, type Day, type Route, type Session, type Stop } from "./api";
import { dicts, LangCtx, pick, useT, type Lang } from "./i18n";
import { dismiss, enqueue, list, newKey, subscribe, type OutboxItem, type PhotoBody } from "./outbox";
import { Scanner } from "./Scanner";
import { kv } from "./store";

export function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("wos-lang") === "ar" ? "ar" : "en"));
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem("wos-lang", lang);
  }, [lang]);
  useEffect(() => void getSession().then((s) => setSession(s ?? null)), []);

  const ctx = useMemo(() => ({ lang, t: dicts[lang], toggle: () => setLang((l) => (l === "ar" ? "en" : "ar")) }), [lang]);
  return (
    <LangCtx.Provider value={ctx}>
      <div className="mx-auto min-h-dvh max-w-lg pb-[env(safe-area-inset-bottom)]">
        {session === undefined ? null : session ? (
          <Today session={session} onSignOut={async () => { await kv.del("session"); setSession(null); }} />
        ) : (
          <Login onDone={setSession} />
        )}
      </div>
    </LangCtx.Provider>
  );
}

function LangButton() {
  const { t, toggle } = useT();
  return <button className="btn min-h-11 bg-chip px-4 text-sm" onClick={toggle}>{t.switchTo}</button>;
}

function Login({ onDone }: { onDone: (s: Session) => void }) {
  const { t } = useT();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  return (
    <main className="grid min-h-dvh content-center gap-6 bg-page p-4">
      <div className="rounded-[32px] bg-surface p-6 shadow-[0_10px_30px_#6f9cc033]">
        <div className="mb-6 flex items-center justify-between">
          <img src="/icon.svg" alt="" className="size-12" />
          <LangButton />
        </div>
        <h1 className="mb-5 text-2xl font-bold">{t.appName}</h1>
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            setError(undefined);
            try {
              onDone(await login(String(f.get("tenant")), String(f.get("email")), String(f.get("password"))));
            } catch (err) {
              setError(err instanceof HttpError ? (err.message === "driver-only" ? t.driverOnly : t.badLogin) : t.offlineLogin);
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
          <label><span className="label">{t.company}</span><input className="field" name="tenant" required autoCapitalize="none" defaultValue="saraab" /></label>
          <label><span className="label">{t.email}</span><input className="field" name="email" type="email" required autoComplete="username" /></label>
          <label><span className="label">{t.password}</span><input className="field" name="password" type="password" required minLength={8} autoComplete="current-password" /></label>
          <button className="btn-primary mt-2" disabled={busy}>{t.signIn}</button>
        </form>
      </div>
    </main>
  );
}

/** Applies actions still waiting in the outbox so the screen reflects what the driver did. */
function overlay(day: Day, outbox: OutboxItem[]): Day {
  const pending = outbox.filter((i) => i.state === "pending");
  const orderState = new Map<string, OrderStatus>();
  const routeState = new Map<string, Route["status"]>();
  // Van stock changes from deliveries not yet synced, per route and product.
  const vanChange = new Map<string, { full: number; empty: number }>();
  for (const i of pending) {
    if (i.kind === "deliver" && i.orderId) {
      const route = day.routes.find((r) => r.stops.some((s) => s.orderId === i.orderId));
      for (const l of (i.body as { lines: { productId: string; deliveredFull: number; collectedEmpty: number }[] }).lines) {
        const k = `${route?.id}:${l.productId}`;
        const cur = vanChange.get(k) ?? { full: 0, empty: 0 };
        vanChange.set(k, { full: cur.full - l.deliveredFull, empty: cur.empty + l.collectedEmpty });
      }
    }
    if (i.kind === "deliver" && i.orderId) orderState.set(i.orderId, "delivered");
    if (i.kind === "fail" && i.orderId) orderState.set(i.orderId, "failed");
    if (i.kind === "start" && i.routeId) routeState.set(i.routeId, "in_progress");
    if (i.kind === "complete" && i.routeId) routeState.set(i.routeId, "completed");
  }
  return {
    ...day,
    routes: day.routes.map((r) => ({
      ...r,
      status: routeState.get(r.id) ?? r.status,
      stock: (r.stock ?? []).map((l) => {
        const ch = vanChange.get(`${r.id}:${l.productId}`);
        return ch ? { ...l, onVanFull: l.onVanFull + ch.full, onVanEmpty: l.onVanEmpty + ch.empty } : l;
      }),
      stops: r.stops.map((s) => ({ ...s, status: orderState.get(s.orderId) ?? s.status })),
    })),
  };
}

const isOpen = (s: OrderStatus) => !["delivered", "failed", "cancelled"].includes(s);

function Today({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const { lang, t } = useT();
  const date = localDate();
  const [day, setDay] = useState<Day>();
  const [offline, setOffline] = useState(false);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [openStop, setOpenStop] = useState<string>();
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      const r = await loadDay(date);
      setDay(r.day);
      setOffline(r.offline);
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) onSignOut();
      else setError(String(e));
    }
  }, [date, onSignOut]);

  useEffect(() => void refresh(), [refresh]);
  useEffect(() => subscribe(setOutbox), []);
  // When the queue empties, pull fresh data from the office.
  const pendingCount = outbox.filter((i) => i.state === "pending").length;
  useEffect(() => { if (pendingCount === 0) void refresh(); }, [pendingCount, refresh]);
  useEffect(() => {
    const on = () => void refresh();
    addEventListener("online", on);
    return () => removeEventListener("online", on);
  }, [refresh]);

  const view = day ? overlay(day, outbox) : undefined;
  const stop = view?.routes.flatMap((r) => r.stops.map((s) => ({ s, r }))).find((x) => x.s.orderId === openStop);
  const rejected = outbox.filter((i) => i.state === "rejected");

  const routeAction = async (r: Route, kind: "start" | "complete") => {
    await enqueue({ id: newKey(), routeId: r.id, kind, path: `/routes/${r.id}/${kind}` });
  };

  if (stop) return <StopScreen stop={stop.s} route={stop.r} onBack={() => setOpenStop(undefined)} />;

  return (
    <main className="grid gap-4 p-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t.today}</h1>
          <p className="text-sm text-mute">{session.name} · {session.tenant}</p>
        </div>
        <LangButton />
      </header>

      <SyncBar offline={offline} pending={pendingCount} />
      {rejected.map((i) => (
        <div key={i.id} role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          <span><b className="block">{t.rejected}</b>{i.error}</span>
          <button className="btn min-h-10 bg-surface px-3 text-ink" onClick={() => void dismiss(i.id)}>{t.dismiss}</button>
        </div>
      ))}
      {error && <p className="card text-sm text-bad">{error}</p>}

      {view && view.routes.length === 0 && <p className="card text-mute">{t.noRoutes}</p>}
      {view?.routes.map((r) => {
        const open = r.stops.filter((s) => isOpen(s.status)).length;
        return (
          <section key={r.id} className="grid gap-3">
            <div className="rounded-3xl bg-sun p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold">{r.code}</h2>
                  <p className="text-sm">{t.van} {r.vehicle}{r.depot ? ` · ${pick(lang, r.depot, r.depotAr)}` : ""}</p>
                </div>
                <span className="rounded-full bg-surface px-3 py-1 text-xs font-bold">{t.routeStatus[r.status]}</span>
              </div>
              <p className="mt-2 text-sm font-semibold">{r.stops.length - open} / {r.stops.length} {t.stops}</p>
              <VanStock route={r} />
              {r.status === "planned" && <button className="btn mt-3 w-full bg-ink text-white" onClick={() => void routeAction(r, "start")}>{t.startRoute}</button>}
              {r.status === "in_progress" && open === 0 && <button className="btn mt-3 w-full bg-ink text-white" onClick={() => void routeAction(r, "complete")}>{t.completeRoute}</button>}
            </div>
            <ol className="grid gap-2">
              {r.stops.map((s) => (
                <li key={s.id}>
                  <button className="flex w-full items-center gap-3 rounded-3xl bg-tint p-3 text-start" onClick={() => setOpenStop(s.orderId)}>
                    <span className={`grid size-10 flex-none place-items-center rounded-full text-sm font-bold ${isOpen(s.status) ? "bg-ink text-white" : s.status === "delivered" ? "bg-ok text-white" : "bg-bad text-white"}`}>{s.sequence}</span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">{pick(lang, s.customer, s.customerAr)}</b>
                      <span className="block truncate text-sm text-mute">{s.address}</span>
                    </span>
                    <span className="text-end text-xs font-semibold">{t.stopStatus[s.status]}<span className="block text-lg">{s.quantity}</span></span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      <button className="mt-4 text-sm font-semibold text-mute underline" onClick={onSignOut}>{t.signOut}</button>
    </main>
  );
}

function VanStock({ route }: { route: Route }) {
  const { lang, t } = useT();
  const loaded = route.stock.filter((l) => l.loaded > 0 || l.onVanEmpty > 0);
  return (
    <div className="mt-3 rounded-2xl bg-surface/70 px-3 py-2 text-sm">
      <b className="block">{t.vanStock}</b>
      {loaded.length === 0 ? <span className="text-mute">{t.vanNotLoaded}</span> : (
        <ul className="grid gap-0.5">
          {loaded.map((l) => (
            <li key={l.productId} className="flex justify-between gap-2">
              <span className="truncate">{pick(lang, l.product, l.productAr)}</span>
              <span className="flex-none tabular-nums">
                <b>{l.onVanFull}</b> {t.vanFull}{l.isReturnable && <> · <b>{l.onVanEmpty}</b> {t.vanEmpty}</>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SyncBar({ offline, pending }: { offline: boolean; pending: number }) {
  const { t } = useT();
  if (!offline && pending === 0) return <p className="text-sm font-semibold text-ok">● {t.synced}</p>;
  return (
    <p className="rounded-2xl bg-chip px-4 py-2 text-sm font-semibold">
      {offline && <span className="block">{t.offline}</span>}
      {pending > 0 && <span className="block">{t.pending(pending)}</span>}
    </p>
  );
}

function position(): Promise<GeolocationPosition | undefined> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(undefined), { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 });
  });
}

async function proofBase(extra: { otp?: string; recipientName?: string; customerCodeScanned: boolean }) {
  const pos = await position();
  return {
    ...extra,
    latitude: pos?.coords.latitude,
    longitude: pos?.coords.longitude,
    accuracyM: pos ? Math.round(pos.coords.accuracy) : undefined,
    capturedAt: new Date().toISOString(),
  };
}

/** Shrinks a camera photo to at most 1600 px as JPEG, so it uploads quickly on mobile data. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.75));
  } catch {
    return file;
  }
}

const MAX_PHOTOS = 3;
interface Shot { key: string; blob: Blob; url: string; takenAt: string }


function Photos({ photos, setPhotos }: { photos: Shot[]; setPhotos: (fn: (p: Shot[]) => Shot[]) => void }) {
  const { t } = useT();
  return (
    <section className="card grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <b>{t.photos}</b>
        <span className="text-xs text-mute">{t.photoLimit}</span>
      </div>
      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <div key={p.key} className="relative">
              <img src={p.url} alt="" className="aspect-square w-full rounded-2xl object-cover" />
              <button type="button" className="absolute end-1 top-1 grid size-9 place-items-center rounded-full bg-ink text-white" aria-label={t.removePhoto} onClick={() => setPhotos((ps) => ps.filter((x) => x.key !== p.key))}>×</button>
            </div>
          ))}
        </div>
      )}
      {photos.length < MAX_PHOTOS && (
        <label className="btn cursor-pointer">
          📷 {t.addPhoto}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const blob = await shrink(file);
              setPhotos((ps) => (ps.length >= MAX_PHOTOS ? ps : [...ps, { key: newKey(), blob, url: URL.createObjectURL(blob), takenAt: new Date().toISOString() }]));
            }}
          />
        </label>
      )}
    </section>
  );
}

function Counter({ label, value, set, max }: { label: string; value: number; set: (n: number) => void; max: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-3">
        <button type="button" className="grid size-12 place-items-center rounded-full bg-surface text-2xl" aria-label={`− ${label}`} onClick={() => set(Math.max(0, value - 1))}>−</button>
        <b className="w-8 text-center text-2xl tabular-nums" aria-live="polite">{value}</b>
        <button type="button" className="grid size-12 place-items-center rounded-full bg-surface text-2xl" aria-label={`+ ${label}`} onClick={() => set(Math.min(max, value + 1))}>+</button>
      </span>
    </div>
  );
}

function StopScreen({ stop, route, onBack }: { stop: Stop; route: Route; onBack: () => void }) {
  const { lang, t } = useT();
  const [full, setFull] = useState<Record<string, number>>(() => Object.fromEntries(stop.items.map((i) => [i.productId, i.quantity])));
  const [empty, setEmpty] = useState<Record<string, number>>(() => Object.fromEntries(stop.items.map((i) => [i.productId, 0])));
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [otp, setOtp] = useState("");
  const [recipient, setRecipient] = useState("");
  const [failing, setFailing] = useState(false);
  const [reason, setReason] = useState<FailureReason>("customer_absent");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [photos, setPhotos] = useState<Shot[]>([]);
  const done = !isOpen(stop.status);
  const started = route.status === "in_progress";

  const submit = async (kind: "deliver" | "fail") => {
    setBusy(true);
    setMessage(undefined);
    const id = newKey();
    const proof = await proofBase({ otp: kind === "deliver" && otp ? otp : undefined, recipientName: recipient || undefined, customerCodeScanned: scanned });
    const body =
      kind === "deliver"
        ? { idempotencyKey: id, proof, lines: stop.items.map((i) => ({ productId: i.productId, deliveredFull: full[i.productId] ?? 0, collectedEmpty: i.isReturnable ? (empty[i.productId] ?? 0) : 0 })) }
        : { idempotencyKey: id, reason, note: note || undefined, proof: { ...proof, otp: undefined } };
    await enqueue({ id, orderId: stop.orderId, kind, path: `/orders/${stop.orderId}/${kind}`, body });
    const item = (await list()).find((i) => i.id === id);
    setBusy(false);
    if (item?.state === "rejected") {
      await dismiss(id);
      setMessage({ ok: false, text: item.error ?? t.rejected });
      return;
    }
    // Photos go after the delivery, so the office always has the delivery first.
    for (const p of photos) {
      const body: PhotoBody = { idempotencyKey: p.key, takenAt: p.takenAt, blob: p.blob };
      await enqueue({ id: p.key, orderId: stop.orderId, kind: "photo", path: `/orders/${stop.orderId}/photos`, body });
    }
    if (!item) return onBack(); // accepted by the server
    setMessage({ ok: true, text: t.savedOffline });
    setTimeout(onBack, 1500);
  };

  const telHref = `tel:${stop.phone.replace(/\s/g, "")}`;
  const mapHref = stop.latitude != null && stop.longitude != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${stop.latitude},${stop.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.address)}`;

  return (
    <main className="grid gap-4 p-4">
      {scanning && <Scanner expected={stop.customerCode} onClose={() => setScanning(false)} onMatch={() => { setScanned(true); setScanning(false); }} />}
      <button className="btn w-fit" onClick={onBack}><span className="inline-block rtl:rotate-180">←</span> {t.back}</button>
      <div>
        <p className="text-sm text-mute">{stop.sequence}/{route.stops.length} · {stop.orderNumber}{stop.slot ? ` · ${stop.slot}` : ""}</p>
        <h1 className="text-2xl leading-tight font-bold">{pick(lang, stop.customer, stop.customerAr)}</h1>
        <p className="mt-1">{stop.address}</p>
        <p className="text-sm text-mute" dir="ltr">{stop.phone}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <a className="btn" href={telHref}>{t.call}</a>
        <a className="btn" href={mapHref} target="_blank" rel="noreferrer">{t.navigate}</a>
      </div>

      {message && <p role="alert" className={`rounded-2xl px-4 py-3 font-semibold ${message.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{message.text}</p>}
      {done && <p className="card font-bold">{t.stopStatus[stop.status]}</p>}
      {!done && !started && <p className="card font-semibold">{t.routeNotStarted}</p>}

      {!done && started && !failing && (
        <>
          {stop.items.map((i) => (
            <section key={i.productId} className="card grid gap-3">
              <div className="flex justify-between gap-2">
                <b>{pick(lang, i.product, i.productAr)}</b>
                {i.isReturnable && <span className="text-sm text-mute">{t.holds}: {i.customerHolds}</span>}
              </div>
              <Counter label={t.full} value={full[i.productId] ?? 0} max={i.quantity} set={(n) => setFull((f) => ({ ...f, [i.productId]: n }))} />
              {i.isReturnable && (
                <Counter label={t.empty} value={empty[i.productId] ?? 0} max={i.customerHolds + (full[i.productId] ?? 0)} set={(n) => setEmpty((f) => ({ ...f, [i.productId]: n }))} />
              )}
            </section>
          ))}

          <button className={`btn ${scanned ? "bg-ok-soft text-ok" : ""}`} onClick={() => setScanning(true)}>{scanned ? `✓ ${t.scanned}` : t.scan}</button>

          <label className="card grid gap-1">
            <span className="label">{t.otp}</span>
            <input className="field bg-surface text-center text-3xl tracking-[0.5em]" inputMode="numeric" pattern="\d{4}" maxLength={4} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} dir="ltr" autoComplete="one-time-code" />
            <span className="text-xs text-mute">{t.otpHint}</span>
          </label>
          <label><span className="label">{t.recipient}</span><input className="field" value={recipient} onChange={(e) => setRecipient(e.target.value)} /></label>
          <Photos photos={photos} setPhotos={setPhotos} />
          <p className="text-xs text-mute">{t.location}</p>
          <button className="btn-primary" disabled={busy || (otp.length > 0 && otp.length < 4)} onClick={() => void submit("deliver")}>{busy ? t.saving : t.confirm}</button>
          <button className="btn bg-bad-soft text-bad" onClick={() => setFailing(true)}>{t.cantDeliver}</button>
        </>
      )}

      {!done && started && failing && (
        <section className="grid gap-3">
          <h2 className="text-lg font-bold">{t.reasonTitle}</h2>
          {FAILURE_REASONS.map((r) => (
            <label key={r} className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 ${reason === r ? "bg-sun font-bold" : "bg-tint"}`}>
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-ink" />
              {t.reasons[r]}
            </label>
          ))}
          <label><span className="label">{t.note}</span><input className="field" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <Photos photos={photos} setPhotos={setPhotos} />
          <button className="btn-primary bg-bad text-white shadow-none" disabled={busy} onClick={() => void submit("fail")}>{busy ? t.saving : t.submitFail}</button>
          <button className="btn" onClick={() => setFailing(false)}>{t.back}</button>
        </section>
      )}
    </main>
  );
}
