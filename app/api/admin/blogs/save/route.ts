import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { validateBlogPost } from "@/lib/blog-content";
import { saveBlogWithSeo } from "@/lib/blog-seo";
import { BlogImageMissingError } from "@/lib/blog-store";
import { SeoConflictError } from "@/lib/seo-store";
import { validateSeoFields } from "@/lib/seo-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let body, post, seo;
    try {
      body = await readJson(request, 512_000) as Record<string, unknown>;
      if (!body || Object.keys(body).some((key) => !["post", "revision", "seo", "seoRevision"].includes(key)) || !(body.revision === null || (Number.isSafeInteger(body.revision) && (body.revision as number) >= 0)) || !Number.isSafeInteger(body.seoRevision) || (body.seoRevision as number) < 0) throw new Error("Invalid blog or SEO settings.");
      post = validateBlogPost(body.post); seo = validateSeoFields(body.seo);
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    return NextResponse.json(await saveBlogWithSeo(post, body.revision as number | null, seo, body.seoRevision as number, session.username), { status: body.revision === null ? 201 : 200, headers });
  } catch (error) {
    return NextResponse.json({ message: error instanceof SeoConflictError || error instanceof BlogImageMissingError ? error.message : "Unable to save this blog and SEO. Reload saved blogs before trying again." }, { status: error instanceof SeoConflictError ? 409 : error instanceof BlogImageMissingError ? 400 : 503, headers });
  }
}
