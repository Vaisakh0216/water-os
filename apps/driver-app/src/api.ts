import type { FailureReason, OrderStatus, ProofInput, RouteStatus } from "@water-os/validation";
import { kv } from "./store";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export interface Session { token: string; name: string; tenant: string; expiresAt: number }
export interface StopItem { orderId: string; productId: string; product: string; productAr: string | null; isReturnable: boolean; quantity: number; customerHolds: number }
export interface Stop {
  id: string; routeId: string; sequence: number; orderId: string; orderNumber: string; status: OrderStatus; slot: string | null;
  customerId: string; customerCode: string; customer: string; customerAr: string | null; address: string; area: string | null; phone: string; quantity: number; items: StopItem[];
  latitude: number | null; longitude: number | null;
}
export interface StockLine { productId: string; product: string; productAr: string | null; isReturnable: boolean; loaded: number; delivered: number; onVanFull: number; onVanEmpty: number }
export interface Route { id: string; code: string; status: RouteStatus; routeDate: string; vehicle: string; capacity: number; depot: string | null; depotAr: string | null; stock: StockLine[]; stops: Stop[] }
export interface Day { date: string; routes: Route[] }
export interface Product { id: string; sku: string; name: string; nameAr: string | null; sizeLitres: string; isReturnable: boolean; imageVersion: number | null }

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function getSession(): Promise<Session | undefined> {
  const s = await kv.get<Session>("session");
  return s && s.expiresAt > Date.now() ? s : undefined;
}

export async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const session = await getSession();
  const form = init.body instanceof FormData;
  const res = await fetch(`${API_URL}/v1${path}`, {
    method: init.method ?? "GET",
    // For FormData the browser sets the multipart content type itself.
    headers: { ...(form ? {} : { "content-type": "application/json" }), ...(session ? { authorization: `Bearer ${session.token}` } : {}) },
    body: init.body === undefined ? undefined : form ? (init.body as FormData) : JSON.stringify(init.body),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, Array.isArray(body.message) ? body.message.join(", ") : (body.message ?? res.statusText));
  return body as T;
}

export async function login(tenant: string, email: string, password: string): Promise<Session> {
  const body = await request<{ accessToken: string; user: { name: string; role: string }; tenant: { name: string } }>("/auth/login", {
    method: "POST",
    body: { tenant, email, password },
  });
  if (body.user.role !== "driver") throw new HttpError(403, "driver-only");
  const session = { token: body.accessToken, name: body.user.name, tenant: body.tenant.name, expiresAt: Date.now() + 11 * 3600_000 };
  await kv.set("session", session);
  return session;
}

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Fetches today's routes, falling back to the last copy saved on this phone. */
export async function loadDay(date: string): Promise<{ day: Day; offline: boolean }> {
  try {
    const day = await request<Day>(`/driver/routes?date=${date}`);
    await kv.set(`day:${date}`, day);
    return { day, offline: false };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    const cached = await kv.get<Day>(`day:${date}`);
    if (cached) return { day: cached, offline: true };
    throw e;
  }
}

/** The company's products, for pictures. Falls back to the copy saved on this phone. */
export async function loadProducts(): Promise<Product[]> {
  try {
    const products = await request<Product[]>("/products");
    await kv.set("products", products);
    return products;
  } catch {
    return (await kv.get<Product[]>("products")) ?? [];
  }
}

export type { FailureReason, ProofInput };
