import lighthouse from "lighthouse";
import desktopConfig from "lighthouse/core/config/desktop-config.js";
import { launch } from "chrome-launcher";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const url = process.argv[2] || "http://127.0.0.1:3100";
const label = process.argv[3] || "optimized";
const desktopOnly = process.argv.includes("--desktop-only");
const mobileOnly = process.argv.includes("--mobile-only");
const performanceOnly = process.argv.includes("--performance-only");
const softwareRendering = process.argv.includes("--software-rendering");
await mkdir("artifacts/performance", { recursive: true });
for (const mode of desktopOnly ? ["desktop"] : mobileOnly ? ["mobile"] : ["mobile", "desktop"]) {
  const chrome = await launch({ chromeFlags: ["--headless", "--no-first-run", ...(softwareRendering ? ["--disable-gpu"] : [])], chromePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  try {
    const result = await lighthouse(url, { port: chrome.port, output: ["json", "html"], logLevel: "error", onlyCategories: performanceOnly ? ["performance"] : ["performance", "accessibility", "best-practices", "seo"] }, mode === "desktop" ? desktopConfig : undefined);
    const name = path.join("artifacts/performance", `${label}-${mode}`);
    await writeFile(`${name}.json`, result.report[0]); await writeFile(`${name}.html`, result.report[1]);
    const { lhr } = result;
    console.log(JSON.stringify({ url, mode, scores: Object.fromEntries(Object.entries(lhr.categories).map(([key, value]) => [key, Math.round(value.score * 100)])), metrics: Object.fromEntries(["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"].map((key) => [key, lhr.audits[key]?.displayValue])), opportunities: Object.values(lhr.audits).filter((audit) => audit.score !== null && audit.score < 0.9 && audit.details && !audit.id.includes("aria")).map((audit) => ({ id: audit.id, title: audit.title, displayValue: audit.displayValue })) }, null, 2));
  } finally { await chrome.kill(); }
}
