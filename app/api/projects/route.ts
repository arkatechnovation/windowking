import { NextResponse } from "next/server";
import { projectSettings } from "@/lib/projects-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try { return NextResponse.json({ categories: (await projectSettings()).map((row) => row.project) }, { headers }); }
  catch { return NextResponse.json({ message: "Projects are temporarily unavailable." }, { status: 503, headers }); }
}
