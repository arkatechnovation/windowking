import manifest from "./generated/image-assets.json";

type Asset = { src: string; width: number; height: number; bytes: number; variants?: { width: number; src: string }[] };
const assets: Record<string, Asset> = manifest;
const byOutput = Object.fromEntries(Object.values(assets).map((asset) => [asset.src, asset]));
export const imageAsset = (src: string) => assets[src] || byOutput[src];
export const imageSrc = (src: string) => imageAsset(src)?.src || src;
export function imageAtWidth(src: string, width: number) {
  const asset = imageAsset(src);
  return asset?.variants?.find((variant) => variant.width >= width)?.src || asset?.src || src;
}
