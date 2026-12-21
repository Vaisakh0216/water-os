"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api, errorMessage } from "@/lib/api";

export async function createOrderAction(formData: FormData) {
  const items = [...formData.entries()]
    .filter(([k, v]) => k.startsWith("qty:") && Number(v) > 0)
    .map(([k, v]) => ({ productId: k.slice(4), quantity: Number(v) }));
  let id: string;
  try {
    const order = await api<{ id: string }>("/orders", {
      method: "POST",
      json: {
        customerId: formData.get("customerId"),
        channel: formData.get("channel"),
        deliveryDate: formData.get("deliveryDate"),
        slot: formData.get("slot") || undefined,
        notes: formData.get("notes") || undefined,
        items,
      },
    });
    id = order.id;
  } catch (e) {
    redirect(`/orders?new=1&error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath("/orders");
  redirect(`/orders/${id}`);
}

export async function setStatusAction(formData: FormData) {
  const id = String(formData.get("id"));
  try {
    await api(`/orders/${id}/status`, { method: "POST", json: { status: formData.get("status") } });
  } catch (e) {
    redirect(`/orders/${id}?error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath(`/orders/${id}`);
  redirect(`/orders/${id}`);
}

export async function deliverAction(formData: FormData) {
  const id = String(formData.get("id"));
  const productIds = formData.getAll("productId").map(String);
  const lines = productIds.map((productId) => ({
    productId,
    deliveredFull: Number(formData.get(`full:${productId}`) ?? 0),
    collectedEmpty: Number(formData.get(`empty:${productId}`) ?? 0),
  }));
  try {
    await api(`/orders/${id}/deliver`, {
      method: "POST",
      json: { idempotencyKey: formData.get("idempotencyKey"), lines, note: formData.get("note") || undefined },
    });
  } catch (e) {
    redirect(`/orders/${id}?error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath(`/orders/${id}`);
  redirect(`/orders/${id}`);
}
