import HeroBanner from "@/components/HeroBanner";
import RangeSection from "@/components/RangeSection";
import TrustSection from "@/components/TrustSection";
import InnovationSection from "@/components/InnovationSection";
import ServiceHub from "@/components/ServiceHub";
import TestimonialSection from "@/components/TestimonialSection";
import ProjectsSection from "@/components/ProjectsSection";
import GallerySection from "@/components/GallerySection";
import TrustSections from "@/components/TrustSections";
import BlogSection from "@/components/BlogSection";
import BrandStory from "@/components/BrandStory";
import { publicBlogSummaries } from "@/lib/blog-store";
import { heroSettings } from "@/lib/hero-store";
import { testimonialSettings } from "@/lib/testimonials-store";
import { clientSettings } from "@/lib/clients-store";
import { DEFAULT_HERO_SLIDES } from "@/lib/hero-shared";
import { DEFAULT_TESTIMONIALS } from "@/lib/testimonials-shared";
import { DEFAULT_CLIENTS, publicClients } from "@/lib/clients-shared";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [posts, slides, reviews, clients] = await Promise.all([publicBlogSummaries(), process.env.MONGODB_URI ? heroSettings().then((value) => value.slides) : DEFAULT_HERO_SLIDES, process.env.MONGODB_URI ? testimonialSettings().then((value) => value.reviews) : DEFAULT_TESTIMONIALS, process.env.MONGODB_URI ? clientSettings().then((value) => publicClients(value.clients)) : publicClients(DEFAULT_CLIENTS)]);
  return (
    <main className="w-full flex flex-col">
      {/* Har section apni natural height lega */}
      <HeroBanner initialSlides={slides} />

      <RangeSection />

      <TrustSection />

      <InnovationSection />
      {/* <LocateUs/> */}
      <ServiceHub/>
      <TestimonialSection initialReviews={reviews}/>
      <ProjectsSection/>
      <GallerySection/>
      <TrustSections initialClients={clients}/>
      <BlogSection initialPosts={posts}/>
      <BrandStory/>
    </main>
  );
}
