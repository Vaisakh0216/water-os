import { useCallback, useEffect, useMemo, useState } from "react";
import { DELIVERY_SLOTS } from "@water-os/validation";
import {
  cartStore, HttpError, request, session, TENANT, uaeDate,
  type Cart, type Home, type MyOrder, type Plan, type Product, type Session,
} from "./api";
import { Icon, kindOf, Logo, ProductArt, sizeLabel, type IconName, type Kind } from "@water-os/ui";
import { Pic } from "./Pic";
import { dicts, fmtDate, LangCtx, pick, useT, type Dict, type Lang } from "./i18n";

type Tab = "home" | "orders" | "cart" | "plans" | "account";
const money = (n: number | string) => Number(n).toFixed(2);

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

const errorText = (t: Dict, e: unknown) => (e instanceof HttpError ? e.message : e instanceof TypeError ? t.offline : t.error);

function Alert({ text }: { text?: string }) {
  if (!text) return null;
  return <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{text}</p>;
}

/** Time ranges like "10-12" must read left to right in Arabic too. */
function SlotText({ slot }: { slot: string }) {
  return <bdi dir="ltr">{slot}</bdi>;
}

function LangButton({ light = false }: { light?: boolean }) {
  const { t, toggle } = useT();
  return <button className={`min-h-11 rounded-full px-4 text-sm font-medium ${light ? "bg-white/20 text-white" : "border border-rule bg-surface"}`} onClick={toggle}>{t.switchTo}</button>;
}

/* ---------- Sign in ---------- */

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
    <main className="flex min-h-dvh flex-col bg-[radial-gradient(120%_70%_at_50%_0%,#6fb3ec_0%,#3b8fd6_45%,#2470b5_100%)]">
      <div className="flex justify-end p-4"><LangButton light /></div>
      <div className="grid flex-1 place-items-center px-6 pb-6 text-center text-white">
        <div>
          <Logo className="mx-auto size-24 drop-shadow-lg" />
          <p className="mt-3 text-3xl font-semibold tracking-tight">Water OS</p>
          <p className="mt-2 text-white/85">{t.welcome}</p>
        </div>
      </div>
      <div className="rounded-t-[36px] bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Alert text={error} />
        {step === "phone" ? (
          <form className="mt-2 grid gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <label>
              <span className="label">{t.phone}</span>
              <input className="field text-lg" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required placeholder="050 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <span className="mt-1 block text-xs text-mute">{t.phoneHint}</span>
            </label>
            <button className="btn-primary" disabled={busy || phone.replace(/\D/g, "").length < 7}>{t.sendCode}</button>
          </form>
        ) : (
          <form className="mt-2 grid gap-4" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
            <p className="text-sm">{t.codeSent} <span className="text-mute">{t.notCustomer}</span></p>
            {devCode && <p className="rounded-2xl bg-brand-soft px-4 py-3 text-sm font-medium text-brand-deep">{t.devCode(devCode)}</p>}
            <label>
              <span className="label">{t.code}</span>
              <input className="field text-center text-3xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </label>
            <button className="btn-primary" disabled={busy || code.length !== 6}>{t.verify}</button>
            <button type="button" className="text-sm font-medium text-mute underline" onClick={() => { setStep("phone"); setCode(""); setDevCode(undefined); }}>{t.changeNumber}</button>
          </form>
        )}
      </div>
    </main>
  );
}

/* ---------- Signed in ---------- */

function Main({ me, onSignOut }: { me: Session; onSignOut: () => void }) {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("home");
  const [productId, setProductId] = useState<string>();
  const [home, setHome] = useState<Home>();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCartState] = useState<Cart>(() => cartStore.get());
  const [planPrefill, setPlanPrefill] = useState<{ productId: string; quantity: number }>();
  const [placed, setPlaced] = useState(false);
  const [error, setError] = useState<string>();

  const setCart = (fn: (c: Cart) => Cart) => setCartState((c) => {
    const next = Object.fromEntries(Object.entries(fn(c)).filter(([, n]) => n > 0));
    cartStore.set(next);
    return next;
  });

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

  const go = (next: Tab) => {
    setProductId(undefined);
    setTab(next);
    void load();
    scrollTo(0, 0);
  };
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const product = products.find((p) => p.id === productId);

  return (
    <div className="pb-28">
      {product ? (
        <ProductScreen
          product={product}
          products={products}
          tenant={home?.tenant}
          inCart={cart[product.id] ?? 0}
          onBack={() => setProductId(undefined)}
          onPick={setProductId}
          onAdd={(n) => { setCart((c) => ({ ...c, [product.id]: (c[product.id] ?? 0) + n })); go("cart"); }}
          onSubscribe={(n) => { setPlanPrefill({ productId: product.id, quantity: n }); go("plans"); }}
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 p-4">
          <Alert text={error} />
          {tab === "home" && (
            <HomeTab me={me} home={home} products={products} cart={cart} cartCount={cartCount}
              onOpen={setProductId} onCart={() => go("cart")} onAdd={(id) => setCart((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 }))} />
          )}
          {tab === "cart" && (
            <CartTab home={home} products={products} cart={cart} setCart={setCart} onBrowse={() => go("home")}
              onPlaced={() => { setCart(() => ({})); setPlaced(true); }} />
          )}
          {tab === "orders" && <OrdersTab />}
          {tab === "plans" && <PlansTab products={products} prefill={planPrefill} />}
          {tab === "account" && <AccountTab me={me} home={home} onSignOut={onSignOut} />}
        </div>
      )}

      {placed && (
        <div className="fixed inset-0 z-20 grid place-items-center bg-ink/40 p-6" role="dialog" aria-modal="true" aria-labelledby="placed-title">
          <div className="w-full max-w-sm rounded-[32px] bg-surface p-6 text-center">
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-brand-soft text-brand"><Icon name="check" className="size-10" /></div>
            <h2 id="placed-title" className="mt-4 text-xl font-semibold">{t.successTitle}</h2>
            <p className="mt-2 text-sm text-mute">{t.successBody}</p>
            <button className="btn-primary mt-6 w-full" autoFocus onClick={() => { setPlaced(false); go("orders"); }}>{t.ok}</button>
          </div>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-lg justify-around border-t border-rule bg-surface px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {([["home", "home"], ["orders", "orders"], ["cart", "cart"], ["plans", "repeat"], ["account", "user"]] as [Tab, IconName][]).map(([k, icon]) => {
          const on = tab === k && !product;
          return (
            <button key={k} className={`relative grid min-h-14 flex-1 place-items-center gap-0.5 rounded-2xl text-[11px] ${on ? "font-medium text-brand" : "text-mute"}`} aria-current={on ? "page" : undefined} onClick={() => go(k)}>
              <span className={`grid h-8 w-12 place-items-center rounded-full ${on ? "bg-brand-soft" : ""}`}><Icon name={icon} className="size-5" /></span>
              {t.tabs[k]}
              {k === "cart" && cartCount > 0 && <span className="absolute top-0 end-[calc(50%-22px)] grid min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">{cartCount}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function CodeCard({ order }: { order: MyOrder }) {
  const { lang, t } = useT();
  return (
    <section className="rounded-[28px] bg-brand p-5 text-white shadow-[0_12px_30px_#3b8fd640]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm text-white/80">{t.nextDelivery}</p>
          <p className="text-lg font-semibold">{fmtDate(lang, order.deliveryDate)}{order.slot && <> · <SlotText slot={order.slot} /></>}</p>
          <p className="text-sm text-white/85">{order.items.map((i) => `${i.quantity} × ${pick(lang, i.product, i.productAr)}`).join(", ")}</p>
        </div>
        <span className="flex-none rounded-full bg-white/20 px-3 py-1 text-xs font-medium">{t.statuses[order.status]}</span>
      </div>
      {order.deliveryOtp && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-ink">
          <span className="text-xs text-mute">{t.yourCode}<span className="block">{t.codeHint}</span></span>
          <b className="text-3xl tracking-[0.25em]" dir="ltr">{order.deliveryOtp}</b>
        </div>
      )}
    </section>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-base font-semibold">{children}</h2>;
}

function HomeTab({ me, home, products, cart, cartCount, onOpen, onCart, onAdd }: {
  me: Session; home?: Home; products: Product[]; cart: Cart; cartCount: number;
  onOpen: (id: string) => void; onCart: () => void; onAdd: (id: string) => void;
}) {
  const { lang, t } = useT();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Kind | "all">("all");
  const kinds = [...new Set(products.map(kindOf))];
  const shown = products.filter((p) => (cat === "all" || kindOf(p) === cat) && (!q || `${p.name} ${p.nameAr ?? ""} ${sizeLabel(p)}`.toLowerCase().includes(q.toLowerCase())));
  const next = home?.upcoming[0];

  return (
    <>
      <header className="min-w-0">
        <p className="truncate text-sm text-mute">{pick(lang, me.tenant, me.tenantAr)}</p>
        <h1 className="truncate text-xl font-semibold">{t.hello(pick(lang, me.name, me.nameAr))}</h1>
      </header>
      <div className="flex items-center gap-3">
        <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-rule bg-surface px-4 text-mute">
          <Icon name="search" className="size-5 flex-none" />
          <input className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-mute" type="search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.search} />
        </label>
        <button className="relative grid size-12 flex-none place-items-center rounded-full border border-rule bg-surface text-brand" aria-label={t.cart} onClick={onCart}>
          <Icon name="cart" />
          {cartCount > 0 && <span className="absolute -top-1 -end-1 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">{cartCount}</span>}
        </button>
      </div>

      {next && <CodeCard order={next} />}
      {home && !next && <p className="card text-sm text-mute">{t.noUpcoming}</p>}

      <section className="grid gap-3">
        <SectionTitle>{t.categories}</SectionTitle>
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
          {(["all", ...kinds] as const).map((k) => (
            <button key={k} className="grid w-[72px] flex-none justify-items-center gap-1.5 text-xs" aria-pressed={cat === k} onClick={() => setCat(k)}>
              <span className={`grid size-16 place-items-center rounded-2xl border ${cat === k ? "border-brand bg-brand-soft" : "border-rule bg-surface"}`}>
                {k === "all" ? <Icon name="home" className="size-7 text-brand" /> : <ProductArt kind={k} className="size-12" />}
              </span>
              <span className={cat === k ? "font-medium text-brand-deep" : ""}>{t.cats[k]}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-3">
        <SectionTitle>{t.ourWater}</SectionTitle>
        {products.length > 0 && shown.length === 0 && <p className="text-sm text-mute">{t.noMatch}</p>}
        <div className="grid grid-cols-2 gap-3">
          {shown.map((p) => {
            const n = cart[p.id] ?? 0;
            const name = pick(lang, p.name, p.nameAr);
            return (
              <article key={p.id} className="relative flex flex-col rounded-3xl border border-rule bg-surface p-3">
                <button className="grid gap-2 text-start" onClick={() => onOpen(p.id)}>
                  <span className="relative grid aspect-square place-items-center rounded-2xl bg-tint">
                    <Pic product={p} className="h-[78%] w-full" />
                    <span className="absolute end-2 bottom-2 rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium" dir="ltr">{sizeLabel(p)}</span>
                  </span>
                  <span className="line-clamp-2 min-h-10 text-sm leading-5 font-medium">{name}</span>
                </button>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <b className="text-base">{t.aed} {money(p.unitPrice)}</b>
                  <button className="relative grid size-10 place-items-center rounded-xl bg-brand text-white shadow-[0_6px_14px_#3b8fd640]" aria-label={t.addOne(name)} onClick={() => onAdd(p.id)}>
                    <Icon name="plus" className="size-5" />
                    {n > 0 && <span className="absolute -top-2 -end-2 grid min-w-5 place-items-center rounded-full bg-ink px-1 text-[10px] font-semibold">{n}</span>}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Qty({ value, set, min = 0, label }: { value: number; set: (n: number) => void; min?: number; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <button type="button" className="grid size-10 place-items-center rounded-full text-mute disabled:opacity-30" aria-label={`− ${label}`} disabled={value <= min} onClick={() => set(Math.max(min, value - 1))}><Icon name="minus" className="size-5" /></button>
      <b className="grid h-10 min-w-11 place-items-center rounded-xl border border-rule bg-surface px-2 text-base tabular-nums" aria-live="polite">{value}</b>
      <button type="button" className="grid size-10 place-items-center rounded-full text-mute" aria-label={`+ ${label}`} onClick={() => set(Math.min(500, value + 1))}><Icon name="plus" className="size-5" /></button>
    </span>
  );
}

function ProductScreen({ product, products, tenant, inCart, onBack, onPick, onAdd, onSubscribe }: {
  product: Product; products: Product[]; tenant?: Home["tenant"]; inCart: number;
  onBack: () => void; onPick: (id: string) => void; onAdd: (n: number) => void; onSubscribe: (n: number) => void;
}) {
  const { lang, t } = useT();
  const [n, setN] = useState(1);
  useEffect(() => { setN(1); scrollTo(0, 0); }, [product.id]);
  const name = pick(lang, product.name, product.nameAr);
  return (
    <main className="grid gap-5">
      <div className="relative grid place-items-center rounded-b-[40px] bg-tint px-4 pt-4 pb-8">
        <button className="absolute start-4 top-4 grid size-11 place-items-center rounded-full bg-surface" aria-label={t.back} onClick={onBack}><Icon name="back" className="size-5 rtl:rotate-180" /></button>
        <Pic product={product} className="mt-8 h-56 w-full" />
      </div>
      <div className="grid gap-5 px-4">
        <div>
          <h1 className="text-2xl leading-tight font-semibold">{name}</h1>
          <div className="mt-3 flex items-center justify-between gap-3">
            <Qty value={n} set={setN} min={1} label={name} />
            <b className="text-2xl">{t.aed} {money(Number(product.unitPrice) * n)}</b>
          </div>
          {inCart > 0 && <p className="mt-1 text-sm text-brand-deep">{t.inCart(inCart)}</p>}
        </div>
        <section className="grid gap-2 border-t border-rule pt-4">
          <SectionTitle>{t.size}</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {products.map((p) => (
              <button key={p.id} className="chip" aria-pressed={p.id === product.id} onClick={() => onPick(p.id)} dir="ltr">{sizeLabel(p)}</button>
            ))}
          </div>
        </section>
        <section className="grid gap-2 border-t border-rule pt-4 text-sm">
          <SectionTitle>{t.productDetail}</SectionTitle>
          <ul className="grid list-disc gap-1 ps-5 text-mute">
            <li>{t.pureWater} · <bdi dir="ltr">{sizeLabel(product)}</bdi></li>
            <li>{product.isReturnable ? t.returnable(`${t.aed} ${money(product.depositAmount)}`) : t.oneWay}</li>
            {tenant && <li>{t.deliveredBy(pick(lang, tenant.name, tenant.nameAr))}</li>}
          </ul>
        </section>
        <div className="sticky bottom-24 grid grid-cols-2 gap-3 bg-page/90 py-2 backdrop-blur">
          <button className="btn-outline" onClick={() => onSubscribe(n)}>{t.subscribe}</button>
          <button className="btn-primary" onClick={() => onAdd(n)}>{t.add}</button>
        </div>
      </div>
    </main>
  );
}

function CartTab({ home, products, cart, setCart, onBrowse, onPlaced }: {
  home?: Home; products: Product[]; cart: Cart; setCart: (fn: (c: Cart) => Cart) => void; onBrowse: () => void; onPlaced: () => void;
}) {
  const { lang, t } = useT();
  const days = Array.from({ length: 7 }, (_, i) => uaeDate(i + 1));
  const [day, setDay] = useState(days[0]!);
  const [slot, setSlot] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const lines = products.filter((p) => (cart[p.id] ?? 0) > 0).map((p) => ({ p, n: cart[p.id]! }));
  const total = lines.reduce((s, l) => s + Number(l.p.unitPrice) * l.n, 0);

  const checkout = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await request("/me/orders", { method: "POST", body: { deliveryDate: day, slot: slot || undefined, notes: notes || undefined, items: lines.map((l) => ({ productId: l.p.id, quantity: l.n })) } });
      onPlaced();
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  if (!lines.length) {
    return (
      <>
        <h1 className="text-xl font-semibold">{t.cart}</h1>
        <div className="card grid justify-items-center gap-4 py-10 text-center">
          <span className="grid size-20 place-items-center rounded-full bg-tint text-brand"><Icon name="cart" className="size-9" /></span>
          <p className="text-mute">{t.emptyCart}</p>
          <button className="btn-primary" onClick={onBrowse}>{t.browse}</button>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="text-xl font-semibold">{t.cart}</h1>
      <section className="card grid gap-3">
        {lines.map(({ p, n }) => {
          const name = pick(lang, p.name, p.nameAr);
          return (
            <div key={p.id} className="flex items-center gap-3">
              <span className="grid size-16 flex-none place-items-center rounded-2xl bg-tint"><Pic product={p} className="size-12" /></span>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-medium">{name}</p>
                <b className="text-sm">{t.aed} {money(Number(p.unitPrice) * n)}</b>
              </div>
              <Qty value={n} set={(v) => setCart((c) => ({ ...c, [p.id]: v }))} label={name} />
            </div>
          );
        })}
        {home && (
          <div className="flex gap-3 border-t border-rule pt-3 text-sm">
            <Icon name="pin" className="size-5 flex-none text-brand" />
            <div><p className="text-xs text-mute">{t.deliverTo}</p><p>{home.customer.address}</p></div>
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <SectionTitle>{t.deliveryDay}</SectionTitle>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {days.map((d) => <button key={d} className="chip min-h-11" aria-pressed={d === day} onClick={() => setDay(d)}>{fmtDate(lang, d)}</button>)}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t.slot}>
          {["", ...DELIVERY_SLOTS].map((s) => <button key={s || "any"} className="chip" aria-pressed={s === slot} onClick={() => setSlot(s)} dir="ltr">{s || t.anyTime}</button>)}
        </div>
        <label><span className="label">{t.notes}</span><input className="field" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></label>
      </section>

      <section className="card grid gap-2 text-sm">
        <SectionTitle>{t.priceDetails}</SectionTitle>
        <div className="flex justify-between"><span className="text-mute">{t.price}</span><span>{t.aed} {money(total)}</span></div>
        <div className="flex justify-between"><span className="text-mute">{t.deliveryCharges}</span><span className="text-ok">{t.free}</span></div>
        <div className="flex justify-between border-t border-rule pt-2 text-base font-semibold"><span>{t.totalAmount}</span><span>{t.aed} {money(total)}</span></div>
        <p className="text-xs text-mute">{t.depositNote}</p>
      </section>

      <section className="card flex items-center gap-3 text-sm">
        <Icon name="truck" className="size-6 flex-none text-brand" />
        <div><p className="text-xs text-mute">{t.payment}</p><p>{t.payOnDelivery}</p></div>
      </section>

      <Alert text={error} />
      <button className="btn-primary" disabled={busy} onClick={() => void checkout()}>{t.checkout} · {t.aed} {money(total)}</button>
    </>
  );
}

function OrdersTab() {
  const { lang, t } = useT();
  const [orders, setOrders] = useState<MyOrder[]>();
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  useEffect(() => void request<MyOrder[]>("/me/orders").then(setOrders, (e) => setError(errorText(t, e))), [t]);

  const cancel = async (id: string) => {
    try {
      await request(`/me/orders/${id}/cancel`, { method: "POST" });
      setOrders(await request<MyOrder[]>("/me/orders"));
      setNote(t.cancelled);
    } catch (e) {
      setError(errorText(t, e));
    }
  };

  return (
    <>
      <h1 className="text-xl font-semibold">{t.orders}</h1>
      {note && <p role="status" className="rounded-2xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok">{note}</p>}
      <Alert text={error} />
      {orders?.length === 0 && <p className="text-mute">{t.noOrders}</p>}
      {orders?.map((o) => (
        <article key={o.id} className="card grid gap-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <b className="block">{fmtDate(lang, o.deliveryDate)}{o.slot && <> · <SlotText slot={o.slot} /></>}</b>
              <span className="text-xs text-mute" dir="ltr">{o.orderNumber}</span>
              {o.recurringPlanId && <span className="ms-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-deep">{t.repeatTag}</span>}
            </div>
            <span className={`flex-none rounded-full px-3 py-1 text-xs font-medium ${o.status === "delivered" ? "bg-ok-soft text-ok" : o.status === "failed" || o.status === "cancelled" ? "bg-chip text-mute" : "bg-brand-soft text-brand-deep"}`}>{t.statuses[o.status]}</span>
          </div>
          <p className="text-sm">{o.items.map((i) => `${i.quantity} × ${pick(lang, i.product, i.productAr)}`).join(", ")} · {t.aed} {money(o.totalAmount)}</p>
          {o.deliveryOtp && <p className="text-sm">{t.yourCode}: <b className="tracking-widest" dir="ltr">{o.deliveryOtp}</b></p>}
          {o.status === "new" && <button className="btn w-fit text-bad" onClick={() => void cancel(o.id)}>{t.cancel}</button>}
        </article>
      ))}
    </>
  );
}

function PlansTab({ products, prefill }: { products: Product[]; prefill?: { productId: string; quantity: number } }) {
  const { lang, t } = useT();
  const [plans, setPlans] = useState<Plan[]>();
  const [productId, setProductId] = useState(prefill?.productId ?? "");
  const [quantity, setQuantity] = useState(prefill?.quantity ?? 2);
  const [everyWeeks, setEveryWeeks] = useState(1);
  const [weekday, setWeekday] = useState(() => new Date(`${uaeDate(1)}T00:00:00Z`).getUTCDay());
  const [slot, setSlot] = useState("");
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
      <div>
        <h1 className="text-xl font-semibold">{t.plans}</h1>
        <p className="text-sm text-mute">{t.plansHint}</p>
      </div>
      <Alert text={error} />
      {plans?.length === 0 && <p className="text-sm text-mute">{t.noPlans}</p>}
      {plans?.map((p) => {
        const prod = products.find((x) => x.id === p.productId);
        return (
          <article key={p.id} className={`card flex items-center gap-3 ${p.active ? "" : "opacity-60"}`}>
            <span className="grid size-14 flex-none place-items-center rounded-2xl bg-tint">{prod && <Pic product={prod} className="size-10" />}</span>
            <div className="min-w-0 flex-1">
              <b className="block truncate text-sm">{p.quantity} × {pick(lang, p.product, p.productAr)}</b>
              <span className="text-xs">{t.every} {t.everyWeeks[p.everyWeeks]} · {t.weekdays[p.weekday]}{p.slot && <> · <SlotText slot={p.slot} /></>}</span>
              <span className="block text-xs text-mute">{p.active ? `${t.next}: ${fmtDate(lang, p.nextDate)}` : t.paused}</span>
            </div>
            <button className="btn flex-none px-4" disabled={busy} onClick={() => void run(() => request(`/me/plans/${p.id}`, { method: "PATCH", body: { active: !p.active } }))}>
              {p.active ? t.pause : t.resume}
            </button>
          </article>
        );
      })}

      <form
        className="card grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => request("/me/plans", { method: "POST", body: { productId: product, quantity, everyWeeks, weekday, slot: slot || undefined } }));
        }}
      >
        <SectionTitle>{t.newPlan}</SectionTitle>
        <label><span className="label">{t.product}</span>
          <select className="field" value={product} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => <option key={p.id} value={p.id}>{pick(lang, p.name, p.nameAr)}</option>)}
          </select>
        </label>
        <div className="flex items-center justify-between"><span className="label mb-0">{t.quantity}</span><Qty label={t.quantity} value={quantity} min={1} set={setQuantity} /></div>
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
        <div className="flex flex-wrap gap-2" role="group" aria-label={t.slot}>
          {["", ...DELIVERY_SLOTS].map((s) => <button type="button" key={s || "any"} className="chip" aria-pressed={s === slot} onClick={() => setSlot(s)} dir="ltr">{s || t.anyTime}</button>)}
        </div>
        <button className="btn-primary" disabled={busy || !product}>{t.savePlan}</button>
      </form>
    </>
  );
}

function AccountTab({ me, home, onSignOut }: { me: Session; home?: Home; onSignOut: () => void }) {
  const { lang, t } = useT();
  return (
    <>
      <h1 className="text-xl font-semibold">{t.account}</h1>
      <section className="card flex items-center gap-4">
        <span className="grid size-14 flex-none place-items-center rounded-full bg-brand text-lg font-semibold text-white">{me.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
        <div className="min-w-0">
          <b className="block truncate">{pick(lang, me.name, me.nameAr)}</b>
          {home && <span className="block text-sm text-mute" dir="ltr">{home.customer.phone}</span>}
          {home && <span className="block text-sm text-mute">{home.customer.address}</span>}
        </div>
      </section>
      {home?.bottles.map((b) => (
        <section key={b.productId} className="grid grid-cols-2 gap-3">
          <div className="card">
            <p className="text-xs text-mute">{t.bottlesHeld}</p>
            <p className="text-3xl font-semibold">{b.held}</p>
            <p className="truncate text-xs text-mute">{pick(lang, b.product, b.productAr)}</p>
          </div>
          <div className="card">
            <p className="text-xs text-mute">{t.deposit}</p>
            <p className="text-3xl font-semibold">{money(b.depositHeld)}</p>
            <p className="text-xs text-mute">{t.aed}</p>
          </div>
        </section>
      ))}
      <section className="card flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm"><Icon name="globe" className="size-5 text-brand" />{t.language}</span>
        <LangButton />
      </section>
      <button className="btn text-bad" onClick={onSignOut}>{t.signOut}</button>
    </>
  );
}
