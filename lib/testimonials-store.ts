import "server-only";
import { ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";
import { DEFAULT_TESTIMONIALS, type Testimonial, type TestimonialSettings } from "./testimonials-shared";

type TestimonialRecord = { _id: string; reviews: Testimonial[]; revision: number; updatedAt: Date; updatedBy: string };

export async function testimonialSettings(): Promise<TestimonialSettings> {
  const db = await adminDatabase();
  const saved = await db.collection<TestimonialRecord>("site_testimonials").findOne({ _id: "testimonials" });
  return saved ? { reviews: saved.reviews, revision: saved.revision } : { reviews: DEFAULT_TESTIMONIALS, revision: 0 };
}

export async function saveTestimonials(reviews: Testimonial[], revision: number, username: string): Promise<TestimonialSettings | null> {
  const db = await adminDatabase();
  const ids = [...new Set(reviews.flatMap((review) => review.src?.startsWith("/api/testimonials/images/") ? [review.src.split("/").pop()!] : []))];
  if (ids.length && await db.collection("testimonial_images").countDocuments({ _id: { $in: ids.map((id) => new ObjectId(id)) } }) !== ids.length) throw new Error("A testimonial photo is missing. Please upload it again.");
  try {
    const saved = await db.collection<TestimonialRecord>("site_testimonials").findOneAndUpdate({ _id: "testimonials", revision }, {
      $set: { reviews, updatedAt: new Date(), updatedBy: username }, $inc: { revision: 1 },
    }, { upsert: revision === 0, returnDocument: "after" });
    return saved ? { reviews: saved.reviews, revision: saved.revision } : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}
