export const SITE_ORIGIN = "https://www.windowking.co.in";

export function publicRequestUrl(input: string, headers: Headers) {
  const url = new URL(input);
  const host = headers.get("host");
  // Next's URL can contain its bind address behind Apache/Passenger. Only use
  // our known public hosts when reconstructing the browser-facing redirect URL.
  if (host && /^(?:www\.)?windowking\.co\.in(?::\d+)?$/i.test(host)) {
    url.port = "";
    url.host = host;
    const protocol = headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
    if (protocol === "https" || protocol === "http") url.protocol = `${protocol}:`;
  }
  return url;
}

export function isPublicPage(pathname: string) {
  return !/^\/(?:api|admin|_next|seo-content|images|panoramas|raw-data|video)(?:\/|$)/i.test(pathname) && !/\.[^/]+$/.test(pathname);
}

// Keep query values, API identifiers and case-sensitive asset names intact.
export function canonicalRedirect(input: URL, host = input.host) {
  const target = new URL(input.href);
  if (/^(?:www\.)?windowking\.co\.in(?::\d+)?$/i.test(host)) {
    target.protocol = "https:";
    target.host = "www.windowking.co.in";
    target.port = "";
  }
  if (isPublicPage(target.pathname)) target.pathname = target.pathname.toLowerCase();
  return target.href === input.href ? null : target;
}

export function canonicalSeoUrl(input: string) {
  const url = new URL(input);
  if (/^(?:www\.)?windowking\.(?:co\.in|in)$/i.test(url.hostname)) {
    url.protocol = "https:";
    url.host = "www.windowking.co.in";
    url.port = "";
    url.pathname = url.pathname.toLowerCase();
  }
  return url.href;
}
