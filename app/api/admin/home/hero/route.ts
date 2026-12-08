import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { heroSettings, saveHeroSlides } from "@/lib/hero-store";
import { validateHeroSlides } from "@/lib/hero-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await heroSettings(), { headers });
  } catch {
    return NextResponse.json({ message: "Unable to load hero slides. Please try again." }, { status: 503, headers });
  }
}

export async function PUT(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let slides;
    let revision: number;
    try {
      const body = await readJson(request) as Record<string, unknown> | null;
      if (!body || Object.keys(body).some((key) => !["slides", "revision"].includes(key)) || !Number.isSafeInteger(body.revision) || (body.revision as number) < 0) throw new Error("Invalid hero slide settings.");
      slides = validateHeroSlides(body.slides);
      revision = body.revision as number;
    } catch (error) {
      return NextResponse.json({ message: (error as Error).message }, { status: 400, headers });
    }
    const saved = await saveHeroSlides(slides, revision, session.username);
    if (!saved) return NextResponse.json({ message: "Hero slides changed in another tab. Reload the saved slides before editing again." }, { status: 409, headers });
    return NextResponse.json(saved, { headers });
  } catch {
    return NextResponse.json({ message: "Unable to save hero slides. Check that all images are uploaded and try again." }, { status: 503, headers });
  }
}
