import type { OrderChannel, OrderStatus } from "@water-os/validation";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
/** Which company this app belongs to. Each water company gets its own build or subdomain. */
export const TENANT = import.meta.env.VITE_TENANT ?? "saraab";

export interface Session { token: string; name: string; nameAr: string | null; tenant: string; tenantAr: string | null }
export interface Product { id: string; sku: string; name: string; nameAr: string | null; sizeLitres: string; isReturnable: boolean; unitPrice: string; depositAmount: string; imageVersion: number | null }
export interface MyOrder {
  id: string; orderNumber: string; status: OrderStatus; channel: OrderChannel; deliveryDate: string; slot: string | null; totalAmount: string;
  deliveryOtp?: string; recurringPlanId: string | null; items: { productId: string; product: string; productAr: string | null; quantity: number }[];
}
export interface Home {
  customer: { name: string; nameAr: string | null; address: string; phone: string; code: string };
  tenant: { name: string; nameAr: string | null; currency: string };
  bottles: { productId: string; product: string; productAr: string | null; held: number; depositHeld: string }[];
  upcoming: MyOrder[];
}
export interface Plan { id: string; productId: string; product: string; productAr: string | null; quantity: number; everyWeeks: number; weekday: number; slot: string | null; nextDate: string; active: boolean }

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const KEY = "wos-customer-session";
export const session = {
  get: (): Session | null => JSON.parse(localStorage.getItem(KEY) ?? "null"),
  set: (s: Session) => localStorage.setItem(KEY, JSON.stringify(s)),
  clear: () => localStorage.removeItem(KEY),
};

export async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const s = session.get();
  const res = await fetch(`${API_URL}/v1${path}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", ...(s ? { authorization: `Bearer ${s.token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, Array.isArray(body.message) ? body.message.join(", ") : (body.message ?? res.statusText));
  return body as T;
}

/** Calendar dates in the UAE, as YYYY-MM-DD. */
export function uaeDate(offsetDays = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date(Date.now() + offsetDays * 86400_000));
}

/** The basket, kept on the phone until checkout: product id → quantity. */
export type Cart = Record<string, number>;
const CART_KEY = "wos-customer-cart";
export const cartStore = {
  get: (): Cart => JSON.parse(localStorage.getItem(CART_KEY) ?? "{}"),
  set: (c: Cart) => localStorage.setItem(CART_KEY, JSON.stringify(c)),
};
