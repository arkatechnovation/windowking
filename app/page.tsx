import HeroBanner from "@/components/HeroBanner";
import Link from "next/link";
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
import { homeStructuredData } from "@/lib/home-structured-data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [posts, slides, reviews, clients] = await Promise.all([publicBlogSummaries(), process.env.MONGODB_URI ? heroSettings().then((value) => value.slides) : DEFAULT_HERO_SLIDES, process.env.MONGODB_URI ? testimonialSettings().then((value) => value.reviews) : DEFAULT_TESTIMONIALS, process.env.MONGODB_URI ? clientSettings().then((value) => publicClients(value.clients)) : publicClients(DEFAULT_CLIENTS)]);
  return (
    <main className="w-full flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeStructuredData).replace(/</g, "\\u003c") }}
      />
      {/* Har section apni natural height lega */}
      <HeroBanner initialSlides={slides} />

      <section aria-labelledby="home-intro-heading" className="w-full bg-white px-4 pt-10 sm:px-6 sm:pt-12">
        <div className="mx-auto max-w-7xl border-b border-gray-200 pb-10 text-center sm:pb-12">
          <h1 id="home-intro-heading" className="text-3xl font-black leading-tight text-[#362A71] sm:text-4xl md:text-5xl">
            Best uPVC Window Manufacturer in Odisha
          </h1>
          <p className="mx-auto mt-5 max-w-5xl text-base leading-relaxed text-gray-600 sm:text-lg">
            With advanced automatic machinery, precision manufacturing and factory-tested quality, Window King delivers customised window and door solutions across Bhubaneswar, Cuttack, Puri and other parts of Odisha. Explore our extensive range of uPVC sliding windows, casement windows, aluminium windows and doors, crafted to suit residential and commercial requirements.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/products" className="inline-flex min-h-14 w-full items-center justify-center rounded-[20px] border border-[#F85A21] bg-[#F85A21] px-6 py-4 text-base font-semibold text-white transition-colors hover:border-[#df4915] hover:bg-[#df4915] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#362A71] sm:w-auto">
              Explore Our Products
            </Link>
            <Link href="/contact" className="inline-flex min-h-14 w-full items-center justify-center rounded-[20px] border border-[#362A71] px-6 py-4 text-base font-semibold text-[#362A71] transition-colors hover:bg-[#362A71] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#362A71] sm:w-auto">
              Get a Free Quote
            </Link>
          </div>
        </div>
      </section>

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
