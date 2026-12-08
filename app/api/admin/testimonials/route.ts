import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { testimonialSettings, saveTestimonials } from "@/lib/testimonials-store";
import { validateTestimonials, type Testimonial } from "@/lib/testimonials-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await testimonialSettings(), { headers });
  } catch {
    return NextResponse.json({ message: "Unable to load testimonials. Please try again." }, { status: 503, headers });
  }
}

export async function PUT(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let reviews: Testimonial[];
    let revision: number;
    try {
      const body = await readJson(request, 1_000_000) as { reviews?: unknown; revision?: unknown } | null;
      if (!body || Object.keys(body).some((key) => !["reviews", "revision"].includes(key)) || !Number.isSafeInteger(body.revision) || (body.revision as number) < 0) throw new Error("Invalid testimonial settings.");
      reviews = validateTestimonials(body.reviews);
      revision = body.revision as number;
    } catch (error) {
      return NextResponse.json({ message: (error as Error).message }, { status: 400, headers });
    }
    const saved = await saveTestimonials(reviews, revision, session.username);
    if (!saved) return NextResponse.json({ message: "Testimonials changed in another tab. Reload the saved reviews before trying again." }, { status: 409, headers });
    return NextResponse.json(saved, { headers });
  } catch {
    return NextResponse.json({ message: "Unable to save testimonials. Check uploaded photos and try again." }, { status: 503, headers });
  }
}
