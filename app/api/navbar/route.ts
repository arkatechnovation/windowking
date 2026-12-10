import { NextResponse } from "next/server";
import { publicNavbarItems } from "@/lib/navbar-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try { return NextResponse.json({ items: await publicNavbarItems() }, { headers }); }
  catch { return NextResponse.json({ message: "Navbar settings are temporarily unavailable." }, { status: 503, headers }); }
}
