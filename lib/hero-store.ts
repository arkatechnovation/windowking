import "server-only";
import { ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";
import { DEFAULT_HERO_SLIDES, type HeroSlide, type HeroSettings } from "./hero-shared";

type HeroRecord = { _id: string; slides: HeroSlide[]; revision: number; updatedAt: Date; updatedBy: string };

export async function heroSettings(): Promise<HeroSettings> {
  const db = await adminDatabase();
  const saved = await db.collection<HeroRecord>("home_hero").findOne({ _id: "hero" });
  return saved ? { slides: saved.slides, revision: saved.revision } : { slides: DEFAULT_HERO_SLIDES, revision: 0 };
}

export async function saveHeroSlides(slides: HeroSlide[], revision: number, username: string): Promise<HeroSettings | null> {
  const db = await adminDatabase();
  const imageIds = [...new Set(slides.flatMap((slide) => slide.image.startsWith("/api/home/hero/images/") ? [slide.image.split("/").pop()!] : []))];
  if (imageIds.length && await db.collection("hero_images").countDocuments({ _id: { $in: imageIds.map((id) => new ObjectId(id)) } }) !== imageIds.length) throw new Error("A hero image is missing. Upload it again before saving.");
  try {
    const saved = await db.collection<HeroRecord>("home_hero").findOneAndUpdate({ _id: "hero", revision }, {
      $set: { slides, updatedAt: new Date(), updatedBy: username }, $inc: { revision: 1 },
    }, { upsert: revision === 0, returnDocument: "after" });
    return saved ? { slides: saved.slides, revision: saved.revision } : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}
