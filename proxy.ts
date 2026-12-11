import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readSeoState } from "@/lib/seo-store";
import { canonicalRedirect, isPublicPage, publicRequestUrl } from "@/lib/canonical-url";

export async function proxy(request: NextRequest) {
  const publicUrl = publicRequestUrl(request.url, request.headers);
  const canonical = canonicalRedirect(publicUrl, request.headers.get("host") || publicUrl.host);
  if (canonical) return NextResponse.redirect(canonical, 301);
  const pathname = request.nextUrl.pathname;
  const requestHeaders = new Headers(request.headers);
  const incomingSource = requestHeaders.get("x-seo-source");
  const incomingPublic = requestHeaders.get("x-seo-public");
  const incomingSignature = requestHeaders.get("x-seo-signature");
  requestHeaders.delete("x-seo-source");
  requestHeaders.delete("x-seo-public");
  requestHeaders.delete("x-seo-signature");
  if (!isPublicPage(pathname) && !/^\/seo-content(?:\/|$)/.test(pathname)) return NextResponse.next({ request: { headers: requestHeaders } });
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return NextResponse.next({ request: { headers: requestHeaders } });
  try {
    const { pages, routingKey } = await readSeoState(false);
    // Next can re-enter Proxy for an internal rewrite. Only our signed rewrite
    // may continue to its source; a client cannot forge this bypass header.
    if (routingKey && incomingSource === pathname && incomingPublic && incomingSignature && /^[a-f0-9]{64}$/.test(incomingSignature)) {
      const expected = createHmac("sha256", routingKey).update(`${incomingPublic}\n${incomingSource}`).digest();
      const page = pages.find((entry) => entry.published && entry.sourcePath === incomingSource && entry.path === incomingPublic);
      if (page && timingSafeEqual(expected, Buffer.from(incomingSignature, "hex"))) {
        requestHeaders.set("x-seo-source", incomingSource);
        return NextResponse.next({ request: { headers: requestHeaders } });
      }
    }
    if (pathname === "/seo-content" || pathname.startsWith("/seo-content/")) return new NextResponse("Page not found", { status: 404, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
    const page = pages.find((entry) => entry.path === pathname || entry.aliases.includes(pathname) || (entry.kind === "existing" && entry.sourcePath === pathname));
    if (page) {
      if (!page.published) return new NextResponse("Page not found", { status: 404, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
      if (pathname !== page.path) {
        const target = new URL(publicUrl); target.pathname = page.path;
        const redirect = NextResponse.redirect(target, 308);
        redirect.headers.set("Cache-Control", "no-store");
        return redirect;
      }
      requestHeaders.set("x-seo-source", page.sourcePath);
      if (page.sourcePath !== pathname) {
        requestHeaders.set("x-seo-public", page.path);
        requestHeaders.set("x-seo-signature", createHmac("sha256", routingKey).update(`${page.path}\n${page.sourcePath}`).digest("hex"));
        // With skipProxyUrlNormalize, request.url retains the exact origin used
        // by Next's router. nextUrl.clone() would normalize loopback hosts again.
        const target = new URL(request.url); target.pathname = page.sourcePath;
        // CHANGE: Apache forwards the request as https, but the Node app listens on
        // plain http. Keep the internal rewrite on http so Next treats it as same-origin
        // instead of proxying to https://localhost:<port> (which fails with a 500).
        target.protocol = "http:";
        return NextResponse.rewrite(target, { request: { headers: requestHeaders } });
      }
    } else requestHeaders.set("x-seo-source", pathname);
    return NextResponse.next({ request: { headers: requestHeaders } });
  } catch { return new NextResponse("The website is temporarily unavailable. Please try again later.", { status: 503, headers: { "Cache-Control": "no-store" } }); }
}

export const config = { matcher: ["/:path*"] };