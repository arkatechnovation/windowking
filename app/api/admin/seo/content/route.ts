import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { contentSeoPage, mergeContentSeo } from "@/lib/content-seo";
import { readSeoState, writeSeoState, SeoConflictError } from "@/lib/seo-store";
import { nativeSeoPages, assertSeoRouting } from "@/lib/seo-registry";
import { validateSeoFields, type SeoRecord } from "@/lib/seo-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    const page = await contentSeoPage(new URL(request.url).searchParams.get("path") || "");
    if (!page) return NextResponse.json({ message: "Save the blog, category, or product before editing its SEO." }, { status: 404, headers });
    const state = await readSeoState();
    return NextResponse.json({ page: mergeContentSeo(page, state), revision: state.revision }, { headers });
  } catch { return NextResponse.json({ message: "Unable to load SEO settings. Please try again." }, { status: 503, headers }); }
}

export async function PUT(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let sourcePath: string;
    let revision: number;
    let fields;
    try {
      const body = await readJson(request) as Record<string, unknown> | null;
      if (!body || Object.keys(body).some((key) => !["sourcePath", "revision", "fields"].includes(key)) || typeof body.sourcePath !== "string" || !Number.isSafeInteger(body.revision) || (body.revision as number) < 0) throw new Error("Invalid SEO settings.");
      sourcePath = body.sourcePath; revision = body.revision as number; fields = validateSeoFields(body.fields);
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const page = await contentSeoPage(sourcePath);
    if (!page) return NextResponse.json({ message: "This blog, category, or product no longer exists." }, { status: 404, headers });
    const state = await readSeoState();
    if (state.revision !== revision) return NextResponse.json({ message: "SEO settings changed in another tab. Reload SEO before saving again." }, { status: 409, headers });
    const previous = state.pages.find((entry) => entry.id === page.id);
    const record: SeoRecord = { ...fields, id: page.id, sourcePath, kind: "existing", title: page.title, content: "", summary: "", published: true, override: true, aliases: [...new Set([...(previous?.aliases || []), ...(previous ? [previous.path] : []), sourcePath])].filter((path) => path !== fields.path) };
    const pages = [...state.pages.filter((entry) => entry.id !== page.id), record];
    try { assertSeoRouting(pages, [...await nativeSeoPages(), page]); }
    catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: error instanceof SeoConflictError ? 409 : 400, headers }); }
    const saved = await writeSeoState(pages, revision, session.username);
    if (!saved) return NextResponse.json({ message: "SEO settings changed in another tab. Reload SEO before saving again." }, { status: 409, headers });
    return NextResponse.json({ page: mergeContentSeo(page, saved), revision: saved.revision }, { headers });
  } catch { return NextResponse.json({ message: "Unable to save SEO settings. Please try again." }, { status: 503, headers }); }
}
