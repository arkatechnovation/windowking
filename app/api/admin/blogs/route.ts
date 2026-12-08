import { SeoConflictError } from "@/lib/seo-store";
import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { createBlog, BlogImageMissingError } from "@/lib/blog-store";
import { validateBlogPost } from "@/lib/blog-content";
import { readJson } from "@/lib/request-json";
import { blogEditorData } from "@/lib/blog-seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await blogEditorData(), { headers });
  } catch { return NextResponse.json({ message: "Unable to load blogs. Please try again." }, { status: 503, headers }); }
}
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let post;
    try { post = validateBlogPost(await readJson(request, 512_000)); }
    catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const saved = await createBlog(post, session.username);
    if (!saved) return NextResponse.json({ message: "A blog with this URL slug already exists." }, { status: 409, headers });
    return NextResponse.json(saved, { status: 201, headers });
  } catch (error) { return NextResponse.json({ message: error instanceof SeoConflictError || error instanceof BlogImageMissingError ? error.message : "Unable to create this blog." }, { status: error instanceof SeoConflictError ? 409 : error instanceof BlogImageMissingError ? 400 : 503, headers }); }
}
