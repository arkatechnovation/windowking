import { NextResponse } from "next/server";
import { publicBlogSummaries } from "@/lib/blog-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try { return NextResponse.json({ posts: await publicBlogSummaries() }, { headers }); }
  catch { return NextResponse.json({ message: "Blogs are temporarily unavailable." }, { status: 503, headers }); }
}
