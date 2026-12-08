import { NextResponse } from "next/server";
import { login, loginStatus, logout } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

function unavailable() {
  return NextResponse.json({ message: "Admin sign-in is unavailable. Please check the server configuration or try again later." }, { status: 503, headers });
}

export async function GET() {
  try {
    return NextResponse.json(await loginStatus(), { headers });
  } catch {
    return unavailable();
  }
}

export async function POST(request: Request) {
  // No cookies are used. The session token is returned only to this origin.
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  }
  let body: { username?: unknown; password?: unknown };
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error("Missing body");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await reader.cancel(); throw new Error("Too large"); }
      chunks.push(value);
    }
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!body || typeof body.username !== "string" || typeof body.password !== "string" || !body.username.trim() || !body.password || body.username.length > 120 || body.password.length > 256) throw new Error("Invalid credentials");
  } catch {
    return NextResponse.json({ message: "Enter a valid username and password." }, { status: 400, headers });
  }
  try {
    const result = await login(body.username as string, body.password as string);
    if (result.ok) return NextResponse.json(result, { headers });
    if (result.retryAfter) {
      return NextResponse.json({ ...result, message: "Too many failed attempts. Please wait before trying again." }, {
        status: 429, headers: { ...headers, "Retry-After": String(result.retryAfter) },
      });
    }
    return NextResponse.json({ ...result, message: "Incorrect username or password." }, { status: 401, headers });
  } catch {
    return unavailable();
  }
}

export async function DELETE(request: Request) {
  try {
    await logout(request);
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return unavailable();
  }
}
