"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api, errorMessage } from "@/lib/api";

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Runs a driver change, then returns to the list with a note or the error. */
async function run(fn: () => Promise<unknown>, done: string, onError: string) {
  try {
    await fn();
  } catch (e) {
    redirect(`/drivers?${onError}&error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath("/drivers");
  revalidatePath("/dispatch");
  redirect(`/drivers?done=${done}`);
}

export async function createDriverAction(fd: FormData) {
  await run(
    () => api("/drivers", { method: "POST", json: { name: text(fd, "name"), email: text(fd, "email"), phone: text(fd, "phone") || undefined, password: String(fd.get("password") ?? "") } }),
    "added",
    "new=1",
  );
}

export async function updateDriverAction(fd: FormData) {
  const id = text(fd, "id");
  await run(
    () => api(`/drivers/${id}`, { method: "PATCH", json: { name: text(fd, "name"), email: text(fd, "email"), phone: text(fd, "phone") } }),
    "saved",
    `edit=${id}`,
  );
}

export async function setDriverActiveAction(fd: FormData) {
  const id = text(fd, "id");
  const active = fd.get("active") === "true";
  await run(() => api(`/drivers/${id}`, { method: "PATCH", json: { active } }), active ? "activated" : "deactivated", `edit=${id}&all=1`);
}

export async function resetDriverPasswordAction(fd: FormData) {
  const id = text(fd, "id");
  await run(() => api(`/drivers/${id}/password`, { method: "POST", json: { password: String(fd.get("password") ?? "") } }), "passwordSet", `edit=${id}`);
}
