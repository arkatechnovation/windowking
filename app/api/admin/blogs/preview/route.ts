import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { sanitizeBlogHtml } from "@/lib/blog-content";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store, private" };
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    try {
      const body = await readJson(request, 512_000) as { description?: unknown } | null;
      if (!body || typeof body.description !== "string" || body.description.length > 100_000) throw new Error("Use a description of up to 100,000 characters.");
      return NextResponse.json({ description: sanitizeBlogHtml(body.description) }, { headers });
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
  } catch { return NextResponse.json({ message: "Unable to preview this blog." }, { status: 503, headers }); }
}
