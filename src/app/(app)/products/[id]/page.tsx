import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon, sizeLabel } from "@water-os/ui";
import { PhotoPicker } from "@/components/PhotoPicker";
import { ProductPic } from "@/components/ProductPic";
import { ErrorNote, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { canEditProducts } from "@/lib/roles";
import { getDict, pick } from "@/lib/i18n";
import type { Me, Product } from "@/lib/types";
import { removeProductImageAction, updateProductAction, uploadProductImageAction } from "../actions";

export default async function ProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { lang, t } = await getDict();
  const { id } = await params;
  const sp = await searchParams;
  const [products, me] = await Promise.all([api<Product[]>("/products"), api<Me>("/auth/me")]);
  const p = products.find((x) => x.id === id);
  if (!p) notFound();
  const canEdit = canEditProducts(me.user.role);
  const error = sp.error === "no-file" ? t.products.noFile : sp.error;

  return (
    <>
      <Link href="/products" className="inline-flex w-fit items-center gap-1 text-sm font-medium text-mute"><Icon name="back" className="size-4 rtl:rotate-180" /> {t.nav.products}</Link>
      <PageTitle action={<span className={`tag ${p.active ? "bg-ok-soft text-ok" : ""}`}>{p.active ? t.products.onSale : t.products.offSale}</span>}>
        {pick(lang, p.name, p.nameAr)}
      </PageTitle>
      <p className="-mt-3 text-mute"><bdi dir="ltr">{p.sku}</bdi> · <bdi dir="ltr">{sizeLabel(p)}</bdi> · {p.isReturnable ? t.products.returnableShort : t.products.oneWay}</p>
      <ErrorNote message={error} />
      {sp.saved && <p role="status" className="rounded-2xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok">{t.products.saved}</p>}
      {!canEdit && <p className="rounded-2xl bg-brand-soft px-4 py-3 text-sm font-medium text-brand-deep">{t.products.managersOnly}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <section className="card grid content-start gap-4">
          <h2 className="text-lg font-semibold">{t.products.photo}</h2>
          <div className="relative grid aspect-square place-items-center rounded-3xl bg-tint p-6">
            <ProductPic product={p} className="h-full w-full" />
            <span className="tag absolute start-3 top-3 bg-surface">{p.imageVersion ? t.products.yours : t.products.drawn}</span>
          </div>
          <p className="text-sm text-mute">{t.products.photoHint}</p>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <form action={uploadProductImageAction}>
                <input type="hidden" name="id" value={p.id} />
                <PhotoPicker label={p.imageVersion ? t.products.replacePhoto : t.products.choosePhoto} />
              </form>
              {p.imageVersion && (
                <form action={removeProductImageAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="btn text-bad"><Icon name="trash" className="size-5" /> {t.products.removePhoto}</button>
                </form>
              )}
            </div>
          )}
        </section>

        <section className="card grid content-start gap-4">
          <h2 className="text-lg font-semibold">{t.products.details}</h2>
          <form action={updateProductAction} className="grid gap-4 md:grid-cols-2">
            <input type="hidden" name="id" value={p.id} />
            <fieldset disabled={!canEdit} className="contents">
              <label><span className="label">{t.products.name}</span><input className="field" name="name" required defaultValue={p.name} /></label>
              <label><span className="label">{t.products.nameAr}</span><input className="field" name="nameAr" dir="rtl" defaultValue={p.nameAr ?? ""} /></label>
              <label><span className="label">{t.products.price} ({t.common.aed})</span><input className="field" name="unitPrice" type="number" step="0.01" min="0" required defaultValue={p.unitPrice} /></label>
              <label><span className="label">{t.products.deposit} ({t.common.aed})</span><input className="field" name="depositAmount" type="number" step="0.01" min="0" defaultValue={p.depositAmount} /></label>
              <label className="flex items-start gap-3 md:col-span-2">
                <input type="checkbox" name="active" defaultChecked={p.active} className="mt-0.5 size-5 accent-brand" />
                <span><span className="block font-medium">{t.products.onSale}</span><span className="text-sm text-mute">{t.products.onSaleHint}</span></span>
              </label>
              {canEdit && <div className="md:col-span-2"><button className="btn-primary">{t.products.save}</button></div>}
            </fieldset>
          </form>
        </section>
      </div>
    </>
  );
}
