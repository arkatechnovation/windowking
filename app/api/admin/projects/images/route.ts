import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { ProjectImageError, uploadProjectImage } from "@/lib/project-images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await uploadProjectImage(request, session.username), { status: 201, headers });
  } catch (error) {
    return NextResponse.json({ message: error instanceof ProjectImageError ? error.message : "Unable to upload this project image." }, { status: error instanceof ProjectImageError ? error.status : 503, headers });
  }
}
