"use client";
import { imageSrc } from "@/lib/image-assets";
import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { m as motion, AnimatePresence, useInView } from "framer-motion";
import { ShieldCheck, Zap, Wind, VolumeX, Droplets } from "lucide-react";

  const features = [
    {
        title: "Low Maintenance",
        icon: <Zap size={20} />,
        img: "https://png.pngtree.com/png-clipart/20231011/original/pngtree-isolated-3d-rendering-of-a-modern-window-for-home-png-image_13294342.png"
    },
    {
        title: "Energy Efficient",
        icon: <ShieldCheck size={20} />,
        img: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT19QygKp4-ahFYNF74U0sjxLaB697DcsyswQ&s"
    },
    {
        title: "Rainwater Insulation",
        icon: <Droplets size={20} />,
        img: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT8Q2pKCdv-lqpX209SnugxCYl90SJmBenVCA&s"
    },
    {
        title: "Noise Insulation",
        icon: <VolumeX size={20} />,
        img: "https://img.interiorcompany.com/interior/webproduct/776638684132852600337.png?aio=w-768;"
    },
    {
        title: "Storm Resistant",
        icon: <Wind size={20} />,
        img: "https://i.pinimg.com/736x/43/e2/bc/43e2bc41c54b686b9af6383546761355.jpg"
    },
  ];

export default function TrustSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const visible = useInView(sectionRef);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeImage = features[activeIndex].img;

  // Auto-change logic (8 Seconds)
  useEffect(() => {
    if (!visible) return;
    const interval = setInterval(() => {
      setActiveIndex((prevIndex) => {
        const nextIndex = (prevIndex + 1) % features.length;

        return nextIndex;
      });
    }, 4000); // 4000ms = 4 seconds

    return () => clearInterval(interval); // Cleanup on unmount
  }, [visible]);

  return (
    <section ref={sectionRef} className="mb-10 flex w-full items-center overflow-hidden bg-[#fcfcfc] py-8 md:mb-20 md:min-h-[80vh] md:py-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 w-full relative">

        <div className="flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-8 relative z-10">

          {/* Left Side: Image Layer */}
          <motion.div
            className="w-full lg:w-1/2 relative flex justify-center"
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8 }}
            viewport={{ once: false, amount: 0.3 }}
          >
            <div className="relative w-full max-w-[500px] rounded-2xl border border-gray-100 bg-white p-4 shadow-xl sm:p-5 md:rounded-[3rem] md:p-12">

              {/* Dynamic Image with Animation */}
              <div className="relative h-[220px] w-full sm:h-[250px] md:h-[350px]">
                <AnimatePresence mode="wait">
                  <motion.img loading="lazy" decoding="async"
                    key={activeImage}
                    src={imageSrc(activeImage)}
                    alt="Durability"
                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -10 }}
                    transition={{ duration: 0.4 }}
                    className="w-full h-full object-contain"
                  />
                </AnimatePresence>
              </div>

              {/* Progress Bar (Visual indicator for 8 seconds) */}
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-1/2 h-1 bg-gray-100 rounded-full overflow-hidden">
                <motion.div
                  key={activeIndex}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: visible ? 1 : 0 }}
                  transition={{ duration: 8, ease: "linear" }}
                  className="h-full w-full origin-left bg-[#F85A21]"
                />
              </div>

              <div className="absolute -top-4 -left-4 bg-[#362A71] text-white p-5 rounded-3xl shadow-2xl hidden md:block">
                <p className="text-xl font-black italic">100%</p>
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-70">Secure</p>
              </div>
            </div>
          </motion.div>

          {/* Right Side: Interactive List */}
          <motion.div
            className="z-10 flex w-full flex-col justify-center rounded-2xl border border-gray-100 bg-white p-5 shadow-2xl sm:p-6 md:rounded-[2.5rem] lg:w-1/2"
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: false, amount: 0.3 }}
          >
            <span className="text-[#F85A21] font-bold tracking-[0.3em] uppercase mb-4 text-xs">
              Safety First
            </span>

            <h2 className="mb-6 flex flex-wrap items-center gap-x-3 text-3xl font-black leading-tight text-[#362A71] sm:text-4xl md:text-5xl">
              Safety
              <span className="text-2xl font-light italic text-gray-400 sm:text-3xl md:text-3xl">Worth Your Trust</span>
            </h2>

            <div className="grid grid-cols-1 gap-2 mb-4">
              {features.map((f, i) => (
                <div
                  key={f.title}
                  onClick={() => {
                      setActiveIndex(i);
                  }}
                  className={`flex items-center gap-4 p-3 rounded-xl cursor-pointer transition-all duration-300 border ${
                    activeIndex === i
                    ? "bg-[#F85A21]/5 border-[#F85A21]/30 md:translate-x-2 shadow-sm"
                    : "bg-transparent border-transparent hover:bg-gray-50"
                  }`}
                >
                  <div className={`p-2 rounded-lg transition-colors ${
                    activeIndex === i ? "bg-[#F85A21] text-white" : "text-[#F85A21] bg-[#F85A21]/10"
                  }`}>
                    {f.icon}
                  </div>
                  <h3 className={`text-sm font-bold uppercase tracking-tight transition-colors ${
                    activeIndex === i ? "text-[#F85A21]" : "text-[#362A71]"
                  }`}>
                    {f.title}
                  </h3>
                </div>
              ))}
            </div>

            <Link
              href="/quality"
              className="w-full rounded-2xl bg-[#F85A21] py-4 text-center font-black text-white shadow-lg shadow-[#F85A21]/20 transition-all hover:bg-[#362A71]"
            >
              EXPLORE ALL FEATURES
            </Link>
          </motion.div>

        </div>
      </div>
    </section>
  );
}
