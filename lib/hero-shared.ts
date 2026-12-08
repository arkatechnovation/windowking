export type HeroSlide = { id: string; image: string };
export type HeroSettings = { slides: HeroSlide[]; revision: number };
export const MAX_HERO_SLIDES = 20;
export const DEFAULT_HERO_SLIDES: HeroSlide[] = [1, 2, 3, 4].map((number) => ({
  id: `banner${number}`, image: `/images/banner/banner${number}.png`,
}));

export function validateHeroSlides(value: unknown): HeroSlide[] {
  if (!Array.isArray(value) || value.length > MAX_HERO_SLIDES) throw new Error(`Use at most ${MAX_HERO_SLIDES} hero slides.`);
  const ids = new Set<string>();
  return value.map((slide) => {
    if (!slide || typeof slide !== "object" || Object.keys(slide).some((key) => !["id", "image"].includes(key))) throw new Error("Invalid hero slide.");
    const { id, image } = slide;
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(id) || ids.has(id)) throw new Error("Each hero slide must have a unique ID.");
    if (typeof image !== "string" || (!DEFAULT_HERO_SLIDES.some((entry) => entry.image === image) && !/^\/api\/home\/hero\/images\/[a-f0-9]{24}$/.test(image))) throw new Error("Upload a hero slide image before saving.");
    ids.add(id);
    return { id, image };
  });
}
