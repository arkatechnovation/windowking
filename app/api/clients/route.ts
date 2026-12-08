import { NextResponse } from "next/server";
import { clientSettings } from "@/lib/clients-store";
import { DEFAULT_CLIENT_LOGOS, publicClients } from "@/lib/clients-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!process.env.MONGODB_URI) return NextResponse.json({ clients: DEFAULT_CLIENT_LOGOS }, { headers });
  try {
    return NextResponse.json({ clients: publicClients((await clientSettings()).clients) }, { headers });
  } catch {
    return NextResponse.json({ message: "Client logos are temporarily unavailable." }, { status: 503, headers });
  }
}
