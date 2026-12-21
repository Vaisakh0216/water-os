"use client";

import { useEffect, useState } from "react";
import { kindOf, ProductArt, type ProductLike } from "./art";

/**
 * A product's picture: the company's own photo when it has one, otherwise the
 * drawn picture. Also falls back to the drawing if the photo fails to load
 * (for example a driver who is offline).
 */
export function ProductPicture({ product, src, className = "" }: { product: ProductLike; src?: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed) {
    return <img src={src} alt="" className={`object-contain mix-blend-multiply ${className}`} onError={() => setFailed(true)} draggable={false} />;
  }
  return <ProductArt kind={kindOf(product)} className={className} />;
}

const cache = new Map<string, Promise<string | null>>();

/**
 * Loads an image that needs the bearer token (an <img> tag cannot send it) and
 * returns an object URL. Results are cached per URL for the life of the page,
 * so put the photo's version in the URL to pick up a new photo.
 */
export function useAuthedImage(url: string | null | undefined, token: string | null | undefined) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!url || !token) {
      setSrc(null);
      return;
    }
    let live = true;
    let hit = cache.get(url);
    if (!hit) {
      hit = fetch(url, { headers: { authorization: `Bearer ${token}` } })
        .then(async (r) => (r.ok ? URL.createObjectURL(await r.blob()) : null))
        .catch(() => null);
      // A failed load is not cached, so it is tried again next time (offline drivers).
      hit.then((v) => v === null && cache.delete(url));
      cache.set(url, hit);
    }
    hit.then((v) => live && setSrc(v));
    return () => {
      live = false;
    };
  }, [url, token]);
  return src;
}
