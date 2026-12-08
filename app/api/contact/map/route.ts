import { NextResponse } from "next/server";
import { contactMap } from "@/lib/contact-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    return NextResponse.json(await contactMap(), { headers });
  } catch {
    return NextResponse.json({ message: "The map settings are temporarily unavailable." }, { status: 503, headers });
  }
}
