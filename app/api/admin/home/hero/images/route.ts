import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { ProjectImageError, uploadImageAsset } from "@/lib/project-images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store, private" };
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    const image = await uploadImageAsset(request, session.username, { collection: "hero_images", path: "/api/home/hero/images" });
    return NextResponse.json(image, { status: 201, headers });
  } catch (error) {
    return NextResponse.json({ message: error instanceof ProjectImageError ? error.message : "Unable to upload this hero image." }, { status: error instanceof ProjectImageError ? error.status : 503, headers });
  }
}
