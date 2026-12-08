import type { ImgHTMLAttributes } from "react";
import { imageAsset, imageSrc } from "@/lib/image-assets";

// Keeps the existing img element/classes; adds responsive WebP sources without
// introducing a wrapper or changing the surrounding layout.
export default function OptimizedImg({ src, loading = "lazy", decoding = "async", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const asset = typeof src === "string" ? imageAsset(src) : null;
  const variants = asset?.variants || [];
  // Prebuilt WebP sources provide optimization without adding a layout wrapper.
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={props.alt || ""} fetchPriority={props.fetchPriority || (loading === "lazy" ? "low" : "auto")} src={typeof src === "string" ? imageSrc(src) : src} loading={loading} decoding={decoding} {...(asset ? { width: props.width || asset.width, height: props.height || asset.height, srcSet: [...variants.map((variant) => `${variant.src} ${variant.width}w`), `${asset.src} ${asset.width}w`].join(", "), sizes: props.sizes || "100vw" } : {})} />;
}
