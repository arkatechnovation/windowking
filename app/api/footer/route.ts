import { NextResponse } from "next/server";
import { footerSettings } from "@/lib/footer-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const { content } = await footerSettings();
    return NextResponse.json({ content }, { headers });
  } catch {
    return NextResponse.json({ message: "Footer settings are temporarily unavailable." }, { status: 503, headers });
  }
}
