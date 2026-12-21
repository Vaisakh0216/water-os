"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api, errorMessage } from "@/lib/api";

const back = (date: string, extra = "") => `/dispatch?date=${encodeURIComponent(date)}${extra}`;

async function run(date: string, fn: () => Promise<unknown>, onError = "") {
  try {
    await fn();
  } catch (e) {
    redirect(back(date, `${onError}&error=${encodeURIComponent(errorMessage(e))}`));
  }
  revalidatePath("/dispatch");
  redirect(back(date));
}

export async function createRouteAction(fd: FormData) {
  const date = String(fd.get("date"));
  await run(date, () => api("/routes", { method: "POST", json: { routeDate: date, code: fd.get("code"), vehicleId: fd.get("vehicleId"), driverId: fd.get("driverId") } }), "&newRoute=1");
}

export async function createVanAction(fd: FormData) {
  const date = String(fd.get("date"));
  await run(date, () => api("/vehicles", { method: "POST", json: { code: fd.get("code"), plate: fd.get("plate") || undefined, capacity: fd.get("capacity") } }), "&newVan=1");
}

export async function assignAction(fd: FormData) {
  const date = String(fd.get("date"));
  const orderIds = fd.getAll("orderId").map(String);
  await run(date, () => api(`/routes/${fd.get("routeId")}/orders`, { method: "POST", json: { orderIds } }));
}

export async function unassignAction(fd: FormData) {
  const date = String(fd.get("date"));
  await run(date, () => api(`/routes/${fd.get("routeId")}/orders/${fd.get("orderId")}`, { method: "DELETE" }));
}

export async function moveAction(fd: FormData) {
  const date = String(fd.get("date"));
  const order = String(fd.get("order")).split(",");
  const i = Number(fd.get("index"));
  const j = i + (fd.get("dir") === "up" ? -1 : 1);
  if (j < 0 || j >= order.length) redirect(back(date));
  [order[i], order[j]] = [order[j]!, order[i]!];
  await run(date, () => api(`/routes/${fd.get("routeId")}/sequence`, { method: "POST", json: { orderIds: order } }));
}

export async function startRouteAction(fd: FormData) {
  const date = String(fd.get("date"));
  await run(date, () => api(`/routes/${fd.get("routeId")}/start`, { method: "POST" }));
}
