import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(session, { headers });
  } catch {
    return NextResponse.json({ message: "Unable to check your session. Please try again." }, { status: 503, headers });
  }
}
