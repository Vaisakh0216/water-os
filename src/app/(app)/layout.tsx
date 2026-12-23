import { Suspense } from "react";
import { logoutAction } from "../actions";
import { LangToggle } from "@/components/LangToggle";
import { Logo } from "@/components/Logo";
import { NavLinks } from "@/components/NavLinks";
import { api } from "@/lib/api";
import { getDict, pick } from "@/lib/i18n";
import type { Me } from "@/lib/types";
import type { IconName } from "@water-os/ui";


export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { lang, t } = await getDict();
  const me = await api<Me>("/auth/me");
  const nav = [
    { href: "/", label: t.nav.overview, icon: "grid" },
    { href: "/customers", label: t.nav.customers, icon: "users" },
    { href: "/orders", label: t.nav.orders, icon: "orders" },
    { href: "/dispatch", label: t.nav.dispatch, icon: "truck" },
    ...(me.user.role === "finance" ? [] : [{ href: "/drivers", label: t.nav.drivers, icon: "wheel" as const }]),
    { href: "/products", label: t.nav.products, icon: "box" },
    { href: "/bottles", label: t.nav.bottles, icon: "bottle" },
    { href: "/messages", label: t.nav.messages, icon: "message" },
  ] satisfies { href: string; label: string; icon: IconName }[];
  const initials = me.user.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 border-e border-rule bg-surface px-4 py-6 md:flex">
        <div className="flex items-center gap-2.5 px-2 pb-6 text-xl font-semibold"><Logo /> {t.appName}</div>
        <NavLinks items={nav} />
        <div className="mt-auto rounded-3xl bg-tint p-4 text-[13px] text-mute">
          <b className="block text-sm font-semibold text-ink">{pick(lang, me.tenant.name, me.tenant.nameAr)}</b>
          {me.user.name}
          <form action={logoutAction}><button className="mt-2 text-xs font-medium text-brand-deep underline">{t.signOut}</button></form>
        </div>
      </aside>
      <div className="min-h-dvh pb-24 md:pb-0">
        <header className="flex items-center justify-between gap-3 px-4 pt-5 md:justify-end md:px-8">
          <div className="flex items-center gap-2 text-lg font-semibold md:hidden"><Logo size={32} /> {t.appName}</div>
          <div className="flex items-center gap-3">
            <Suspense><LangToggle label={t.switchTo} /></Suspense>
            <div className="grid size-11 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand-deep" title={me.user.name}>{initials}</div>
          </div>
        </header>
        <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5 px-4 pt-2 pb-8 md:px-8">{children}</div>
      </div>
      <NavLinks items={nav} mobile />
    </div>
  );
}
