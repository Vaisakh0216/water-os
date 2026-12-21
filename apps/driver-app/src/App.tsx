import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Icon, Logo, ProductPicture, useAuthedImage } from "@water-os/ui";
import { FAILURE_REASONS, type FailureReason, type OrderStatus } from "@water-os/validation";
import { API_URL, getSession, HttpError, loadDay, loadProducts, localDate, login, type Day, type Product, type Route, type Session, type Stop } from "./api";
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

function LangButton({ light = false }: { light?: boolean }) {
  const { t, toggle } = useT();
  return (
    <button className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ${light ? "bg-white/20 text-white" : "border border-rule bg-surface"}`} onClick={toggle}>
      <Icon name="globe" className="size-4" /> {t.switchTo}
    </button>
  );
}

/** The company's products by id, so stops and van stock can show pictures. */
const ProductsCtx = createContext<{ byId: Map<string, Product>; token?: string }>({ byId: new Map() });

/** A product's picture: the company's photo if it uploaded one, otherwise the drawn one. */
function Pic({ productId, fallback, className }: { productId: string; fallback: { isReturnable: boolean }; className?: string }) {
  const { byId, token } = useContext(ProductsCtx);
  const p = byId.get(productId);
  const src = useAuthedImage(p?.imageVersion ? `${API_URL}/v1/products/${p.id}/image?v=${p.imageVersion}` : null, token);
  return <ProductPicture product={p ?? { sku: "", sizeLitres: fallback.isReturnable ? 19 : 1, isReturnable: fallback.isReturnable }} src={src} className={className} />;
}

function Login({ onDone }: { onDone: (s: Session) => void }) {
  const { t } = useT();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  return (
    <main className="flex min-h-dvh flex-col bg-[radial-gradient(120%_70%_at_50%_0%,#6fb3ec_0%,#3b8fd6_45%,#2470b5_100%)]">
      <div className="flex justify-end p-4"><LangButton light /></div>
      <div className="grid flex-1 place-items-center px-6 pb-6 text-center text-white">
        <div>
          <Logo className="mx-auto size-24 drop-shadow-lg" />
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{t.appName}</h1>
        </div>
      </div>
      <div className="rounded-t-[36px] bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <form
          className="grid gap-4"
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
          {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{error}</p>}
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
  const [products, setProducts] = useState<Product[]>([]);
  useEffect(() => void loadProducts().then(setProducts), []);
  const productsCtx = useMemo(() => ({ byId: new Map(products.map((p) => [p.id, p])), token: session.token }), [products, session.token]);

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

  if (stop) return <ProductsCtx.Provider value={productsCtx}><StopScreen stop={stop.s} route={stop.r} onBack={() => setOpenStop(undefined)} /></ProductsCtx.Provider>;

  const initials = session.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <ProductsCtx.Provider value={productsCtx}>
    <main className="grid grid-cols-[minmax(0,1fr)] gap-5 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-12 flex-none place-items-center rounded-full bg-brand-soft font-semibold text-brand-deep">{initials}</span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">{t.hello(session.name.split(" ")[0] ?? session.name)}</h1>
            <p className="truncate text-sm text-mute">{t.today} · {session.tenant}</p>
          </div>
        </div>
        <LangButton />
      </header>

      <SyncBar offline={offline} pending={pendingCount} />
      {rejected.map((i) => (
        <div key={i.id} role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          <span><b className="block font-semibold">{t.rejected}</b>{i.error}</span>
          <button className="btn min-h-10 px-3 text-ink" onClick={() => void dismiss(i.id)}>{t.dismiss}</button>
        </div>
      ))}
      {error && <p className="card text-sm text-bad">{error}</p>}

      {view && view.routes.length === 0 && <p className="card text-mute">{t.noRoutes}</p>}
      {view?.routes.map((r) => {
        const open = r.stops.filter((s) => isOpen(s.status)).length;
        const done = r.stops.length - open;
        const next = r.status === "in_progress" ? r.stops.find((s) => isOpen(s.status)) : undefined;
        return (
          <section key={r.id} className="grid gap-4">
            <div className="rounded-[28px] bg-brand p-5 text-white shadow-[0_12px_30px_#3b8fd640]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm text-white/80">{t.route}</p>
                  <h2 className="text-2xl font-semibold">{r.code}</h2>
                  <p className="flex items-center gap-1.5 text-sm text-white/85"><Icon name="truck" className="size-4 flex-none" /> <span className="truncate">{t.van} {r.vehicle}{r.depot ? ` · ${pick(lang, r.depot, r.depotAr)}` : ""}</span></p>
                </div>
                <span className="flex-none rounded-full bg-white/20 px-3 py-1 text-xs font-medium">{t.routeStatus[r.status]}</span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[[t.stopsTitle, r.stops.length], [t.done, done], [t.left, open]].map(([label, n]) => (
                  <div key={String(label)} className="rounded-2xl bg-white/15 py-2">
                    <b className="block text-xl tabular-nums">{n}</b>
                    <span className="text-xs text-white/85">{label}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${r.stops.length ? (done / r.stops.length) * 100 : 0}%` }} /></div>
              {r.status === "planned" && <button className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white font-medium text-brand-deep" onClick={() => void routeAction(r, "start")}><Icon name="nav" className="size-5" /> {t.startRoute}</button>}
              {r.status === "in_progress" && open === 0 && <button className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white font-medium text-brand-deep" onClick={() => void routeAction(r, "complete")}><Icon name="check" className="size-5" /> {t.completeRoute}</button>}
            </div>

            <VanStock route={r} />

            {next && (
              <button className="card flex items-center gap-3 border-brand text-start shadow-[0_8px_20px_#3b8fd61f]" onClick={() => setOpenStop(next.orderId)}>
                <span className="grid size-12 flex-none place-items-center rounded-2xl bg-brand text-lg font-semibold text-white">{next.sequence}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-brand-deep">{t.nextStop}{next.slot && <> · <bdi dir="ltr">{next.slot}</bdi></>}</span>
                  <b className="block truncate font-semibold">{pick(lang, next.customer, next.customerAr)}</b>
                  <span className="block truncate text-sm text-mute">{next.address}</span>
                </span>
                <Icon name="back" className="size-5 flex-none rotate-180 text-mute rtl:rotate-0" />
              </button>
            )}

            <h3 className="text-base font-semibold">{t.allStops}</h3>
            <ol className="grid gap-2">
              {r.stops.map((s) => (
                <li key={s.id}>
                  <button className="card flex w-full items-center gap-3 p-3 text-start" onClick={() => setOpenStop(s.orderId)}>
                    <span className={`grid size-10 flex-none place-items-center rounded-full text-sm font-semibold ${isOpen(s.status) ? "bg-brand-soft text-brand-deep" : s.status === "delivered" ? "bg-ok text-white" : "bg-bad text-white"}`}>
                      {s.status === "delivered" ? <Icon name="check" className="size-5" /> : s.status === "failed" ? <Icon name="x" className="size-5" /> : s.sequence}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-medium">{pick(lang, s.customer, s.customerAr)}</b>
                      <span className="block truncate text-sm text-mute">{s.address}</span>
                    </span>
                    <span className="flex flex-none items-center gap-1">
                      {s.items.slice(0, 2).map((i) => (
                        <span key={i.productId} className="grid size-9 place-items-center rounded-xl bg-tint"><Pic productId={i.productId} fallback={i} className="size-7" /></span>
                      ))}
                      <b className="ms-1 min-w-6 text-center tabular-nums">{s.quantity}</b>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      <button className="btn mx-auto mt-2 text-mute" onClick={onSignOut}><Icon name="logout" className="size-5" /> {t.signOut}</button>
    </main>
    </ProductsCtx.Provider>
  );
}

function VanStock({ route }: { route: Route }) {
  const { lang, t } = useT();
  const loaded = route.stock.filter((l) => l.loaded > 0 || l.onVanEmpty > 0);
  return (
    <section className="grid gap-2">
      <h3 className="text-base font-semibold">{t.vanStock}</h3>
      {loaded.length === 0 ? <p className="card text-sm text-mute">{t.vanNotLoaded}</p> : (
        <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
          {loaded.map((l) => (
            <li key={l.productId} className="card grid w-36 flex-none gap-1 p-3">
              <span className="grid h-20 place-items-center rounded-2xl bg-tint"><Pic productId={l.productId} fallback={l} className="h-16 w-full" /></span>
              <span className="truncate text-sm font-medium">{pick(lang, l.product, l.productAr)}</span>
              <span className="text-xs text-mute tabular-nums">
                <b className="text-base text-ink">{l.onVanFull}</b> {t.vanFull}{l.isReturnable && <> · <b className="text-ink">{l.onVanEmpty}</b> {t.vanEmpty}</>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SyncBar({ offline, pending }: { offline: boolean; pending: number }) {
  const { t } = useT();
  if (!offline && pending === 0) return <p className="flex w-fit items-center gap-1.5 rounded-full bg-ok-soft px-3 py-1 text-xs font-medium text-ok"><Icon name="check" className="size-4" /> {t.synced}</p>;
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">
      <Icon name="wifiOff" className="size-5 flex-none" />
      <span>
        {offline && <span className="block">{t.offline}</span>}
        {pending > 0 && <span className="block">{t.pending(pending)}</span>}
      </span>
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
        <b className="font-semibold">{t.photos}</b>
        <span className="text-xs text-mute">{t.photoLimit}</span>
      </div>
      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <div key={p.key} className="relative">
              <img src={p.url} alt="" className="aspect-square w-full rounded-2xl object-cover" />
              <button type="button" className="absolute end-1 top-1 grid size-9 place-items-center rounded-full bg-ink/70 text-white" aria-label={t.removePhoto} onClick={() => setPhotos((ps) => ps.filter((x) => x.key !== p.key))}><Icon name="x" className="size-4" /></button>
            </div>
          ))}
        </div>
      )}
      {photos.length < MAX_PHOTOS && (
        <label className="btn cursor-pointer border-dashed border-brand text-brand-deep">
          <Icon name="camera" className="size-5" /> {t.addPhoto}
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
      <span className="text-sm text-mute">{label}</span>
      <span className="flex items-center gap-2">
        <button type="button" className="grid size-11 place-items-center rounded-full border border-rule text-mute disabled:opacity-30" aria-label={`− ${label}`} disabled={value <= 0} onClick={() => set(Math.max(0, value - 1))}><Icon name="minus" className="size-5" /></button>
        <b className="grid h-11 min-w-12 place-items-center rounded-xl bg-tint px-2 text-xl tabular-nums" aria-live="polite">{value}</b>
        <button type="button" className="grid size-11 place-items-center rounded-full bg-brand text-white disabled:opacity-30" aria-label={`+ ${label}`} disabled={value >= max} onClick={() => set(Math.min(max, value + 1))}><Icon name="plus" className="size-5" /></button>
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
    <main className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
      {scanning && <Scanner expected={stop.customerCode} onClose={() => setScanning(false)} onMatch={() => { setScanned(true); setScanning(false); }} />}
      <header className="flex items-center gap-3">
        <button className="grid size-11 flex-none place-items-center rounded-full border border-rule bg-surface" aria-label={t.back} onClick={onBack}><Icon name="back" className="size-5 rtl:rotate-180" /></button>
        <p className="text-sm text-mute">{stop.sequence}/{route.stops.length} · <bdi dir="ltr">{stop.orderNumber}</bdi>{stop.slot && <> · <bdi dir="ltr">{stop.slot}</bdi></>}</p>
      </header>
      <section className="rounded-[28px] bg-brand p-5 text-white shadow-[0_12px_30px_#3b8fd640]">
        <h1 className="text-2xl leading-tight font-semibold">{pick(lang, stop.customer, stop.customerAr)}</h1>
        <p className="mt-2 flex items-start gap-1.5 text-white/90"><Icon name="pin" className="mt-0.5 size-5 flex-none" /> {stop.address}</p>
        <p className="mt-1 text-sm text-white/80" dir="ltr">{stop.phone}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <a className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white/20 font-medium" href={telHref}><Icon name="phone" className="size-5" /> {t.call}</a>
          <a className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white font-medium text-brand-deep" href={mapHref} target="_blank" rel="noreferrer"><Icon name="nav" className="size-5" /> {t.navigate}</a>
        </div>
      </section>

      {message && <p role="alert" className={`rounded-2xl px-4 py-3 font-medium ${message.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{message.text}</p>}
      {done && <p className={`card flex items-center gap-2 font-semibold ${stop.status === "delivered" ? "text-ok" : "text-bad"}`}><Icon name={stop.status === "delivered" ? "check" : "x"} className="size-5" /> {t.stopStatus[stop.status]}</p>}
      {!done && !started && <p className="card font-medium">{t.routeNotStarted}</p>}

      {!done && started && !failing && (
        <>
          {stop.items.map((i) => (
            <section key={i.productId} className="card grid gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-14 flex-none place-items-center rounded-2xl bg-tint"><Pic productId={i.productId} fallback={i} className="size-11" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block font-semibold">{pick(lang, i.product, i.productAr)}</b>
                  {i.isReturnable && <span className="text-sm text-mute">{t.holds}: {i.customerHolds}</span>}
                </span>
              </div>
              <Counter label={t.full} value={full[i.productId] ?? 0} max={i.quantity} set={(n) => setFull((f) => ({ ...f, [i.productId]: n }))} />
              {i.isReturnable && (
                <Counter label={t.empty} value={empty[i.productId] ?? 0} max={i.customerHolds + (full[i.productId] ?? 0)} set={(n) => setEmpty((f) => ({ ...f, [i.productId]: n }))} />
              )}
            </section>
          ))}

          <button className={`btn ${scanned ? "border-ok bg-ok-soft text-ok" : "border-brand text-brand-deep"}`} onClick={() => setScanning(true)}><Icon name={scanned ? "check" : "scan"} className="size-5" /> {scanned ? t.scanned : t.scan}</button>

          <label className="card grid gap-1">
            <span className="label">{t.otp}</span>
            <input className="field text-center text-3xl tracking-[0.5em]" inputMode="numeric" pattern="\d{4}" maxLength={4} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} dir="ltr" autoComplete="one-time-code" />
            <span className="text-xs text-mute">{t.otpHint}</span>
          </label>
          <label><span className="label">{t.recipient}</span><input className="field" value={recipient} onChange={(e) => setRecipient(e.target.value)} /></label>
          <Photos photos={photos} setPhotos={setPhotos} />
          <p className="text-xs text-mute">{t.location}</p>
          <div className="sticky bottom-0 -mx-4 grid gap-2 bg-gradient-to-t from-page from-70% to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button className="btn-primary" disabled={busy || (otp.length > 0 && otp.length < 4)} onClick={() => void submit("deliver")}><Icon name="check" className="size-5" /> {busy ? t.saving : t.confirm}</button>
            <button className="btn border-bad-soft text-bad" onClick={() => setFailing(true)}>{t.cantDeliver}</button>
          </div>
        </>
      )}

      {!done && started && failing && (
        <section className="grid gap-3">
          <h2 className="text-lg font-semibold">{t.reasonTitle}</h2>
          {FAILURE_REASONS.map((r) => (
            <label key={r} className={`flex min-h-13 items-center gap-3 rounded-2xl border px-4 ${reason === r ? "border-brand bg-brand-soft font-medium text-brand-deep" : "border-rule bg-surface"}`}>
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-brand" />
              {t.reasons[r]}
            </label>
          ))}
          <label><span className="label">{t.note}</span><input className="field" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <Photos photos={photos} setPhotos={setPhotos} />
          <button className="btn-primary bg-bad shadow-none" disabled={busy} onClick={() => void submit("fail")}>{busy ? t.saving : t.submitFail}</button>
          <button className="btn" onClick={() => setFailing(false)}>{t.back}</button>
        </section>
      )}
    </main>
  );
}
