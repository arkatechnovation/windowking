"use client";
import { Children, type ReactNode } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Pagination, Autoplay, EffectFade } from "swiper/modules";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import "swiper/css/effect-fade";

export default function GallerySlider({ children }: { children: ReactNode }) {
  return <Swiper modules={[Navigation, Pagination, Autoplay, EffectFade]} effect="fade" navigation pagination={{ clickable: true }} autoplay={{ delay: 4000 }} className="h-[320px] w-full sm:h-[420px] md:h-[500px]">{Children.map(children, (child) => <SwiperSlide>{child}</SwiperSlide>)}</Swiper>;
}
