"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api, errorMessage } from "@/lib/api";

const opt = (v: FormDataEntryValue | null) => (v && String(v).trim() ? String(v).trim() : undefined);

export async function createProductAction(formData: FormData) {
  let id: string;
  try {
    const row = await api<{ id: string }>("/products", {
      method: "POST",
      json: {
        sku: opt(formData.get("sku")),
        name: opt(formData.get("name")),
        nameAr: opt(formData.get("nameAr")),
        sizeLitres: opt(formData.get("sizeLitres")),
        isReturnable: formData.get("isReturnable") === "on",
        unitPrice: opt(formData.get("unitPrice")),
        depositAmount: opt(formData.get("depositAmount")) ?? 0,
      },
    });
    id = row.id;
  } catch (e) {
    redirect(`/products?new=1&error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath("/products");
  redirect(`/products/${id}`);
}

export async function updateProductAction(formData: FormData) {
  const id = String(formData.get("id"));
  try {
    await api(`/products/${id}`, {
      method: "PATCH",
      json: {
        name: opt(formData.get("name")),
        nameAr: String(formData.get("nameAr") ?? "").trim(),
        unitPrice: opt(formData.get("unitPrice")),
        depositAmount: opt(formData.get("depositAmount")),
        active: formData.get("active") === "on",
      },
    });
  } catch (e) {
    redirect(`/products/${id}?error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath("/products");
  redirect(`/products/${id}?saved=1`);
}

export async function uploadProductImageAction(formData: FormData) {
  const id = String(formData.get("id"));
  const file = formData.get("image");
  try {
    if (!(file instanceof File) || file.size === 0) throw new Error("no-file");
    const body = new FormData();
    body.set("image", file, file.name || "photo");
    await api(`/products/${id}/image`, { method: "POST", body });
  } catch (e) {
    redirect(`/products/${id}?error=${encodeURIComponent(e instanceof Error && e.message === "no-file" ? "no-file" : errorMessage(e))}`);
  }
  revalidatePath("/products");
  redirect(`/products/${id}`);
}

export async function removeProductImageAction(formData: FormData) {
  const id = String(formData.get("id"));
  try {
    await api(`/products/${id}/image`, { method: "DELETE" });
  } catch (e) {
    redirect(`/products/${id}?error=${encodeURIComponent(errorMessage(e))}`);
  }
  revalidatePath("/products");
  redirect(`/products/${id}`);
}
