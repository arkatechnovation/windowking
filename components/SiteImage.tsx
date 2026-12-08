"use client";
import Image, { type ImageProps } from "next/image";
import { imageAsset, imageAtWidth, imageSrc } from "@/lib/image-assets";

export default function SiteImage(props: ImageProps) {
  const src = typeof props.src === "string" ? props.src : "";
  const asset = src ? imageAsset(src) : null;
  return <Image {...props} alt={props.alt} src={src ? imageSrc(src) : props.src} {...(asset ? { unoptimized: false, loader: ({ width }) => imageAtWidth(src, width) } : {})} />;
}
