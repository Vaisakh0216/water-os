import { Suspense } from "react";
import { logoutAction } from "../actions";
import { LangToggle } from "@/components/LangToggle";
import { Logo } from "@/components/Logo";
import { NavLinks } from "@/components/NavLinks";
import { api } from "@/lib/api";
import { getDict, pick } from "@/lib/i18n";
import type { Me } from "@/lib/types";

const ICONS = {
  overview: "M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z",
  customers: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0",
  orders: "M4 4h16v4H4zm0 6h16v10H4zm4 3v2h8v-2z",
  bottles: "M9 2h6v3l2 3v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8l2-3zm0 10h6",
  messages: "M4 5h16v11H9l-5 4z",
  dispatch: "M3 6h11v9H3zm11 3h4l3 3v3h-7zM7 18a2 2 0 1 0 0-.1zm11 0a2 2 0 1 0 0-.1z",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { lang, t } = await getDict();
  const me = await api<Me>("/auth/me");
  const nav = [
    { href: "/", label: t.nav.overview, icon: ICONS.overview },
    { href: "/customers", label: t.nav.customers, icon: ICONS.customers },
    { href: "/orders", label: t.nav.orders, icon: ICONS.orders },
    { href: "/dispatch", label: t.nav.dispatch, icon: ICONS.dispatch },
    { href: "/bottles", label: t.nav.bottles, icon: ICONS.bottles },
    { href: "/messages", label: t.nav.messages, icon: ICONS.messages },
  ];
  const initials = me.user.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] gap-3.5 md:grid-cols-[240px_minmax(0,1fr)] md:p-3.5">
      <aside className="sticky top-3.5 hidden h-[calc(100dvh-28px)] flex-col gap-1 rounded-[28px] bg-surface px-3.5 py-6 shadow-[0_10px_30px_#6f9cc033] md:flex">
        <div className="flex items-center gap-2.5 px-2.5 pb-6 text-[22px] font-bold"><Logo /> {t.appName}</div>
        <NavLinks items={nav} />
        <div className="mt-auto rounded-[20px] bg-tint p-3.5 text-[13px] text-mute">
          <b className="block text-sm text-ink">{pick(lang, me.tenant.name, me.tenant.nameAr)}</b>
          {me.user.name}
          <form action={logoutAction}><button className="mt-2 text-xs font-semibold text-ink underline">{t.signOut}</button></form>
        </div>
      </aside>
      <div className="min-h-dvh bg-surface pb-20 md:min-h-[calc(100dvh-28px)] md:rounded-[28px] md:pb-0 md:shadow-[0_10px_30px_#6f9cc033]">
        <header className="flex items-center justify-end gap-3 px-4 pt-5 md:px-8">
          <Suspense><LangToggle label={t.switchTo} /></Suspense>
          <div className="grid size-11 place-items-center rounded-full bg-ink text-sm font-bold text-white" title={me.user.name}>{initials}</div>
        </header>
        <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5 px-4 pt-2 pb-8 md:px-8">{children}</div>
      </div>
      <NavLinks items={nav} mobile />
    </div>
  );
}
