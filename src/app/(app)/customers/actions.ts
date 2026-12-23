"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api, errorMessage } from "@/lib/api";

const opt = (v: FormDataEntryValue | null) => (v && String(v).trim() ? String(v).trim() : undefined);

export async function createCustomerAction(formData: FormData) {
  let id: string;
  try {
    const row = await api<{ id: string }>("/customers", {
      method: "POST",
      json: {
        name: opt(formData.get("name")),
        nameAr: opt(formData.get("nameAr")),
        type: opt(formData.get("type")),
        phone: opt(formData.get("phone")),
        email: opt(formData.get("email")),
        address: opt(formData.get("address")),
        area: opt(formData.get("area")),
      },
    });
    id = row.id;
  } catch (e) {
    redirect(`/customers?new=1&error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath("/customers");
  redirect(`/customers/${id}`);
}

export async function updateLocationAction(formData: FormData) {
  const id = String(formData.get("id"));
  try {
    await api(`/customers/${id}`, { method: "PATCH", json: { latitude: opt(formData.get("latitude")), longitude: opt(formData.get("longitude")) } });
  } catch (e) {
    redirect(`/customers/${id}?error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath(`/customers/${id}`);
  redirect(`/customers/${id}`);
}
