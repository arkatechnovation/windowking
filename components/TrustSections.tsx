"use client";

import OptimizedImg from "@/components/OptimizedImg";
import React, { useEffect, useState } from "react";
import Image from "@/components/SiteImage";
import Link from "next/link";
import { m as motion } from "framer-motion";

import { DEFAULT_CLIENT_LOGOS, type PublicClient } from "@/lib/clients-shared";

export default function TrustSections({ initialClients = DEFAULT_CLIENT_LOGOS }: { initialClients?: PublicClient[] }) {
  const [clients, setClients] = useState<PublicClient[]>(initialClients);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/clients", { cache: "no-store", signal: controller.signal });
        if (response.ok) setClients((await response.json()).clients);
      } catch { /* Keep the last available client logos. */ }
    }

    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, []);
  return (
    <div className="bg-white overflow-hidden">

      {/* --- SECTION 1: AWARDS & ACCREDITATIONS --- */}
      {/* <section className="mx-auto max-w-7xl px-4 py-10 md:py-10">
        <div className="mb-10 flex flex-col items-start justify-between gap-4 md:mb-12 md:flex-row md:items-center">
          <motion.h2
            initial={{ x: -50, opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            className="text-3xl font-black uppercase tracking-tighter text-[#362A71] sm:text-4xl md:text-5xl"
          >
            Awards & <span className="text-[#F85A21]">Accreditations</span>
          </motion.h2>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="flex items-center gap-2 rounded-full bg-[#362A71] px-8 py-3 font-bold text-white transition-all hover:bg-[#F85A21]"
          >
            READ ALL <ArrowRight size={20} />
          </motion.button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {awards.map((award, index) => (
            <motion.div
              key={award.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.2 }}
              whileHover={{ y: -10 }}
              className="group relative rounded-2xl border-b-4 border-transparent bg-gray-50 p-6 transition-all duration-300 hover:border-[#F85A21] hover:shadow-2xl md:p-8"
            >
              <div className="absolute top-4 right-6 opacity-20 group-hover:opacity-100 transition-opacity">
                {award.icon}
              </div>
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
                <div className="w-24 h-24 bg-white p-2 rounded-xl shadow-inner flex items-center justify-center">
                  <OptimizedImg src={award.img} alt={award.title} className="max-w-full h-auto grayscale group-hover:grayscale-0 transition-all" />
                </div>
                <div>
                  <h3 className="font-bold text-[#362A71] text-lg leading-tight">{award.title}</h3>
                  <p className="text-gray-500 text-sm mt-1 uppercase tracking-wider">{award.desc}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section> */}

      {/* --- SECTION 2: CLIENTELE (Infinite Marquee Effect) --- */}
      <section className="py-20 bg-[#362A71] relative overflow-hidden">
        {/* Background Decorative Element */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32 blur-3xl"></div>

        <div className="mx-auto mb-12 flex max-w-7xl flex-col items-start justify-between gap-5 px-4 sm:flex-row sm:items-end">
          <div className="text-white">
            <h2 className="text-3xl font-black uppercase tracking-tighter sm:text-4xl">Our <span className="text-[#F85A21]">Clientele</span></h2>
            <p className="text-gray-300 mt-2">Known in Puri for quality uPVC glass windows and dependable service.</p>
          </div>
          <Link
            href="/projects"
            className="rounded-full border-2 border-[#F85A21] px-6 py-2 text-sm font-bold text-[#F85A21] transition-all hover:bg-[#F85A21] hover:text-white"
          >
            VIEW ALL
          </Link>
        </div>

        {/* LOGO MARQUEE */}
        <div className="relative flex overflow-x-hidden">
          <div className="py-12 animate-marquee flex items-center whitespace-nowrap gap-16">
            {[...clients, ...clients].map((client, i) => (
              <motion.div
                key={`${client.id}-${i < clients.length ? "original" : "copy"}`}
                aria-hidden={i >= clients.length ? true : undefined}
                whileHover={{ scale: 1.1 }}
                className="group mx-4 flex h-28 w-44 flex-shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white p-5 shadow-xl shadow-black/10 backdrop-blur-sm sm:h-32 sm:w-52"
              >
                <Image
                  src={client.logo}
                  alt={i < clients.length ? "Client logo" : ""}
                  width={208}
                  height={128}
                  unoptimized
                  className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </motion.div>
            ))}
          </div>
        </div>

        {/* Custom CSS for Marquee (Add this in your globals.css if possible, or use Tailwind config) */}
        <style jsx>{`
          @keyframes marquee {
            0% { transform: translateX(0%); }
            100% { transform: translateX(-50%); }
          }
          .animate-marquee {
            animation: marquee 25s linear infinite;
          }
        `}</style>
      </section>
    </div>
  );
}
