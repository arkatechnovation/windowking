import { NextResponse } from "next/server";
import { readSeoState } from "@/lib/seo-store";
import { seoRouteMap } from "@/lib/seo-shared";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try { return NextResponse.json({ routes: seoRouteMap((await readSeoState(false)).pages) }, { headers }); }
  catch { return NextResponse.json({ message: "SEO routes are temporarily unavailable." }, { status: 503, headers }); }
}
