import { kindOf, ProductArt } from "@water-os/ui";
import type { Product } from "@/lib/types";

/** The company's own product photo when it uploaded one, otherwise the drawn picture. */
export function ProductPic({ product, className = "" }: { product: Pick<Product, "id" | "sku" | "sizeLitres" | "isReturnable" | "imageVersion">; className?: string }) {
  if (product.imageVersion) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/product-images/${product.id}?v=${product.imageVersion}`} alt="" className={`object-contain mix-blend-multiply ${className}`} loading="lazy" />;
  }
  return <ProductArt kind={kindOf(product)} className={className} />;
}
