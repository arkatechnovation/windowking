import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { ProjectImageError, uploadImageAsset } from "@/lib/project-images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await uploadImageAsset(request, session.username, { collection: "product_images", path: "/api/products/images" }), { status: 201, headers });
  } catch (error) { return NextResponse.json({ message: error instanceof ProjectImageError ? error.message : "Unable to upload this product image." }, { status: error instanceof ProjectImageError ? error.status : 503, headers }); }
}
