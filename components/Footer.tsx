"use client";

import Image from "@/components/SiteImage";
import Link from "next/link";
import { useState } from "react";
import { DEFAULT_FOOTER, type FooterContent } from "@/lib/footer-shared";
import {
  Facebook,
  Instagram,
  Linkedin,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Twitter,
  Youtube,
} from "lucide-react";

const contactIcons = { location: MapPin, phone: Phone, whatsapp: MessageCircle, email: Mail, link: Link2 };
const socialIcons = { linkedin: Linkedin, youtube: Youtube, instagram: Instagram, facebook: Facebook, x: Twitter, link: Link2 };

export default function Footer({ content = DEFAULT_FOOTER }: { content?: FooterContent }) {
  const [subscriptionMessage, setSubscriptionMessage] = useState("");
  const { brand, headings, usefulLinks, contacts, subscription, socialLinks, locationLinks } = content;
  const showBrand = Boolean(brand.logoUrl || brand.description);
  const showLinks = Boolean(headings.usefulLinks || usefulLinks.length);
  const showContacts = Boolean(headings.contact || contacts.length);
  const showSubscription = Boolean(headings.subscribe || subscription.description || subscription.enabled || socialLinks.length);
  const columns = [showBrand, showLinks, showContacts, showSubscription].filter(Boolean).length;
  const columnClass = ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3", "lg:grid-cols-[1.2fr_0.9fr_1.1fr_1.1fr]"][columns];
  return (
    <footer className="relative overflow-hidden border-t-4 border-[#10004B] bg-[#f7f7f8] text-[#0f2140]">
      {columns > 0 && <div className={`mx-auto grid max-w-7xl grid-cols-1 gap-10 px-5 py-10 sm:px-6 md:grid-cols-2 ${columnClass} lg:gap-14 lg:py-12`}>
        {showBrand && <div>
          {brand.logoUrl && <Link href={brand.logoHref || "/"} className="relative block h-28 w-72 max-w-full sm:h-32 sm:w-80">
            <Image
              src={brand.logoUrl}
              alt={brand.logoAlt}
              unoptimized={brand.logoUrl.startsWith("https://") || brand.logoUrl.startsWith("/api/footer/logo/")}
              fill
              className="object-contain object-left"
            />
          </Link>}

          {brand.description && <p className="mt-8 max-w-xs whitespace-pre-wrap break-words text-[15px] font-medium leading-7 text-[#111827]">{brand.description}</p>}
        </div>}

        {showLinks && <div>
          {headings.usefulLinks && <h3 className="text-xl font-black text-[#10004B]">{headings.usefulLinks}</h3>}
          <ul className="mt-6 space-y-4">
            {usefulLinks.map((link) => (
              <li key={link.id}>
                <Link
                  href={link.href}
                  className="text-base font-bold text-[#10004B] transition-colors hover:text-[#F85A21]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>}

        {showContacts && <div>
          {headings.contact && <h3 className="text-xl font-black text-[#10004B]">{headings.contact}</h3>}
          <ul className="mt-6 space-y-5">
            {contacts.map((item) => { const Icon = contactIcons[item.icon]; return <ContactItem key={item.id} icon={<Icon size={22} />} href={item.href} label={item.text.replace(/\s+/g, " ").trim()}><span className="whitespace-pre-wrap break-words">{item.text}</span></ContactItem>; })}
          </ul>
        </div>}

        {showSubscription && <div>
          {headings.subscribe && <h3 className="text-xl font-black text-[#10004B]">{headings.subscribe}</h3>}
          {subscription.description && <p className="mt-6 max-w-xs whitespace-pre-wrap break-words text-base font-medium leading-7 text-[#111827]">{subscription.description}</p>}

          {subscription.enabled && <form action={subscription.actionUrl || undefined} method="post" onSubmit={(event) => { if (!subscription.actionUrl) { event.preventDefault(); setSubscriptionMessage("Please contact us to receive updates."); } }} className="mt-7 flex max-w-xs overflow-hidden rounded-full border border-[#10004B]/50 bg-white">
            <input
              name="email"
              required
              type="email"
              aria-label="Email address"
              placeholder={subscription.placeholder}
              className="min-w-0 flex-1 bg-transparent px-5 py-3 text-sm outline-none placeholder:text-gray-500"
            />
            <button
              type="submit"
              aria-label={subscription.buttonLabel}
              title={subscription.buttonLabel}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#10004B] text-white transition-colors hover:bg-[#F85A21]"
            >
              <Send size={18} />
            </button>
          </form>}
          {subscriptionMessage && subscription.enabled && !subscription.actionUrl && <p role="status" className="mt-3 text-sm">{subscriptionMessage}</p>}

          <div className="mt-7 flex flex-wrap gap-4">
            {socialLinks.map(({ id, label, icon, href }) => { const Icon = socialIcons[icon]; return (
              <Link
                key={id}
                href={href}
                aria-label={label}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1269b0] shadow-sm transition-all hover:-translate-y-1 hover:text-[#F85A21] hover:shadow-md"
              >
                <Icon size={18} />
              </Link>
            ); })}
          </div>
        </div>}
      </div>}

      {(headings.locations || locationLinks.length > 0) && <div className="relative z-10 mx-auto max-w-7xl px-5 pb-12 sm:px-6">
        {headings.locations && <h3 className="text-2xl font-black text-[#0f2140]">{headings.locations}</h3>}
        <div className="mt-6 flex flex-wrap items-center gap-y-4 text-sm font-semibold text-[#10004B]">
          {locationLinks.map((location, index) => (
            <span key={location.id} className="flex items-center">
              <Link
                href={location.href}
                className="transition-colors hover:text-[#F85A21]"
              >
                {location.label}
              </Link>
              {index < locationLinks.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="mx-5 h-4 w-px bg-[#10004B]/45"
                />
              ) : null}
            </span>
          ))}
        </div>
      </div>}

      <div
        className="relative bg-[#10004B] px-5 pb-12 pt-20 text-white sm:px-6 md:pb-8 md:pt-12"
        style={{
          clipPath: "polygon(0 0, 74% 18%, 100% 0, 100% 100%, 0 100%)",
        }}
      >
        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-8 md:grid-cols-3">
          <div className="text-2xl font-black uppercase leading-6 tracking-tight sm:text-3xl">
            <span className="block">Quality</span>
            <span className="block text-[#F2B93B]">Service</span>
            <span className="block">Trust</span>
          </div>

          <p className="text-center text-sm font-bold text-white/85">
            &copy;2026. Window King Private Limited. All Rights Reserved.
          </p>

          <p className="text-center text-xs font-semibold text-white/70 md:text-right">
            Designed & Developed by Arka Technovation Pvt. Ltd.
          </p>
        </div>
      </div>

      {/* <div className="fixed right-5 top-1/2 z-[60] hidden -translate-y-1/2 flex-col gap-3 lg:flex">
        {quickActions.map(({ label, icon: Icon, href }) => (
          <Link
            key={label}
            href={href}
            aria-label={label}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[#c79a36] text-white shadow-lg transition-all hover:-translate-y-1 hover:bg-[#F85A21]"
          >
            <Icon size={22} />
          </Link>
        ))}
      </div> */}
    </footer>
  );
}

function ContactItem({
  icon,
  href,
  label,
  children,
}: {
  icon: React.ReactNode;
  href: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[56px_1fr] items-center gap-3">
      <Link
        href={href}
        aria-label={label}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-[#10004B] text-white transition-colors hover:bg-[#F85A21]"
      >
        {icon}
      </Link>
      <Link
        href={href}
        className="text-[15px] font-medium leading-6 text-[#22324d] transition-colors hover:text-[#F85A21]"
      >
        {children}
      </Link>
    </li>
  );
}
