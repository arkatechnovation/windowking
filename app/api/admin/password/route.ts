import { NextResponse } from "next/server";
import { changeAdminPassword, readAdminSession } from "@/lib/admin-auth";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function PUT(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  }
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let currentPassword: string;
    let newPassword: string;
    try {
      const body = await readJson(request, 4096) as Record<string, unknown> | null;
      if (!body || typeof body.currentPassword !== "string" || !body.currentPassword || body.currentPassword.length > 256) throw new Error("Enter your current password.");
      if (typeof body.newPassword !== "string" || body.newPassword.length < 12 || body.newPassword.length > 256 || !body.newPassword.trim()) throw new Error("Use a new password of 12 to 256 characters.");
      if (body.confirmPassword !== body.newPassword) throw new Error("New passwords do not match.");
      currentPassword = body.currentPassword;
      newPassword = body.newPassword;
    } catch (error) {
      return NextResponse.json({ message: (error as Error).message }, { status: 400, headers });
    }
    const { status, ...result } = await changeAdminPassword(request, currentPassword, newPassword);
    return NextResponse.json(result, { status, headers: { ...headers, ...(result.retryAfter ? { "Retry-After": String(result.retryAfter) } : {}) } });
  } catch {
    return NextResponse.json({ message: "Unable to change your password. Please try again." }, { status: 503, headers });
  }
}
