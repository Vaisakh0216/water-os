import { useCallback, useEffect, useMemo, useState } from "react";
import { DELIVERY_SLOTS } from "@water-os/validation";
import { HttpError, request, session, TENANT, uaeDate, type Home, type MyOrder, type Plan, type Product, type Session } from "./api";
import { dicts, fmtDate, LangCtx, pick, useT, type Lang } from "./i18n";

type Tab = "home" | "order" | "orders" | "plans";

export function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("wos-lang") === "ar" ? "ar" : "en"));
  const [me, setMe] = useState<Session | null>(() => session.get());

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem("wos-lang", lang);
  }, [lang]);

  const ctx = useMemo(() => ({ lang, t: dicts[lang], toggle: () => setLang((l) => (l === "ar" ? "en" : "ar")) }), [lang]);
  const signOut = useCallback(() => { session.clear(); setMe(null); }, []);
  return (
    <LangCtx.Provider value={ctx}>
      <div className="mx-auto min-h-dvh max-w-lg bg-page">
        {me ? <Main me={me} onSignOut={signOut} /> : <SignIn onDone={(s) => { session.set(s); setMe(s); }} />}
      </div>
    </LangCtx.Provider>
  );
}

function LangButton() {
  const { t, toggle } = useT();
  return <button className="btn min-h-11 bg-surface px-4 text-sm" onClick={toggle}>{t.switchTo}</button>;
}

const errorText = (t: (typeof dicts)["en"], e: unknown) => (e instanceof HttpError ? e.message : e instanceof TypeError ? t.offline : t.error);

function SignIn({ onDone }: { onDone: (s: Session) => void }) {
  const { t } = useT();
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const res = await request<{ sent: true; devCode?: string }>("/customer-auth/request-code", { method: "POST", body: { tenant: TENANT, phone } });
      setDevCode(res.devCode);
      setStep("code");
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const res = await request<{ accessToken: string; customer: { name: string; nameAr: string | null }; tenant: { name: string; nameAr: string | null } }>(
        "/customer-auth/verify",
        { method: "POST", body: { tenant: TENANT, phone, code } },
      );
      onDone({ token: res.accessToken, name: res.customer.name, nameAr: res.customer.nameAr, tenant: res.tenant.name, tenantAr: res.tenant.nameAr });
    } catch (e) {
      setError(e instanceof HttpError && e.status === 401 ? t.badCode : errorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh content-center gap-6 p-4">
      <div className="rounded-[36px] bg-surface p-6 shadow-[0_10px_30px_#6f9cc033]">
        <div className="mb-8 flex items-center justify-between">
          <img src="/icon.svg" alt="" className="size-12" />
          <LangButton />
        </div>
        <h1 className="mb-6 text-3xl leading-tight font-bold">{t.welcome}</h1>
        {error && <p role="alert" className="mb-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
        {step === "phone" ? (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <label>
              <span className="label">{t.phone}</span>
              <input className="field text-lg" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required placeholder="050 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <span className="mt-1 block text-xs text-mute">{t.phoneHint}</span>
            </label>
            <button className="btn-primary mt-2" disabled={busy || phone.replace(/\D/g, "").length < 7}>{t.sendCode}</button>
          </form>
        ) : (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
            <p className="text-sm">{t.codeSent} <span className="text-mute">{t.notCustomer}</span></p>
            {devCode && <p className="rounded-2xl bg-sun px-4 py-3 text-sm font-semibold">{t.devCode(devCode)}</p>}
            <label>
              <span className="label">{t.code}</span>
              <input className="field text-center text-3xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </label>
            <button className="btn-primary mt-2" disabled={busy || code.length !== 6}>{t.verify}</button>
            <button type="button" className="text-sm font-semibold text-mute underline" onClick={() => { setStep("phone"); setCode(""); setDevCode(undefined); }}>{t.changeNumber}</button>
          </form>
        )}
      </div>
    </main>
  );
}

function Main({ me, onSignOut }: { me: Session; onSignOut: () => void }) {
  const { lang, t } = useT();
  const [tab, setTab] = useState<Tab>("home");
  const [home, setHome] = useState<Home>();
  const [products, setProducts] = useState<Product[]>([]);
  const [flash, setFlash] = useState<string>();
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    try {
      const [h, p] = await Promise.all([request<Home>("/me"), request<Product[]>("/me/products")]);
      setHome(h);
      setProducts(p);
      setError(undefined);
    } catch (e) {
      if (e instanceof HttpError && (e.status === 401 || e.status === 403)) onSignOut();
      else setError(errorText(t, e));
    }
  }, [onSignOut, t]);
  useEffect(() => void load(), [load]);

  const go = (next: Tab, message?: string) => {
    setFlash(message);
    setTab(next);
    void load();
    scrollTo(0, 0);
  };

  return (
    <div className="pb-28">
      <header className="flex items-center justify-between gap-2 p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{pick(lang, me.tenant, me.tenantAr)}</p>
          <h1 className="truncate text-2xl font-bold">{t.hello(pick(lang, me.name, me.nameAr))}</h1>
        </div>
        <LangButton />
      </header>
      <div className="grid gap-4 px-4">
        {flash && <p role="status" className="rounded-2xl bg-ok-soft px-4 py-3 text-sm font-semibold text-ok">{flash}</p>}
        {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
        {tab === "home" && !home && !error && <p className="py-10 text-center text-mute" aria-busy="true">…</p>}
        {tab === "home" && home && <HomeTab home={home} onOrder={() => go("order")} />}
        {tab === "order" && <OrderTab products={products} onPlaced={() => go("orders", t.placed)} />}
        {tab === "orders" && <OrdersTab onChange={(m) => go("orders", m)} />}
        {tab === "plans" && <PlansTab products={products} />}
        <button className="mt-6 text-sm font-semibold text-mute underline" onClick={onSignOut}>{t.signOut}</button>
      </div>
      <nav className="fixed inset-x-0 bottom-0 mx-auto flex max-w-lg justify-around gap-1 rounded-t-[28px] bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_#6f9cc033]">
        {(["home", "order", "orders", "plans"] as const).map((k) => (
          <button key={k} className={`min-h-12 flex-1 rounded-2xl text-sm font-semibold ${tab === k ? "bg-sun" : ""}`} aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}>
            {t.tabs[k]}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Time ranges like "10-12" must read left to right in Arabic too. */
function SlotText({ slot }: { slot: string }) {
  return <bdi dir="ltr">{slot}</bdi>;
}

function CodeCard({ order }: { order: MyOrder }) {
  const { lang, t } = useT();
  return (
    <section className="rounded-[32px] bg-sun p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-sun-ink">{t.nextDelivery}</p>
          <p className="text-xl font-bold">{fmtDate(lang, order.deliveryDate)}{order.slot && <> · <SlotText slot={order.slot} /></>}</p>
        </div>
        <span className="rounded-full bg-surface px-3 py-1 text-xs font-bold">{t.statuses[order.status]}</span>
      </div>
      <p className="mt-2 text-sm">{order.items.map((i) => `${i.quantity} × ${pick(lang, i.product, i.productAr)}`).join(", ")}</p>
      {order.deliveryOtp && (
        <div className="mt-4 rounded-3xl bg-surface p-4 text-center">
          <p className="text-xs font-semibold text-mute">{t.yourCode}</p>
          <p className="text-5xl font-bold tracking-[0.3em]" dir="ltr">{order.deliveryOtp}</p>
          <p className="mt-1 text-xs text-mute">{t.codeHint}</p>
        </div>
      )}
    </section>
  );
}

function HomeTab({ home, onOrder }: { home: Home; onOrder: () => void }) {
  const { lang, t } = useT();
  const next = home.upcoming[0];
  return (
    <>
      {next ? <CodeCard order={next} /> : <p className="card bg-surface text-mute">{t.noUpcoming}</p>}
      <button className="btn-primary" onClick={onOrder}>{t.orderNow}</button>
      {home.bottles.map((b) => (
        <section key={b.productId} className="grid grid-cols-2 gap-3">
          <div className="rounded-[28px] bg-surface p-4">
            <p className="text-xs font-semibold text-mute">{t.bottlesHeld}</p>
            <p className="text-3xl font-bold">{b.held}</p>
            <p className="truncate text-xs text-mute">{pick(lang, b.product, b.productAr)}</p>
          </div>
          <div className="rounded-[28px] bg-surface p-4">
            <p className="text-xs font-semibold text-mute">{t.deposit}</p>
            <p className="text-3xl font-bold">{Number(b.depositHeld).toFixed(0)}</p>
            <p className="text-xs text-mute">{t.aed}</p>
          </div>
        </section>
      ))}
      {home.upcoming.slice(1).map((o) => (
        <div key={o.id} className="flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 text-sm">
          <span><b className="block">{fmtDate(lang, o.deliveryDate)}{o.slot && <> · <SlotText slot={o.slot} /></>}</b>{o.items.map((i) => `${i.quantity} × ${pick(lang, i.product, i.productAr)}`).join(", ")}</span>
          {o.deliveryOtp && <b className="text-lg tracking-widest" dir="ltr">{o.deliveryOtp}</b>}
        </div>
      ))}
    </>
  );
}

function Stepper({ value, set, label }: { value: number; set: (n: number) => void; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <button type="button" className="grid size-11 place-items-center rounded-full bg-tint text-2xl disabled:opacity-30" aria-label={`− ${label}`} disabled={value === 0} onClick={() => set(Math.max(0, value - 1))}>−</button>
      <b className="w-8 text-center text-xl tabular-nums" aria-live="polite">{value}</b>
      <button type="button" className="grid size-11 place-items-center rounded-full bg-sun text-2xl" aria-label={`+ ${label}`} onClick={() => set(Math.min(500, value + 1))}>+</button>
    </span>
  );
}

function OrderTab({ products, onPlaced }: { products: Product[]; onPlaced: () => void }) {
  const { lang, t } = useT();
  const days = Array.from({ length: 7 }, (_, i) => uaeDate(i + 1));
  const [qty, setQty] = useState<Record<string, number>>({});
  const [day, setDay] = useState(days[0]!);
  const [slot, setSlot] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const items = products.filter((p) => (qty[p.id] ?? 0) > 0).map((p) => ({ productId: p.id, quantity: qty[p.id]! }));
  const total = products.reduce((s, p) => s + Number(p.unitPrice) * (qty[p.id] ?? 0), 0);

  const submit = async () => {
    if (!items.length) return setError(t.pickSomething);
    setBusy(true);
    setError(undefined);
    try {
      await request("/me/orders", { method: "POST", body: { deliveryDate: day, slot: slot || undefined, notes: notes || undefined, items } });
      onPlaced();
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h2 className="text-xl font-bold">{t.chooseItems}</h2>
      {products.map((p) => (
        <div key={p.id} className="flex items-center justify-between gap-3 rounded-[28px] bg-surface p-4">
          <div className="min-w-0">
            <b className="block">{pick(lang, p.name, p.nameAr)}</b>
            <span className="text-sm">{t.aed} {Number(p.unitPrice).toFixed(2)}</span>
            {p.isReturnable && Number(p.depositAmount) > 0 && <span className="block text-xs text-mute">{t.deposit1(`${t.aed} ${Number(p.depositAmount).toFixed(0)}`)}</span>}
          </div>
          <Stepper label={p.name} value={qty[p.id] ?? 0} set={(n) => setQty((q) => ({ ...q, [p.id]: n }))} />
        </div>
      ))}
      <h2 className="mt-2 text-xl font-bold">{t.when}</h2>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {days.map((d) => (
          <button key={d} className={`min-h-12 flex-none rounded-2xl px-4 text-sm font-semibold ${d === day ? "bg-ink text-white" : "bg-surface"}`} aria-pressed={d === day} onClick={() => setDay(d)}>{fmtDate(lang, d)}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t.slot}>
        {["", ...DELIVERY_SLOTS].map((s) => (
          <button key={s || "any"} className={`min-h-11 rounded-2xl px-4 text-sm font-semibold ${s === slot ? "bg-ink text-white" : "bg-surface"}`} aria-pressed={s === slot} onClick={() => setSlot(s)} dir="ltr">{s || t.anyTime}</button>
        ))}
      </div>
      <label><span className="label">{t.notes}</span><input className="field bg-surface" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></label>
      {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
      <div className="flex items-center justify-between rounded-[28px] bg-surface px-5 py-4">
        <span className="font-semibold">{t.total}</span>
        <b className="text-2xl">{t.aed} {total.toFixed(2)}</b>
      </div>
      <button className="btn-primary" disabled={busy} onClick={() => void submit()}>{t.placeOrder}</button>
    </>
  );
}

function OrdersTab({ onChange }: { onChange: (message: string) => void }) {
  const { lang, t } = useT();
  const [orders, setOrders] = useState<MyOrder[]>();
  const [error, setError] = useState<string>();
  useEffect(() => void request<MyOrder[]>("/me/orders").then(setOrders, (e) => setError(errorText(t, e))), [t]);

  const cancel = async (id: string) => {
    try {
      await request(`/me/orders/${id}/cancel`, { method: "POST" });
      setOrders(await request<MyOrder[]>("/me/orders"));
      onChange(t.cancelled);
    } catch (e) {
      setError(errorText(t, e));
    }
  };

  return (
    <>
      <h2 className="text-xl font-bold">{t.orders}</h2>
      {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
      {orders?.length === 0 && <p className="text-mute">{t.noOrders}</p>}
      {orders?.map((o) => (
        <article key={o.id} className="grid gap-2 rounded-[28px] bg-surface p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <b className="block">{fmtDate(lang, o.deliveryDate)}{o.slot && <> · <SlotText slot={o.slot} /></>}</b>
              <span className="text-xs text-mute" dir="ltr">{o.orderNumber}</span>
              {o.recurringPlanId && <span className="ms-2 rounded-full bg-chip px-2 py-0.5 text-xs font-semibold">{t.repeatTag}</span>}
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${o.status === "delivered" ? "bg-ok-soft text-ok" : o.status === "failed" || o.status === "cancelled" ? "bg-chip text-mute" : "bg-sun"}`}>{t.statuses[o.status]}</span>
          </div>
          <p className="text-sm">{o.items.map((i) => `${i.quantity} × ${pick(lang, i.product, i.productAr)}`).join(", ")} · {t.aed} {Number(o.totalAmount).toFixed(2)}</p>
          {o.deliveryOtp && <p className="text-sm">{t.yourCode}: <b className="tracking-widest" dir="ltr">{o.deliveryOtp}</b></p>}
          {o.status === "new" && <button className="btn min-h-11 w-fit bg-bad-soft text-sm text-bad" onClick={() => void cancel(o.id)}>{t.cancel}</button>}
        </article>
      ))}
    </>
  );
}

function PlansTab({ products }: { products: Product[] }) {
  const { lang, t } = useT();
  const [plans, setPlans] = useState<Plan[]>();
  const [productId, setProductId] = useState<string>("");
  const [quantity, setQuantity] = useState(2);
  const [everyWeeks, setEveryWeeks] = useState(1);
  const [weekday, setWeekday] = useState(() => new Date(`${uaeDate(1)}T00:00:00Z`).getUTCDay());
  const [slot, setSlot] = useState<string>("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => void request<Plan[]>("/me/plans").then(setPlans, (e) => setError(errorText(t, e))), [t]);
  const product = productId || products[0]?.id || "";

  const run = async (fn: () => Promise<Plan[]>) => {
    setBusy(true);
    setError(undefined);
    try {
      setPlans(await fn());
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h2 className="text-xl font-bold">{t.plans}</h2>
      <p className="-mt-2 text-sm text-mute">{t.plansHint}</p>
      {error && <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
      {plans?.length === 0 && <p className="text-mute">{t.noPlans}</p>}
      {plans?.map((p) => (
        <article key={p.id} className={`flex items-center justify-between gap-3 rounded-[28px] p-4 ${p.active ? "bg-surface" : "bg-chip"}`}>
          <div className="min-w-0">
            <b className="block">{p.quantity} × {pick(lang, p.product, p.productAr)}</b>
            <span className="text-sm">{t.every} {t.everyWeeks[p.everyWeeks]} · {t.weekdays[p.weekday]}{p.slot && <> · <SlotText slot={p.slot} /></>}</span>
            <span className="block text-xs text-mute">{p.active ? `${t.next}: ${fmtDate(lang, p.nextDate)}` : t.paused}</span>
          </div>
          <button className="btn min-h-11 flex-none px-4 text-sm" disabled={busy} onClick={() => void run(() => request(`/me/plans/${p.id}`, { method: "PATCH", body: { active: !p.active } }))}>
            {p.active ? t.pause : t.resume}
          </button>
        </article>
      ))}

      <form
        className="grid gap-3 rounded-[32px] bg-surface p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => request("/me/plans", { method: "POST", body: { productId: product, quantity, everyWeeks, weekday, slot: slot || undefined } }));
        }}
      >
        <h3 className="text-lg font-bold">{t.newPlan}</h3>
        <label><span className="label">{t.product}</span>
          <select className="field" value={product} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => <option key={p.id} value={p.id}>{pick(lang, p.name, p.nameAr)}</option>)}
          </select>
        </label>
        <div className="flex items-center justify-between"><span className="label mb-0">{t.quantity}</span><Stepper label={t.quantity} value={quantity} set={(n) => setQuantity(Math.max(1, n))} /></div>
        <div className="grid grid-cols-2 gap-3">
          <label><span className="label">{t.every}</span>
            <select className="field" value={everyWeeks} onChange={(e) => setEveryWeeks(Number(e.target.value))}>
              {[1, 2, 4].map((n) => <option key={n} value={n}>{t.everyWeeks[n]}</option>)}
            </select>
          </label>
          <label><span className="label">{t.on}</span>
            <select className="field" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
              {t.weekdays.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
        </div>
        <label><span className="label">{t.slot}</span>
          <select className="field" value={slot} onChange={(e) => setSlot(e.target.value)}>
            <option value="">{t.anyTime}</option>
            {DELIVERY_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <button className="btn-primary" disabled={busy || !product}>{t.savePlan}</button>
      </form>
    </>
  );
}
