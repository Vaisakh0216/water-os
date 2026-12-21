import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const TOKEN_COOKIE = "wos_token";
const API_URL = process.env.API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(public status: number, message: string, public issues?: { path: string; message: string }[]) {
    super(message);
  }
}

/** Calls the Water OS API with the signed-in user's token. Sends the user to /login on 401. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!token) redirect("/login");
  const { json, ...rest } = init;
  const res = await fetch(`${API_URL}/v1${path}`, {
    ...rest,
    cache: "no-store",
    headers: {
      authorization: `Bearer ${token}`,
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...rest.headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 401) redirect("/login");
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(body.message) ? body.message.join(", ") : (body.message ?? res.statusText);
    throw new ApiError(res.status, msg, body.issues);
  }
  return body as T;
}

export async function apiLogin(input: { tenant: string; email: string; password: string }) {
  const res = await fetch(`${API_URL}/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as { accessToken: string };
}

/** Turns an ApiError into a short message for a ?error= query string. */
export function errorMessage(e: unknown) {
  if (e instanceof ApiError) {
    return e.issues?.length ? e.issues.map((i) => `${i.path}: ${i.message}`).join("; ") : e.message;
  }
  throw e;
}
