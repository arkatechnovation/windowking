import { NextResponse } from "next/server";
import { testimonialSettings } from "@/lib/testimonials-store";
import { DEFAULT_TESTIMONIALS } from "@/lib/testimonials-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!process.env.MONGODB_URI) return NextResponse.json({ reviews: DEFAULT_TESTIMONIALS }, { headers });
  try {
    return NextResponse.json({ reviews: (await testimonialSettings()).reviews }, { headers });
  } catch {
    return NextResponse.json({ message: "Testimonials are temporarily unavailable." }, { status: 503, headers });
  }
}
