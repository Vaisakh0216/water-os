import { cookies } from "next/headers";
import { TOKEN_COOKIE } from "@/lib/api";

const API_URL = process.env.API_URL ?? "http://localhost:4000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Delivery photos live behind the API's sign-in. The browser cannot send the
 * API token (it is an httpOnly cookie on this site), so this route fetches the
 * image with the signed-in user's token and passes it through.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ orderId: string; photoId: string }> }) {
  const { orderId, photoId } = await params;
  if (!UUID.test(orderId) || !UUID.test(photoId)) return new Response("Not found", { status: 404 });
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!token) return new Response("Sign in first", { status: 401 });
  const res = await fetch(`${API_URL}/v1/orders/${orderId}/photos/${photoId}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) return new Response(res.status === 404 ? "Not found" : "Could not load photo", { status: res.status });
  return new Response(res.body, {
    headers: {
      "content-type": res.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
