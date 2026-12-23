import { Suspense } from "react";
import { loginAction } from "../actions";
import { LangToggle } from "@/components/LangToggle";
import { Logo as DropLogo } from "@water-os/ui";
import { getDict } from "@/lib/i18n";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getDict();
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="flex flex-col justify-between bg-[radial-gradient(120%_80%_at_30%_0%,#6fb3ec_0%,#3b8fd6_45%,#2470b5_100%)] p-6 text-white md:p-12">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-2xl font-semibold"><DropLogo className="size-10" /> {t.appName}</div>
          <div className="md:hidden"><Suspense><LangToggle label={t.switchTo} /></Suspense></div>
        </div>
        <div className="py-10 md:py-0">
          <DropLogo className="mb-6 hidden size-28 drop-shadow-lg md:block" />
          <p className="max-w-md text-3xl leading-tight font-semibold tracking-tight md:text-4xl">{t.login.tagline}</p>
        </div>
        <span className="hidden md:block" />
      </section>
      <section className="-mt-8 grid place-items-center rounded-t-[36px] bg-surface p-6 md:mt-0 md:rounded-none md:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 hidden justify-end md:flex"><Suspense><LangToggle label={t.switchTo} /></Suspense></div>
          <h1 className="mb-6 text-3xl leading-tight font-semibold">{t.login.title}</h1>
          {error && <p role="alert" className="mb-4 rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{t.login.error}</p>}
          <form action={loginAction} className="grid gap-4">
            <label><span className="label">{t.login.company}</span><input className="field" name="tenant" required autoComplete="organization" defaultValue="saraab" /></label>
            <label><span className="label">{t.login.email}</span><input className="field" name="email" type="email" required autoComplete="username" /></label>
            <label><span className="label">{t.login.password}</span><input className="field" name="password" type="password" required minLength={8} autoComplete="current-password" /></label>
            <button className="btn-primary mt-2 min-h-13 text-base">{t.login.submit}</button>
          </form>
          {process.env.NODE_ENV !== "production" && <p className="mt-6 text-xs text-mute">{t.login.demo}</p>}
        </div>
      </section>
    </main>
  );
}
