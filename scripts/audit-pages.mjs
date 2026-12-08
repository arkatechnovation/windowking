import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";

const origin = process.argv[2] || "http://127.0.0.1:3100";
const extra = process.argv.slice(3).filter((value) => value === "--software-rendering");
const catalog = await (await fetch(`${origin}/api/products`)).json();
const blogs = await (await fetch(`${origin}/api/blogs`)).json();
const category = catalog.categories?.[0];
const post = blogs.posts?.[0];
const pages = [
  ["products", "/products"], ["about", "/about/profile"], ["projects", "/projects"],
  ["blogs", "/blog"], ["contact", "/contact"],
  ...(category ? [["category", `/products/${category.slug}`]] : []),
  ...(category?.products?.[0] ? [["product", `/products/${category.slug}/${category.products[0].slug}`]] : []),
  ...(post ? [["article", `/blog/${post.slug}`]] : []),
];
for (const [label, path] of pages) {
  const child = spawn(process.execPath, ["scripts/audit-performance.mjs", `${origin}${path}`, `final-${label}`, "--performance-only", ...extra], { stdio: ["ignore", "ignore", "inherit"], windowsHide: true });
  const [code] = await once(child, "exit");
  if (code) process.exit(code);
  const scores = await Promise.all(["mobile", "desktop"].map(async (mode) => Math.round(JSON.parse(await readFile(`artifacts/performance/final-${label}-${mode}.json`, "utf8")).categories.performance.score * 100)));
  console.log(JSON.stringify({ page: path, mobile: scores[0], desktop: scores[1] }));
}
