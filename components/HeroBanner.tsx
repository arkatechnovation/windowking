"use client";

import React, { useEffect, useState } from "react";
import VirtualShowroomTour from "./VirtualShowroomTour";
import { DEFAULT_HERO_SLIDES, type HeroSlide } from "@/lib/hero-shared";
import Image from "./SiteImage";
import { imageAtWidth } from "@/lib/image-assets";

export default function HeroBanner({ initialSlides = DEFAULT_HERO_SLIDES }: { initialSlides?: HeroSlide[] }) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [slides, setSlides] = useState<HeroSlide[]>(initialSlides);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/home/hero", { cache: "no-store", signal: controller.signal });
        if (response.ok) setSlides((await response.json()).slides);
      } catch { /* Keep the last available slides if loading fails. */ }
    }
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, []);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length);
    }, 6000);

    return () => window.clearInterval(timer);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setTimeout(() => {
      const image = new window.Image();
      image.src = imageAtWidth(slides[(activeSlide + 1) % slides.length].image, window.innerWidth * window.devicePixelRatio);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [activeSlide, slides]);

  return (
    <section className="relative min-h-[520px] w-full overflow-hidden bg-black pt-20 sm:min-h-[620px] sm:pt-28 md:h-screen md:min-h-0 md:pt-0">
      {slides.map((slide, index) => (
        <div
          key={slide.id}
          style={{
            opacity: activeSlide % slides.length === index ? 1 : 0,
            transform: `scale(${activeSlide % slides.length === index ? 1 : 1.04})`,
            transition: "opacity 1s cubic-bezier(0, 0, 0.58, 1), transform 1s cubic-bezier(0, 0, 0.58, 1)",
          }}
          className="absolute inset-0 bg-cover bg-center"
        >
          {(index === 0 || index === activeSlide % slides.length || index === (activeSlide - 1 + slides.length) % slides.length && activeSlide > 0) && <Image src={slide.image} alt="" fill sizes="100vw" priority={index === 0} fetchPriority={index === 0 ? "high" : "auto"} unoptimized={slide.image.startsWith("/api/")} className="object-cover object-center" />}
        </div>
      ))}

      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />

      <div className="absolute bottom-8 left-0 right-0 z-10 px-4 sm:bottom-14 sm:px-6">
        <div className="mx-auto flex max-w-7xl justify-center sm:justify-start">
          <VirtualShowroomTour />
        </div>
      </div>
    </section>
  );
}
