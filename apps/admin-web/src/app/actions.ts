"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiLogin, TOKEN_COOKIE } from "@/lib/api";
import { LANG_COOKIE } from "@/lib/i18n";

const secure = process.env.NODE_ENV === "production";

export async function loginAction(formData: FormData) {
  const result = await apiLogin({
    tenant: String(formData.get("tenant") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!result) redirect("/login?error=1");
  (await cookies()).set(TOKEN_COOKIE, result.accessToken, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 12 });
  redirect("/");
}

export async function logoutAction() {
  (await cookies()).delete(TOKEN_COOKIE);
  redirect("/login");
}

export async function toggleLangAction(formData: FormData) {
  const store = await cookies();
  const next = store.get(LANG_COOKIE)?.value === "ar" ? "en" : "ar";
  store.set(LANG_COOKIE, next, { sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 365 });
  const back = String(formData.get("back") ?? "/");
  redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/");
}
