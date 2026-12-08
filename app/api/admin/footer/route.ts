import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { footerSettings, saveFooter } from "@/lib/footer-store";
import { validateFooterContent } from "@/lib/footer-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await footerSettings(), { headers });
  } catch {
    return NextResponse.json({ message: "Unable to load footer settings. Please try again." }, { status: 503, headers });
  }
}

export async function PUT(request: Request) {
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let content;
    let revision: number;
    try {
      const body = await readJson(request, 3_000_000) as Record<string, unknown> | null;
      if (!body || Object.keys(body).some((key) => !["content", "revision"].includes(key)) || !Number.isSafeInteger(body.revision) || Number(body.revision) < 0) throw new Error("Invalid footer update. Reload the editor and try again.");
      revision = Number(body.revision);
      content = validateFooterContent(body.content);
    } catch (error) {
      return NextResponse.json({ message: (error as Error).message }, { status: 400, headers });
    }
    const saved = await saveFooter(content, revision, session.username);
    if (!saved) return NextResponse.json({ message: "The footer was changed in another tab. Reload saved content before editing again." }, { status: 409, headers });
    return NextResponse.json(saved, { headers });
  } catch {
    return NextResponse.json({ message: "Unable to save the footer. Your changes have not been published." }, { status: 503, headers });
  }
}
