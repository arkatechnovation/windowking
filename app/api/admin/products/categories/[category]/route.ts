import { SeoConflictError } from "@/lib/seo-store";
import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { deleteCatalogCategory, saveCatalogCategory } from "@/lib/catalog-store";
import { catalogSlug, validateCatalogCategory } from "@/lib/catalog-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ category: string }> };

async function mutate(request: Request, context: Context, deleting: boolean) {
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let slug: string;
    let revision: number;
    let category;
    try {
      slug = catalogSlug((await context.params).category);
      const body = await readJson(request, deleting ? 4096 : 6_000_000) as Record<string, unknown>;
      if (!body || !Number.isSafeInteger(body.revision) || Number(body.revision) < 0) throw new Error("Reload the category before making changes.");
      revision = Number(body.revision);
      if (!deleting) {
        category = validateCatalogCategory(body.category);
        if (category.slug !== slug) throw new Error("An existing category URL cannot be renamed.");
      }
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const saved = deleting ? await deleteCatalogCategory(slug, revision, session.username) : await saveCatalogCategory(category, revision, session.username);
    if (!saved) return NextResponse.json({ message: "This category changed or was deleted in another tab. Reload saved content before trying again." }, { status: 409, headers });
    return NextResponse.json(deleting ? { ok: true } : saved, { headers });
  } catch (error) { return NextResponse.json({ message: error instanceof SeoConflictError ? error.message : "Unable to update this product category." }, { status: error instanceof SeoConflictError ? 409 : 503, headers }); }
}

export async function PUT(request: Request, context: Context) { return mutate(request, context, false); }
export async function DELETE(request: Request, context: Context) { return mutate(request, context, true); }
