import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { contactMap, updateContactMap } from "@/lib/contact-store";
import { normalizeMapUrl } from "@/lib/contact-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await contactMap(), { headers });
  } catch {
    return NextResponse.json({ message: "Unable to load map settings. Please try again." }, { status: 503, headers });
  }
}

export async function PUT(request: Request) {
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let mapUrl: string;
    try {
      const input = await readJson(request, 32_000) as { mapUrl?: unknown } | null;
      mapUrl = normalizeMapUrl(input?.mapUrl).mapUrl;
    } catch (error) {
      return NextResponse.json({ message: (error as Error).message }, { status: 400, headers });
    }
    return NextResponse.json(await updateContactMap(mapUrl, session.username), { headers });
  } catch {
    return NextResponse.json({ message: "Unable to save map settings. Please try again." }, { status: 503, headers });
  }
}
