import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { LogoUploadError, storeFooterLogo } from "@/lib/footer-logo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await storeFooterLogo(request, session.username), { status: 201, headers });
  } catch (error) {
    if (error instanceof LogoUploadError) return NextResponse.json({ message: error.message }, { status: error.status, headers });
    return NextResponse.json({ message: "Unable to upload the logo. Your current logo has not been changed." }, { status: 503, headers });
  }
}
