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

export async function optimiseAction(fd: FormData) {
  const date = String(fd.get("date"));
  let res: { beforeKm: number; afterKm: number; missingLocation: number };
  try {
    res = await api(`/routes/${fd.get("routeId")}/optimise`, { method: "POST" });
  } catch (e) {
    redirect(back(date, `&error=${encodeURIComponent(errorMessage(e))}`));
  }
  revalidatePath("/dispatch");
  redirect(back(date, `&optimised=${encodeURIComponent([fd.get("code"), res.beforeKm, res.afterKm, res.missingLocation].join("|"))}`));
}

/** Van stock page actions: they return to /dispatch/<routeId>. */
async function onRoute(routeId: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    redirect(`/dispatch/${routeId}?error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath(`/dispatch/${routeId}`);
  redirect(`/dispatch/${routeId}`);
}

const int = (v: FormDataEntryValue | null) => (v === null || String(v).trim() === "" ? 0 : Number(v));

export async function loadVanAction(fd: FormData) {
  const routeId = String(fd.get("routeId"));
  const lines = fd.getAll("productId").map((id) => ({ productId: String(id), full: int(fd.get(`full:${id}`)) }));
  const note = String(fd.get("note") ?? "").trim() || undefined;
  await onRoute(routeId, () => api(`/routes/${routeId}/load`, { method: "POST", json: { lines, note } }));
}

export async function reconcileAction(fd: FormData) {
  const routeId = String(fd.get("routeId"));
  const lines = fd.getAll("productId").map((id) => ({ productId: String(id), countedFull: int(fd.get(`full:${id}`)), countedEmpty: int(fd.get(`empty:${id}`)) }));
  const note = String(fd.get("note") ?? "").trim() || undefined;
  await onRoute(routeId, () => api(`/routes/${routeId}/reconcile`, { method: "POST", json: { lines, note } }));
}

/** Quantities from qty:<productId> fields, skipping zeros. */
const itemsOf = (fd: FormData) =>
  [...fd.entries()]
    .filter(([k, v]) => k.startsWith("qty:") && Number(v) > 0)
    .map(([k, v]) => ({ productId: k.slice(4), quantity: Number(v) }));

const stopBack = (date: string, done: string) => back(date, `&done=${done}`);

/** Runs a stop change; on error reopens the same form with the message. */
async function runStop(date: string, fn: () => Promise<unknown>, done: string, reopen: string) {
  try {
    await fn();
  } catch (e) {
    redirect(back(date, `${reopen}&error=${encodeURIComponent(errorMessage(e))}`));
  }
  revalidatePath("/dispatch");
  redirect(stopBack(date, done));
}

export async function addStopAction(fd: FormData) {
  const date = String(fd.get("date"));
  const routeId = String(fd.get("routeId"));
  const position = Number(fd.get("position")) || undefined;
  await runStop(
    date,
    () => api(`/routes/${routeId}/stops`, {
      method: "POST",
      json: { customerId: fd.get("customerId"), slot: String(fd.get("slot") ?? "").trim() || undefined, notes: String(fd.get("notes") ?? "").trim() || undefined, items: itemsOf(fd), position },
    }),
    "stopAdded",
    `&addStop=${routeId}`,
  );
}

export async function updateStopAction(fd: FormData) {
  const date = String(fd.get("date"));
  const routeId = String(fd.get("routeId"));
  const orderId = String(fd.get("orderId"));
  const items = itemsOf(fd);
  const sig = (xs: { productId: string; quantity: number }[]) => xs.map((x) => `${x.productId}:${x.quantity}`).sort().join(",");
  const json: Record<string, unknown> = { slot: String(fd.get("slot") ?? "").trim(), notes: String(fd.get("notes") ?? "").trim() };
  // Only send items when they changed, so an order with a product that is now off sale can still get a new slot or note.
  if (sig(items) !== String(fd.get("origItems") ?? "")) json.items = items;
  const position = Number(fd.get("position"));
  if (position && position !== Number(fd.get("origPosition"))) json.position = position;
  await runStop(date, () => api(`/routes/${routeId}/stops/${orderId}`, { method: "PATCH", json }), "stopSaved", `&editStop=${orderId}`);
}

export async function deleteStopAction(fd: FormData) {
  const date = String(fd.get("date"));
  const routeId = String(fd.get("routeId"));
  const orderId = String(fd.get("orderId"));
  await runStop(date, () => api(`/routes/${routeId}/stops/${orderId}/cancel`, { method: "POST", json: { reason: String(fd.get("reason") ?? "").trim() } }), "stopDeleted", `&editStop=${orderId}`);
}
