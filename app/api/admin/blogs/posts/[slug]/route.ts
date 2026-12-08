import { SeoConflictError } from "@/lib/seo-store";
import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { saveBlog, deleteBlog, BlogImageMissingError } from "@/lib/blog-store";
import { validateBlogPost } from "@/lib/blog-content";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ slug: string }> };

async function write(request: Request, context: Context, remove: boolean) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    const { slug } = await context.params;
    let post;
    let revision: number;
    try {
      const body = await readJson(request, 512_000) as { post?: unknown; revision?: unknown } | null;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100 || !body || Object.keys(body).some((key) => !(remove ? ["revision"] : ["post", "revision"]).includes(key)) || !Number.isSafeInteger(body.revision) || (body.revision as number) < 0) throw new Error("Invalid blog settings.");
      revision = body.revision as number;
      if (!remove) { post = validateBlogPost(body.post); if (post.slug !== slug) throw new Error("The blog URL slug cannot be changed after creation."); }
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const saved = remove ? await deleteBlog(slug, revision, session.username) : await saveBlog(post, revision, session.username);
    if (!saved) return NextResponse.json({ message: "This blog changed in another tab. Reload the saved blogs before trying again." }, { status: 409, headers });
    return NextResponse.json(remove ? { ok: true } : saved, { headers });
  } catch (error) { return NextResponse.json({ message: error instanceof SeoConflictError || error instanceof BlogImageMissingError ? error.message : "Unable to update this blog." }, { status: error instanceof SeoConflictError ? 409 : error instanceof BlogImageMissingError ? 400 : 503, headers }); }
}
export const PUT = (request: Request, context: Context) => write(request, context, false);
export const DELETE = (request: Request, context: Context) => write(request, context, true);
