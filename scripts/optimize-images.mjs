import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { compressWebp } from "../lib/image-compression.mjs";

const root = path.resolve("public");
async function files(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => entry.isDirectory() ? files(path.join(folder, entry.name)) : path.join(folder, entry.name)))).flat();
}
const manifest = {};
let before = 0, after = 0;
for (const file of (await files(root)).filter((file) => /\.(png|jpe?g)$/i.test(file))) {
  const source = await readFile(file);
  const panorama = file.includes(`${path.sep}panoramas${path.sep}`);
  const data = await compressWebp(source, panorama ? { width: 4096, height: 2048, maxBytes: 300_000 } : { losslessFirst: /logo|windowking/.test(file) });
  const output = file.replace(/\.(png|jpe?g)$/i, ".webp");
  await writeFile(output, data);
  const url = "/" + path.relative(root, file).split(path.sep).join("/");
  const optimized = "/" + path.relative(root, output).split(path.sep).join("/");
  const { width, height } = await sharp(data).metadata();
  manifest[url] = { src: optimized, width, height, bytes: data.length };
  before += source.length; after += data.length;
}
await mkdir("lib/generated", { recursive: true });
await writeFile("lib/generated/image-assets.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify({ converted: Object.keys(manifest).length, beforeBytes: before, afterBytes: after, reductionPercent: Math.round((1 - after / before) * 100) }, null, 2));
