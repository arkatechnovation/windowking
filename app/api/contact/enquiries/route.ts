import { NextResponse } from "next/server";
import { validateEnquiry } from "@/lib/contact-shared";
import { saveEnquiry } from "@/lib/contact-store";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  let input;
  try {
    input = validateEnquiry(await readJson(request));
  } catch (error) {
    return NextResponse.json({ message: (error as Error).message }, { status: 400, headers });
  }
  try {
    const result = await saveEnquiry(input, request);
    if (!result.ok) return NextResponse.json({ message: "You have sent several enquiries. Please try again later.", retryAfter: result.retryAfter }, { status: 429, headers: { ...headers, "Retry-After": String(result.retryAfter) } });
    return NextResponse.json({ message: "Your enquiry has been sent successfully." }, { status: 201, headers });
  } catch {
    return NextResponse.json({ message: "We couldn't save your enquiry. Please try again or call us directly." }, { status: 503, headers });
  }
}
