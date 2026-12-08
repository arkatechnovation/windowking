export const REQUIREMENT_TYPES = [
  "uPVC Window and Door Series",
  "Aluminium Window and Door Series",
  "Custom Design",
] as const;

export const DEFAULT_MAP_URL = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14255.980432373506!2d86.2260365871582!3d19.986756900000007!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a198b3c05d887ef%3A0xaa7524be0134ee38!2sWindow%20King!5e1!3m2!1sen!2sin!4v1788429245161!5m2!1sen!2sin";

export type ContactMap = { mapUrl: string; directionsUrl: string };
export type EnquiryInput = { name: string; phone: string; requirement: string; message: string };
export type ContactEnquiry = EnquiryInput & { id: string; createdAt: string };
export type EnquiryPage = { enquiries: ContactEnquiry[]; total: number; page: number; pageSize: number };

const GOOGLE_HOSTS = new Set(["google.com", "www.google.com", "maps.google.com", "google.co.in", "www.google.co.in", "maps.google.co.in"]);

// Store only Google URLs. Never fetch pasted URLs on the server.
export function normalizeMapUrl(input: unknown): ContactMap {
  if (typeof input !== "string" || input.trim().length > 8192) throw new Error("Enter a Google Maps URL (up to 8192 characters).");
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw new Error("Enter a valid Google Maps URL starting with https://."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || !GOOGLE_HOSTS.has(url.hostname)) {
    throw new Error("Use a full Google Maps URL or embed URL. For short share links, open the link in your browser and copy the full URL, or use Share → Embed a map.");
  }
  if (!url.pathname.startsWith("/maps") && !url.hostname.startsWith("maps.")) throw new Error("Enter a Google Maps location or embed URL.");
  url.hash = "";
  const query = url.searchParams.get("q") || url.searchParams.get("query") || url.searchParams.get("destination");
  const pathPlace = /^\/maps\/(?:place|search)\/([^/]+)/.exec(url.pathname)?.[1];
  const placeCoordinates = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url.toString());
  const coordinates = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url.pathname);
  const embeddedCoordinates = /!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/.exec(url.searchParams.get("pb") || "");
  const destination = query || (placeCoordinates ? `${placeCoordinates[1]},${placeCoordinates[2]}` : null) ||
    (pathPlace ? decodeURIComponent(pathPlace).replace(/\+/g, " ") : null) ||
    (coordinates ? `${coordinates[1]},${coordinates[2]}` : null) ||
    (embeddedCoordinates ? `${embeddedCoordinates[2]},${embeddedCoordinates[1]}` : null);

  if (url.pathname === "/maps/embed" || /^\/maps\/embed\/v1\/(place|view|search|directions|streetview)$/.test(url.pathname)) {
    if (!url.search || (url.pathname === "/maps/embed" && !url.searchParams.get("pb") && !query)) throw new Error("The embed URL must include a location. Copy the src URL from Google Maps → Share → Embed a map.");
    return { mapUrl: url.toString(), directionsUrl: destination ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}` : url.toString() };
  }
  if (!destination || destination.length > 1500) throw new Error("This URL does not include a location. Use Google Maps → Share → Embed a map and copy the iframe src URL.");
  return {
    mapUrl: `https://www.google.com/maps?q=${encodeURIComponent(destination)}&output=embed`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`,
  };
}

export const DEFAULT_CONTACT_MAP = normalizeMapUrl(DEFAULT_MAP_URL);

export function validateEnquiry(input: unknown): EnquiryInput {
  if (!input || typeof input !== "object") throw new Error("Please enter your contact details.");
  const data = input as Record<string, unknown>;
  const text = (key: string, max: number) => {
    if (typeof data[key] !== "string" || !data[key].trim() || data[key].trim().length > max) throw new Error(`Please enter a valid ${key} (up to ${max} characters).`);
    return data[key].trim();
  };
  const name = text("name", 120);
  const phone = text("phone", 30);
  const requirement = text("requirement", 100);
  const message = text("message", 5000);
  if (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, "").length < 7 || phone.replace(/\D/g, "").length > 15) throw new Error("Please enter a valid phone number with 7–15 digits.");
  if (!(REQUIREMENT_TYPES as readonly string[]).includes(requirement)) throw new Error("Please select a valid requirement type.");
  return { name, phone, requirement, message };
}
