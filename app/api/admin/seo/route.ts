import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { readAdminSession } from "@/lib/admin-auth";
import { adminDatabase } from "@/lib/mongodb";
import { readJson } from "@/lib/request-json";
import { sanitizeBlogHtml } from "@/lib/blog-content";
import { assertSeoRouting, nativeSeoPages, seoAdminState } from "@/lib/seo-registry";
import { readSeoState, writeSeoState, SeoConflictError } from "@/lib/seo-store";
import { validateSeoFields, type SeoRecord } from "@/lib/seo-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await seoAdminState(), { headers });
  } catch { return NextResponse.json({ message: "Unable to load website pages and SEO settings. Please try again." }, { status: 503, headers }); }
}

async function write(request: Request, action: "create" | "update" | "delete") {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let body: Record<string, unknown>;
    try {
      body = await readJson(request, 512_000) as Record<string, unknown>;
      if (!body || Array.isArray(body) || Object.keys(body).some((key) => !(action === "delete" ? ["id", "revision"] : ["id", "revision", "fields", "title", "content", "published"]).includes(key)) || !Number.isSafeInteger(body.revision) || (body.revision as number) < 0) throw new Error("Invalid SEO settings.");
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const state = await readSeoState();
    if (body.revision !== state.revision) return NextResponse.json({ message: "SEO settings changed in another tab. Reload website pages before saving again." }, { status: 409, headers });
    const native = await nativeSeoPages();
    const current = [...native, ...state.pages].find((page) => page.id === body.id);
    if (action !== "create" && !current) return NextResponse.json({ message: "This page no longer exists. Reload website pages." }, { status: 404, headers });
    let savedId = action === "create" ? `custom-${randomUUID()}` : current.id;
    let pages = [...state.pages];
    try {
      if (action === "delete") {
        const baseline = native.find((page) => page.id === current.id);
        const previous = state.pages.find((page) => page.id === current.id);
        pages = pages.filter((page) => page.id !== current.id);
        if (baseline && previous) pages.push({ ...baseline, override: false, aliases: [...new Set([...previous.aliases, previous.path])].filter((path) => path !== baseline.sourcePath) });
        if (!baseline) savedId = "";
      } else {
        const fields = validateSeoFields(body.fields);
        const previous = state.pages.find((page) => page.id === current?.id);
        const custom = action === "create" || current.kind === "custom";
        let title = current?.title || "";
        let content = "";
        let published = true;
        if (custom) {
          if (typeof body.title !== "string" || !body.title.trim() || body.title.length > 200 || typeof body.content !== "string" || body.content.length > 100_000 || typeof body.published !== "boolean") throw new Error("Enter a page heading (up to 200 characters), valid content, and publication status.");
          title = body.title.trim(); content = sanitizeBlogHtml(body.content); published = body.published;
          if (published && !content.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").trim()) throw new Error("Add page content before publishing the SEO page.");
          const ids = [...new Set([...content.matchAll(/src="\/api\/blogs\/images\/([a-f0-9]{24})"/g)].map((match) => match[1]))];
          if (ids.length && await (await adminDatabase()).collection("blog_images").countDocuments({ _id: { $in: ids.map((id) => new ObjectId(id)) } }) !== ids.length) throw new Error("A page image is missing. Upload it again before saving.");
        }
        const aliases = [...new Set([...(previous?.aliases || []), ...(previous ? [previous.path] : []), ...(!custom ? [current.sourcePath] : [])])].filter((path) => path !== fields.path);
        const summary = content.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 300);
        const record: SeoRecord = { ...fields, id: savedId, kind: custom ? "custom" : "existing", sourcePath: custom ? previous?.sourcePath || `/seo-content/${savedId}` : current.sourcePath, title, content, summary, published, override: true, aliases };
        pages = [...pages.filter((page) => page.id !== savedId), record];
      }
      assertSeoRouting(pages, native);
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: error instanceof SeoConflictError ? 409 : 400, headers }); }
    const saved = await writeSeoState(pages, state.revision, session.username);
    if (!saved) return NextResponse.json({ message: "SEO settings changed in another tab. Reload website pages before saving again." }, { status: 409, headers });
    return NextResponse.json({ ...(await seoAdminState(saved)), savedId }, { status: action === "create" ? 201 : 200, headers });
  } catch { return NextResponse.json({ message: "Unable to save SEO settings. Please try again." }, { status: 503, headers }); }
}
export const POST = (request: Request) => write(request, "create");
export const PUT = (request: Request) => write(request, "update");
export const DELETE = (request: Request) => write(request, "delete");
