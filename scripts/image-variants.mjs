import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const file = "lib/generated/image-assets.json";
const manifest = JSON.parse(await readFile(file, "utf8"));
for (const entry of Object.values(manifest)) {
  entry.variants = [];
  for (const width of entry.src.startsWith("/panoramas/") ? [160, 320] : [160, 320, 640, 960, 1280, 1920]) {
    if (width >= entry.width) continue;
    const src = entry.src.replace(/\.webp$/, `-${width}w.webp`);
    let data;
    for (const quality of [72, 64, 56, 48]) {
      data = await sharp(`public${entry.src}`).resize({ width }).webp({ quality, effort: 5 }).toBuffer();
      if (data.length <= 100_000) break;
    }
    if (data.length > 100_000) throw new Error(`Image variant exceeds the byte budget: ${src}`);
    await writeFile(`public${src}`, data);
    entry.variants.push({ width, src });
  }
}
await writeFile(file, JSON.stringify(manifest, null, 2) + "\n");
console.log(`Responsive variants generated for ${Object.keys(manifest).length} images.`);
