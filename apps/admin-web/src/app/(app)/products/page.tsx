import Link from "next/link";
import { sizeLabel } from "@water-os/ui";
import { ProductPic } from "@/components/ProductPic";
import { ErrorNote, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { canEditProducts } from "@/lib/roles";
import { fmtMoney, getDict, pick } from "@/lib/i18n";
import type { Me, Product } from "@/lib/types";
import { createProductAction } from "./actions";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ new?: string; error?: string }> }) {
  const { lang, t } = await getDict();
  const sp = await searchParams;
  const [products, me] = await Promise.all([api<Product[]>("/products"), api<Me>("/auth/me")]);
  const canEdit = canEditProducts(me.user.role);
  return (
    <>
      <PageTitle action={canEdit && <Link href={sp.new ? "/products" : "/products?new=1"} className="btn-primary">{t.products.add}</Link>}>{t.nav.products}</PageTitle>

      {canEdit && sp.new && (
        <form action={createProductAction} className="card grid gap-4 md:grid-cols-3">
          <div className="md:col-span-3"><ErrorNote message={sp.error} /></div>
          <label><span className="label">{t.products.sku}</span><input className="field" name="sku" required dir="ltr" placeholder="BTL-19L" /></label>
          <label><span className="label">{t.products.name}</span><input className="field" name="name" required /></label>
          <label><span className="label">{t.products.nameAr}</span><input className="field" name="nameAr" dir="rtl" /></label>
          <label><span className="label">{t.products.size}</span><input className="field" name="sizeLitres" type="number" step="0.01" min="0.01" required /></label>
          <label><span className="label">{t.products.price} ({t.common.aed})</span><input className="field" name="unitPrice" type="number" step="0.01" min="0" required /></label>
          <label><span className="label">{t.products.deposit} ({t.common.aed})</span><input className="field" name="depositAmount" type="number" step="0.01" min="0" defaultValue="0" /></label>
          <label className="flex items-center gap-3 md:col-span-3"><input type="checkbox" name="isReturnable" className="size-5 accent-brand" /> {t.products.returnable}</label>
          <div className="md:col-span-3"><button className="btn-primary">{t.products.create}</button></div>
        </form>
      )}

      {products.length === 0 ? <p className="card text-mute">{t.products.empty}</p> : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4">
          {products.map((p) => (
            <Link key={p.id} href={`/products/${p.id}`} className={`card grid gap-3 p-3 transition hover:border-brand hover:shadow-[0_8px_20px_#3b8fd61f] ${p.active ? "" : "opacity-60"}`}>
              <span className="relative grid aspect-square place-items-center rounded-2xl bg-tint p-4">
                <ProductPic product={p} className="h-full w-full" />
                {!p.active && <span className="tag absolute start-2 top-2 bg-surface">{t.products.offSale}</span>}
              </span>
              <span className="grid gap-0.5 px-1">
                <b className="line-clamp-2 font-medium">{pick(lang, p.name, p.nameAr)}</b>
                <span className="text-xs text-mute"><bdi dir="ltr">{sizeLabel(p)}</bdi> · {p.isReturnable ? t.products.returnableShort : t.products.oneWay}</span>
                <span className="mt-1 flex items-baseline justify-between gap-2">
                  <b className="text-lg font-semibold text-brand-deep">{t.common.aed} {fmtMoney(lang, p.unitPrice)}</b>
                  {Number(p.depositAmount) > 0 && <span className="text-xs text-mute">{t.products.deposit} {fmtMoney(lang, p.depositAmount)}</span>}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
