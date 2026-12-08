import { SeoConflictError } from "@/lib/seo-store";
import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { catalogSettings, createCatalogCategory } from "@/lib/catalog-store";
import { validateCatalogCategory } from "@/lib/catalog-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json({ categories: await catalogSettings() }, { headers });
  } catch { return NextResponse.json({ message: "Unable to load the product catalogue." }, { status: 503, headers }); }
}

export async function POST(request: Request) {
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let category;
    try { category = validateCatalogCategory(await readJson(request, 6_000_000)); }
    catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const saved = await createCatalogCategory(category, session.username);
    if (!saved) return NextResponse.json({ message: "This category URL already exists. Choose a different slug." }, { status: 409, headers });
    return NextResponse.json(saved, { status: 201, headers });
  } catch (error) { return NextResponse.json({ message: error instanceof SeoConflictError ? error.message : "Unable to create this product category." }, { status: error instanceof SeoConflictError ? 409 : 503, headers }); }
}
