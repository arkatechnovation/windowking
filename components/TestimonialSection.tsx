"use client";
import OptimizedImg from "@/components/OptimizedImg";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { m as motion, AnimatePresence, useInView } from "framer-motion";
import {
  Quote,
  Star,
  ChevronLeft,
  ChevronRight,
  BadgeCheck,
} from "lucide-react";

import { DEFAULT_TESTIMONIALS, type Testimonial, type ReviewCategory } from "@/lib/testimonials-shared";

export default function TestimonialSection({ initialReviews = DEFAULT_TESTIMONIALS }: { initialReviews?: Testimonial[] }) {
  const sectionRef = useRef<HTMLElement>(null);
  const visible = useInView(sectionRef);
  const [index, setIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<ReviewCategory>("client");
  const [reviews, setReviews] = useState<Testimonial[]>(initialReviews);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/testimonials", { cache: "no-store", signal: controller.signal });
        if (response.ok) setReviews((await response.json()).reviews);
      } catch { /* Retain the last available testimonials. */ }
    }

    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, []);
  const activeReviews = useMemo(
    () => reviews.filter((review) => review.category === activeTab),
    [activeTab, reviews]
  );

  const nextStep = useCallback(() => {
    if (activeReviews.length) setIndex((prev) => (prev + 1) % activeReviews.length);
  }, [activeReviews.length]);

  const prevStep = useCallback(() => {
    if (!activeReviews.length) return;
    setIndex(
      (prev) => (prev - 1 + activeReviews.length) % activeReviews.length
    );
  }, [activeReviews.length]);

  useEffect(() => {
    if (!visible || activeReviews.length < 2) return;
    const timer = setInterval(() => {
      nextStep();
    }, 6000);
    return () => clearInterval(timer);
  }, [nextStep, activeReviews.length, visible]);

  const activeTestimonial = activeReviews.length ? activeReviews[index % activeReviews.length] : null;
  const isGoogleReview = activeTab === "google";

  return (
    <section ref={sectionRef} className="w-full overflow-hidden bg-white py-7 md:py-12">
      <div className="max-w-6xl mx-auto px-6">

        {/* Header */}
        <div className="mb-10 flex flex-col items-center text-center md:mb-16">
          <motion.span
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            className="text-[#F85A21] font-bold tracking-[0.3em] uppercase text-sm"
          >
            Voice of Customers
          </motion.span>
          <h2 className="mt-2 text-3xl font-black uppercase text-[#362A71] sm:text-4xl md:text-5xl">
            TRUSTED BY <span className="text-gray-400">THOUSANDS</span>
          </h2>
          <div className="mt-6 grid w-full max-w-md grid-cols-2 rounded-full border border-[#362A71]/10 bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("client");
                setIndex(0);
              }}
              className={`rounded-full px-4 py-2 text-xs font-black uppercase tracking-wider transition-all ${
                activeTab === "client"
                  ? "bg-[#362A71] text-white shadow-md"
                  : "text-[#362A71] hover:bg-white"
              }`}
            >
              Client Testimonials
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("google");
                setIndex(0);
              }}
              className={`flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-black uppercase tracking-wider transition-all ${
                activeTab === "google"
                  ? "bg-[#F85A21] text-white shadow-md"
                  : "text-[#362A71] hover:bg-white"
              }`}
            >
              <BadgeCheck size={15} />
              Google Reviews
            </button>
          </div>
        </div>

        {/* Main Slider Container */}
        {activeTestimonial ? <div className="relative overflow-hidden rounded-2xl border-b-[10px] border-[#F85A21] bg-[#362A71] p-6 pb-24 shadow-2xl md:rounded-[3rem] md:p-16">

          <Quote className="absolute top-10 left-10 text-white/5 w-40 h-40 -rotate-12" />

          <div className="relative z-10 grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-12">

            {/* Left Side: Animated Image (Aceternity Style) */}
            <div className="relative flex h-64 w-full items-center justify-center sm:h-80">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTestimonial.id}
                        initial={{ opacity: 0, scale: 0.8, rotate: -5, x: -50 }}
                        animate={{ opacity: 1, scale: 1, rotate: 0, x: 0 }}
                        exit={{ opacity: 0, scale: 1.1, rotate: 5, x: 50 }}
                        transition={{ duration: 0.6, ease: "circOut" }}
                        className="absolute"
                    >
                        <div className="relative p-2 bg-white/10 rounded-[2.5rem] backdrop-blur-sm border border-white/20">
                            {activeTestimonial.src ? (
                              <OptimizedImg
                                  src={activeTestimonial.src}
                                  alt={activeTestimonial.name}
                                  className="h-52 w-52 rounded-2xl object-cover shadow-2xl shadow-black/50 sm:h-64 sm:w-64 md:h-72 md:w-72 md:rounded-[2rem]"
                              />
                            ) : (
                              <div className="flex h-52 w-52 items-center justify-center rounded-2xl bg-white text-7xl font-black text-[#4285F4] shadow-2xl shadow-black/50 sm:h-64 sm:w-64 md:h-72 md:w-72 md:rounded-[2rem]">
                                {isGoogleReview ? "G" : activeTestimonial.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                        </div>
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Right Side: Content */}
            <div className="flex flex-col justify-center text-center md:text-left">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTestimonial.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.4 }}
                >
                  {/* Rating */}
                  <div className="mb-6 flex justify-center gap-1 md:justify-start">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        size={18}
                        className={i < activeTestimonial.rating ? "fill-[#F85A21] text-[#F85A21]" : "text-white/20"}
                      />
                    ))}
                  </div>

                  {isGoogleReview && (
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-black uppercase tracking-wider text-[#362A71]">
                      <span className="text-[#4285F4]">G</span>
                      Google Review
                    </div>
                  )}

                  {/* Content */}
                  <p className="mb-8 text-base font-medium italic leading-relaxed text-white sm:text-xl md:text-2xl">
                    &quot;{activeTestimonial.content}&quot;
                  </p>

                  {/* Profile */}
                  <div className="border-[#F85A21] md:border-l-4 md:pl-6">
                    <h3 className="text-white text-2xl font-black uppercase tracking-tight">
                      {activeTestimonial.name}
                    </h3>
                    <p className="text-[#F85A21] text-sm font-bold uppercase tracking-widest mt-1">
                      {activeTestimonial.role}
                    </p>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Navigation Controls */}
          <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-4 md:left-auto md:right-10 md:translate-x-0">
            <button
              aria-label="Previous testimonial"
              disabled={activeReviews.length < 2}
              onClick={prevStep}
              className="p-4 rounded-full bg-white/5 text-white hover:bg-[#F85A21] transition-all border border-white/10 group"
            >
              <ChevronLeft size={24} className="group-hover:-translate-x-1 transition-transform" />
            </button>
            <button
              aria-label="Next testimonial"
              disabled={activeReviews.length < 2}
              onClick={nextStep}
              className="p-4 rounded-full bg-white/5 text-white hover:bg-[#F85A21] transition-all border border-white/10 group"
            >
              <ChevronRight size={24} className="group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* Progress Indicator */}
          <div className="absolute bottom-12 left-1/2 -translate-x-1/2 hidden md:flex gap-3">
              {activeReviews.map((_, i) => (
                <div
                  key={`${activeTab}-${i}`}
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    i === index % activeReviews.length ? "w-10 bg-[#F85A21]" : "w-4 bg-white/20"
                  }`}
                />
              ))}
          </div>
        </div> : <p role="status" className="rounded-2xl bg-gray-50 px-6 py-12 text-center text-gray-500">No {activeTab === "client" ? "client testimonials" : "Google reviews"} yet.</p>}

      </div>
    </section>
  );
}
