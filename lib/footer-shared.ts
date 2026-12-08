export const CONTACT_ICONS = ["location", "phone", "whatsapp", "email", "link"] as const;
export const SOCIAL_ICONS = ["linkedin", "youtube", "instagram", "facebook", "x", "link"] as const;

export type FooterLink = { id: string; label: string; href: string };
export type FooterContact = { id: string; text: string; href: string; icon: typeof CONTACT_ICONS[number] };
export type FooterSocial = FooterLink & { icon: typeof SOCIAL_ICONS[number] };
export type FooterAnnouncement = { id: string; text: string };
export type FooterContent = {
  brand: { logoUrl: string; logoAlt: string; logoHref: string; description: string };
  headings: { usefulLinks: string; contact: string; subscribe: string; locations: string };
  usefulLinks: FooterLink[];
  contacts: FooterContact[];
  subscription: { enabled: boolean; description: string; placeholder: string; buttonLabel: string; actionUrl: string };
  socialLinks: FooterSocial[];
  locationLinks: FooterLink[];
  marquee: { label: string; items: FooterAnnouncement[] };
};
export type FooterSettings = { content: FooterContent; revision: number };

// These defaults reproduce the existing footer. The protected bottom strip is
// deliberately absent from this schema and remains literal markup in Footer.tsx.
export const DEFAULT_FOOTER: FooterContent = {
  brand: { logoUrl: "/windowking.png", logoAlt: "Window King Logo", logoHref: "/", description: "Established in 2021, WINDOW KING PRIVATE LIMITED is a trusted manufacturer and supplier of uPVC glass windows, known in Puri for quality products and dependable service." },
  headings: { usefulLinks: "Useful Links", contact: "Useful Links", subscribe: "Subscribe Now", locations: "Location Links" },
  usefulLinks: [
    { id: "link-upvc", label: "uPVC Window and Door Series", href: "/products/upvc" },
    { id: "link-aluminium", label: "Aluminium Window and Door Series", href: "/products/aluminium" },
    { id: "link-about", label: "About Us", href: "/about" },
    { id: "link-blog", label: "Blogs", href: "/blog" },
    { id: "link-terms", label: "Terms & Conditions", href: "/terms" },
    { id: "link-privacy", label: "Privacy Policy", href: "/privacy" },
  ],
  contacts: [
    { id: "contact-address", icon: "location", text: "PLOT NO -2121, MAIN ROAD, near UKULEI, CHAKA,\nAstaranga, Kantapada, Odisha 752109", href: "/contact" },
    { id: "contact-phone", icon: "phone", text: "+91 7065500903", href: "tel:+917065500903" },
    { id: "contact-whatsapp", icon: "whatsapp", text: "+91 7065500903", href: "https://wa.me/917065500903" },
    { id: "contact-email", icon: "email", text: "info@windowking.in", href: "mailto:info@windowking.in" },
  ],
  subscription: { enabled: true, description: "Do not miss our future updates. Get subscribed today!", placeholder: "Your mail here", buttonLabel: "Subscribe", actionUrl: "" },
  socialLinks: [
    { id: "social-linkedin", label: "LinkedIn", icon: "linkedin", href: "/contact" },
    { id: "social-youtube", label: "YouTube", icon: "youtube", href: "/gallery" },
    { id: "social-instagram", label: "Instagram", icon: "instagram", href: "/gallery" },
    { id: "social-facebook", label: "Facebook", icon: "facebook", href: "/contact" },
  ],
  locationLinks: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad", "Chennai", "Pune", "Ahmedabad", "Noida"].map((label, i) => ({ id: `location-${i}`, label, href: "/contact" })),
  marquee: { label: "What's New", items: [
    { id: "news-1", text: "Window King delivers premium uPVC and aluminium windows engineered for reliable performance, elegant finish and long-lasting comfort" },
    { id: "news-2", text: "Explore sliding windows, casement windows, fixed windows, sliding doors and custom design solutions for modern spaces" },
  ] },
};

function record(value: unknown, keys: string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid ${label}.`);
  if (Object.keys(value).some((key) => !keys.includes(key))) throw new Error(`${label} contains an unsupported field. The bottom strip and floating WhatsApp button cannot be changed here.`);
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, label: string, required = false) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new Error(`${label} must be ${required ? "non-empty text" : "text"} of up to ${max} characters.`);
  return value.trim();
}

function url(value: unknown, label: string, optional = false, webOnly = false) {
  const input = text(value, 2048, label, !optional);
  if (!input && optional) return "";
  if (/[\u0000-\u0020\\]/.test(input)) throw new Error(`Enter a valid ${label}; encode spaces in URLs.`);
  if (input.startsWith("/") && !input.startsWith("//")) {
    const parsed = new URL(input, "https://footer.local");
    if (parsed.origin === "https://footer.local") return input;
  }
  try {
    const parsed = new URL(input);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password) return text(parsed.toString(), 2048, label, true);
    if (!webOnly && ["mailto:", "tel:"].includes(parsed.protocol) && parsed.pathname) return input;
  } catch {}
  throw new Error(`${label} must be a site path or HTTPS URL${webOnly ? "." : ", mailto: address, or tel: number."}`);
}

function list<T extends { id: string }>(value: unknown, label: string, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > 50) throw new Error(`${label} must contain at most 50 items.`);
  const entries = value.map(parse);
  if (new Set(entries.map((entry) => entry.id)).size !== entries.length) throw new Error(`${label} has duplicate item IDs.`);
  return entries;
}

function itemId(value: unknown) {
  const id = text(value, 80, "Item ID", true);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid item ID.");
  return id;
}

function link(value: unknown): FooterLink {
  const row = record(value, ["id", "label", "href"], "Link");
  return { id: itemId(row.id), label: text(row.label, 160, "Link label", true), href: url(row.href, "link URL") };
}

export function validateFooterContent(value: unknown): FooterContent {
  const data = record(value, ["brand", "headings", "usefulLinks", "contacts", "subscription", "socialLinks", "locationLinks", "marquee"], "Footer");
  const brand = record(data.brand, ["logoUrl", "logoAlt", "logoHref", "description"], "Brand");
  const headings = record(data.headings, ["usefulLinks", "contact", "subscribe", "locations"], "Headings");
  const subscription = record(data.subscription, ["enabled", "description", "placeholder", "buttonLabel", "actionUrl"], "Subscription");
  const marquee = record(data.marquee, ["label", "items"], "Announcements");
  if (typeof subscription.enabled !== "boolean") throw new Error("Choose whether to show the subscription form.");
  return {
    brand: { logoUrl: url(brand.logoUrl, "logo URL", true, true), logoAlt: text(brand.logoAlt, 160, "Logo description"), logoHref: url(brand.logoHref, "logo link", true, true), description: text(brand.description, 2000, "Company description") },
    headings: { usefulLinks: text(headings.usefulLinks, 120, "Links heading"), contact: text(headings.contact, 120, "Contact heading"), subscribe: text(headings.subscribe, 120, "Subscription heading"), locations: text(headings.locations, 120, "Locations heading") },
    usefulLinks: list(data.usefulLinks, "Useful links", link),
    contacts: list(data.contacts, "Contact details", (value) => {
      const row = record(value, ["id", "text", "href", "icon"], "Contact detail");
      if (!(CONTACT_ICONS as readonly unknown[]).includes(row.icon)) throw new Error("Choose a valid contact icon.");
      return { id: itemId(row.id), text: text(row.text, 1000, "Contact text", true), href: url(row.href, "contact URL"), icon: row.icon as FooterContact["icon"] };
    }),
    subscription: { enabled: subscription.enabled, description: text(subscription.description, 1000, "Subscription description"), placeholder: text(subscription.placeholder, 160, "Email placeholder"), buttonLabel: text(subscription.buttonLabel, 80, "Subscribe button label", subscription.enabled), actionUrl: url(subscription.actionUrl, "subscription form URL", true, true) },
    socialLinks: list(data.socialLinks, "Social links", (value) => {
      const row = record(value, ["id", "label", "href", "icon"], "Social link");
      if (!(SOCIAL_ICONS as readonly unknown[]).includes(row.icon)) throw new Error("Choose a valid social icon.");
      return { id: itemId(row.id), label: text(row.label, 160, "Social label", true), href: url(row.href, "social URL"), icon: row.icon as FooterSocial["icon"] };
    }),
    locationLinks: list(data.locationLinks, "Location links", link),
    marquee: { label: text(marquee.label, 120, "Announcements heading"), items: list(marquee.items, "Announcements", (value) => {
      const row = record(value, ["id", "text"], "Announcement");
      return { id: itemId(row.id), text: text(row.text, 1000, "Announcement text", true) };
    }) },
  };
}
