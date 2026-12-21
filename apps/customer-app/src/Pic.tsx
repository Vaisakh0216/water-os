import { ProductPicture, useAuthedImage } from "@water-os/ui";
import { API_URL, session, type Product } from "./api";

/** The product's own photo when the company uploaded one, otherwise the drawn picture. */
export function Pic({ product, className }: { product: Product; className?: string }) {
  const url = product.imageVersion ? `${API_URL}/v1/me/products/${product.id}/image?v=${product.imageVersion}` : null;
  const src = useAuthedImage(url, session.get()?.token);
  return <ProductPicture product={product} src={src} className={className} />;
}
