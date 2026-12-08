export type ReviewCategory = "client" | "google";
export type Testimonial = { id: string; name: string; role: string; content: string; rating: number; category: ReviewCategory; src?: string };
export type TestimonialSettings = { reviews: Testimonial[]; revision: number };
export const REVIEW_CATEGORIES = { client: "Client testimonials", google: "Google reviews" } as const;
export const MAX_TESTIMONIALS = 200;

const clientDefaults: Testimonial[] = [
  {
    id: "client-1",
    name: "Rahul Sharma",
    role: "Home Owner",
    content: "Window King windows have completely transformed my living room. The noise insulation is amazing, especially living near the main road. The finish is incredibly premium!",
    rating: 5,
    src: "https://www.shutterstock.com/shutterstock/photos/2650288739/display_1500/stock-photo-create-a-realistic-image-of-a-middle-aged-indian-male-small-business-owner-sitting-at-the-counter-2650288739.jpg",
    category: "client",
  },
  {
    id: "client-2",
    name: "Anjali Gupta",
    role: "Interior Designer",
    content: "As a designer, I always recommend Window King for their durability and elegant designs. Their slim-line aluminium frames are perfect for modern minimalist interiors.",
    rating: 5,
    src: "https://www.shutterstock.com/shutterstock/photos/2635448943/display_1500/stock-photo-contemporary-indian-woman-about-years-old-dressed-in-western-outfit-real-image-style-2635448943.jpg",
    category: "client",
  },
  {
    id: "client-3",
    name: "Vikram Singh",
    role: "Architect",
    content: "The storm-resistant features are actually effective. We installed these in a coastal project, and the results are fantastic. High wind pressure handling is top-notch.",
    rating: 4,
    src: "https://www.shutterstock.com/shutterstock/photos/2679055915/display_1500/stock-photo-the-image-shows-a-confident-sri-lankan-male-it-professional-standing-in-a-solid-white-background-2679055915.jpg",
    category: "client",
  },
];

const googleDefaults: Testimonial[] = [
  {
    id: "google-1",
    name: "Google User",
    role: "Google Review",
    content:
      "Good product quality and professional installation support. The team explained the window options clearly and completed the work neatly.",
    rating: 5,
    category: "google",
  },
  {
    id: "google-2",
    name: "Google User",
    role: "Google Review",
    content:
      "Window King gave proper guidance for our home windows. The finish looks premium and the service response was helpful.",
    rating: 5,
    category: "google",
  },
  {
    id: "google-3",
    name: "Google User",
    role: "Google Review",
    content:
      "Satisfied with the uPVC window work. Measurements, delivery, and fitting were handled smoothly by the team.",
    rating: 5,
    category: "google",
  },
];

export const DEFAULT_TESTIMONIALS: Testimonial[] = [...clientDefaults, ...googleDefaults];

export function validateTestimonials(value: unknown): Testimonial[] {
  if (!Array.isArray(value) || value.length > MAX_TESTIMONIALS) throw new Error(`Use at most ${MAX_TESTIMONIALS} testimonials.`);
  const ids = new Set<string>();
  return value.map((review) => {
    if (!review || typeof review !== "object" || Object.keys(review).some((key) => !["id", "name", "role", "content", "rating", "category", "src"].includes(key))) throw new Error("Invalid testimonial fields.");
    const { id, category, rating } = review;
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(id) || ids.has(id)) throw new Error("Each testimonial must have a unique ID.");
    if (category !== "client" && category !== "google") throw new Error("Choose Client testimonials or Google reviews.");
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Choose a rating from 1 to 5.");
    const text = (key: "name" | "role" | "content", max: number) => {
      const field = review[key];
      if (typeof field !== "string" || !field.trim() || field.length > max) throw new Error(`Enter a ${key} of up to ${max} characters.`);
      return field.trim();
    };
    const src = review.src ?? "";
    if (typeof src !== "string" || (src && !DEFAULT_TESTIMONIALS.some((entry) => entry.src === src) && !/^\/api\/testimonials\/images\/[a-f0-9]{24}$/.test(src))) throw new Error("Upload a testimonial photo or leave it empty.");
    ids.add(id);
    return { id, category, rating, name: text("name", 120), role: text("role", 160), content: text("content", 4000), src };
  });
}
