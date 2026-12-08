import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { compressWebp } from "../lib/image-compression.mjs";

async function sources(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => entry.isDirectory() ? sources(path.join(folder, entry.name)) : /\.(tsx?|css)$/.test(entry.name) ? path.join(folder, entry.name) : []))).flat();
}
const urls = new Set();
for (const file of [...await sources("components"), ...await sources("app"), ...await sources("lib")]) {
  if (file.includes("admin") || file.includes("api")) continue;
  for (const match of (await readFile(file, "utf8")).matchAll(/https:\/\/[^\s"'<>`]+/g)) {
    if (/unsplash\.com\/photo-|png\.pngtree\.com|encrypted-tbn0\.gstatic\.com|img\.interiorcompany\.com|i\.pinimg\.com|shutterstock\.com\/shutterstock\/photos/.test(match[0])) urls.add(match[0]);
  }
}
const manifest = JSON.parse(await readFile("lib/generated/image-assets.json", "utf8"));
await mkdir("public/images/remote", { recursive: true });
for (const url of urls) {
  try {
    const requestUrl = new URL(url);
    if (requestUrl.hostname === "images.unsplash.com" && !requestUrl.searchParams.has("w")) requestUrl.searchParams.set("w", "1600");
    const response = await fetch(requestUrl, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error(`HTTP ${response.status}`);
    const data = await compressWebp(Buffer.from(await response.arrayBuffer()));
    const src = `/images/remote/${createHash("sha256").update(url).digest("hex").slice(0, 16)}.webp`;
    await writeFile(`public${src}`, data);
    const { width, height } = await sharp(data).metadata();
    manifest[url] = { src, width, height, bytes: data.length };
    console.log(`Localized ${new URL(url).hostname}`);
  } catch (error) { console.log(`Kept original ${new URL(url).hostname}: ${error.message}`); }
}
await writeFile("lib/generated/image-assets.json", JSON.stringify(manifest, null, 2) + "\n");
