import { NextResponse } from "next/server";
import { heroSettings } from "@/lib/hero-store";
import { DEFAULT_HERO_SLIDES } from "@/lib/hero-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!process.env.MONGODB_URI) return NextResponse.json({ slides: DEFAULT_HERO_SLIDES }, { headers });
  try {
    return NextResponse.json({ slides: (await heroSettings()).slides }, { headers });
  } catch {
    return NextResponse.json({ message: "Hero slides are temporarily unavailable." }, { status: 503, headers });
  }
}
