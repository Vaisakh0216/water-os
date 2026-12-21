import { Suspense } from "react";
import { loginAction } from "../actions";
import { LangToggle } from "@/components/LangToggle";
import { Logo } from "@/components/Logo";
import { getDict } from "@/lib/i18n";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getDict();
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-md rounded-[32px] bg-surface p-8 shadow-[0_10px_30px_#6f9cc033]">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3 text-2xl font-bold"><Logo /> {t.appName}</div>
          <Suspense><LangToggle label={t.switchTo} /></Suspense>
        </div>
        <h1 className="mb-6 text-3xl font-bold leading-tight">{t.login.title}</h1>
        {error && <p role="alert" className="mb-4 rounded-2xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{t.login.error}</p>}
        <form action={loginAction} className="grid gap-4">
          <label><span className="label">{t.login.company}</span><input className="field bg-tint" name="tenant" required autoComplete="organization" defaultValue="saraab" /></label>
          <label><span className="label">{t.login.email}</span><input className="field bg-tint" name="email" type="email" required autoComplete="username" /></label>
          <label><span className="label">{t.login.password}</span><input className="field bg-tint" name="password" type="password" required minLength={8} autoComplete="current-password" /></label>
          <button className="btn-primary mt-2 min-h-13 text-base">{t.login.submit}</button>
        </form>
        {process.env.NODE_ENV !== "production" && <p className="mt-6 text-xs text-mute">{t.login.demo}</p>}
      </div>
    </main>
  );
}
