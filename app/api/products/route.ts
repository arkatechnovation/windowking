import { NextResponse } from "next/server";
import { catalogSettings } from "@/lib/catalog-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try { return NextResponse.json({ categories: (await catalogSettings()).map((row) => row.category) }, { headers }); }
  catch { return NextResponse.json({ message: "Products are temporarily unavailable." }, { status: 503, headers }); }
}
