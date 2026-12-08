import { SeoConflictError } from "@/lib/seo-store";
import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { deleteProjectCategory, saveProjectCategory } from "@/lib/projects-store";
import { projectSlug, validateProject } from "@/lib/projects-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    const { slug } = await params;
    let project;
    let revision: number;
    try {
      const body = await readJson(request, 200_000) as Record<string, unknown>;
      if (!body || !Number.isSafeInteger(body.revision) || Number(body.revision) < 0) throw new Error("Reload this category before saving.");
      revision = Number(body.revision);
      project = validateProject(body.project);
      if (project.slug !== slug) throw new Error("Category URLs cannot be changed after creation.");
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const saved = await saveProjectCategory(project, revision, session.username);
    if (!saved) return NextResponse.json({ message: "This category was changed in another tab or no longer exists. Reload saved content before editing." }, { status: 409, headers });
    return NextResponse.json(saved, { headers });
  } catch (error) { return NextResponse.json({ message: error instanceof SeoConflictError ? error.message : "Unable to save category changes." }, { status: error instanceof SeoConflictError ? 409 : 503, headers }); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = { "Cache-Control": "no-store, private" };
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let slug: string;
    let revision: number;
    try {
      slug = projectSlug((await params).slug);
      const body = await readJson(request, 4096) as Record<string, unknown>;
      if (!body || !Number.isSafeInteger(body.revision) || Number(body.revision) < 0) throw new Error("Reload the category before deleting it.");
      revision = Number(body.revision);
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    if (!await deleteProjectCategory(slug, revision, session.username)) return NextResponse.json({ message: "This category was changed or deleted in another tab. Reload saved categories before trying again." }, { status: 409, headers });
    return NextResponse.json({ ok: true }, { headers });
  } catch { return NextResponse.json({ message: "Unable to delete the category. Please try again." }, { status: 503, headers }); }
}
