import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { listEnquiries } from "@/lib/contact-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    const page = Number(new URL(request.url).searchParams.get("page") || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000) return NextResponse.json({ message: "Invalid page number." }, { status: 400, headers });
    return NextResponse.json(await listEnquiries(page), { headers });
  } catch {
    return NextResponse.json({ message: "Unable to load enquiries. Please try again." }, { status: 503, headers });
  }
}
