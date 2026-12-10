import { NextResponse } from "next/server";
import { readAdminSession } from "@/lib/admin-auth";
import { navbarPages, navbarSettings, saveNavbar } from "@/lib/navbar-store";
import { validateNavbarItems } from "@/lib/navbar-shared";
import { readJson } from "@/lib/request-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
async function editorState() {
  const [settings, pages] = await Promise.all([navbarSettings(), navbarPages()]);
  return { ...settings, pages };
}
export async function GET(request: Request) {
  try {
    if (!await readAdminSession(request)) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    return NextResponse.json(await editorState(), { headers });
  } catch { return NextResponse.json({ message: "Unable to load navbar settings. Please try again." }, { status: 503, headers }); }
}
export async function PUT(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Request not allowed." }, { status: 403, headers });
  try {
    const session = await readAdminSession(request);
    if (!session) return NextResponse.json({ message: "Please sign in to continue." }, { status: 401, headers });
    let items; let revision: number;
    try {
      const body = await readJson(request, 50_000) as Record<string, unknown>;
      if (!body || Object.keys(body).some((key) => !["items", "revision"].includes(key)) || !Number.isSafeInteger(body.revision) || Number(body.revision) < 0) throw new Error("Invalid navbar update. Reload saved links and try again.");
      items = validateNavbarItems(body.items); revision = Number(body.revision);
    } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400, headers }); }
    const [pages, previous] = await Promise.all([navbarPages(), navbarSettings()]);
    // Keep existing unavailable links editable/removable, but never add new ones.
    if (items.some((item) => !pages.some((page) => page.id === item.pageId && page.available && page.published) && !previous.items.some((old) => old.id === item.id && old.pageId === item.pageId))) return NextResponse.json({ message: "Choose a published website page. Publish new pages in SEO first." }, { status: 400, headers });
    const saved = await saveNavbar(items, revision, session.username);
    if (!saved) return NextResponse.json({ message: "The navbar was changed in another tab. Reload saved links before editing again." }, { status: 409, headers });
    return NextResponse.json(saved, { headers });
  } catch { return NextResponse.json({ message: "Unable to save the navbar. Please try again." }, { status: 503, headers }); }
}
