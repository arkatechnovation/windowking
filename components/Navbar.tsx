"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "@/components/SiteImage";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Phone,
  Search,
  X,
} from "lucide-react";
import {
  HoveredLink,
  Menu,
  MenuItem,
  ProductItem,
} from "../components/ui/navbar-menu";
import { standalonePages } from "@/lib/page-content";
import { useCatalog } from "./CatalogProvider";
import type { CatalogCategory } from "@/lib/catalog-shared";
import { useProjectCategories } from "./ProjectCategoriesProvider";
import type { ProjectCategory } from "@/lib/projects";
import { useBlogs } from "./BlogProvider";
import type { BlogSummary } from "@/lib/blog-shared";
import { cn } from "@/lib/utils";
import { searchSiteEntries, type SearchEntry } from "@/lib/site-search";
import type { NavbarGroup, PublicNavbarItem } from "@/lib/navbar-shared";

function getProductDropdownGroups(category: CatalogCategory) {
  const cleanLabel = (title: string) =>
    title.replace(/^uPVC\s+|^Aluminium\s+/i, "");

  return (["window", "door", "other"] as const).map((kind) => ({ title: kind === "other" ? "Other products" : kind === "window" ? "Window" : "Door", items: category.products.filter((product) => product.kind === kind).map((product) => ({ label: cleanLabel(product.title), href: `/products/${category.slug}/${product.slug}` })) })).filter((group) => group.items.length);
}

const searchEntries: SearchEntry[] = [
  { title: "Home", href: "/", group: "Page", keywords: "home window king" },
  { title: "All Products", href: "/products", group: "Page", keywords: "product catalogue windows doors" },
  { title: "All Projects", href: "/projects", group: "Page", keywords: "projects installations gallery" },
  { title: "Company Profile", href: "/about/profile", group: "Page", keywords: "about company window king" },
  { title: "Corporate Factsheet", href: "/about/factsheet", group: "Page", keywords: "about company facts" },
  { title: "Infrastructure & Machinery", href: "/about/infrastructure", group: "Page", keywords: "about factory facility equipment" },
  { title: "Team of Experts", href: "/about/team", group: "Page", keywords: "about company team people" },
  { title: "Our Mentor", href: "/about/mentor", group: "Page", keywords: "about company mentor leadership" },
  {
    title: "Contact Us",
    href: "/contact",
    group: "Page",
    keywords: "contact enquiry phone location address",
  },
  {
    title: "Blogs",
    href: "/blog",
    group: "Page",
    keywords: "blog articles guide windows doors",
  },
  {
    title: "Virtual Tour",
    href: "/virtual-tour",
    group: "Page",
    keywords: "virtual showroom 360 tour",
  },
  ...Object.entries(standalonePages).map(([slug, page]) => ({
    title: page.title,
    href: `/${slug}`,
    group: "Page",
    keywords: `${page.title} ${page.description}`,
  })),
];

function filterSearchEntries(query: string, projects: ProjectCategory[], catalog: CatalogCategory[], blogs: BlogSummary[]) {
  const products = catalog.flatMap((category) => [{ title: category.title, href: `/products/${category.slug}`, group: "Product Series", keywords: category.description }, ...category.products.map((product) => ({ title: product.title, href: `/products/${category.slug}/${product.slug}`, group: "Product", keywords: `${product.description} ${category.title}` }))]);
  return searchSiteEntries(query, [...searchEntries, ...blogs.map((post) => ({ title: post.title, href: `/blog/${post.slug}`, group: "Blog", keywords: `${post.excerpt} ${post.category}` })), ...products, ...projects.map((project) => ({ title: project.title, href: `/projects/${project.slug}`, group: "Project", keywords: `${project.title} ${project.description} ${project.stats.join(" ")}` }))]);
}

export default function Navbar({ solid = false, initialItems }: { solid?: boolean; initialItems?: PublicNavbarItem[] }) {
  const catalog = useCatalog();
  const projectCategories = useProjectCategories();
  const [hasScrolled, setIsScrolled] = useState(false);
  const isScrolled = solid || hasScrolled;
  const [active, setActive] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquirySubmitted, setEnquirySubmitted] = useState(false);
  const [navbarItems, setNavbarItems] = useState<PublicNavbarItem[]>(initialItems ?? []);
  const pathname = usePathname();
  const initialNavbarLoad = useRef(initialItems !== undefined);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/navbar", { cache: "no-store", signal: controller.signal });
        if (response.ok) setNavbarItems((await response.json()).items);
      } catch { /* Keep the last available navbar links. */ }
    }
    if (initialNavbarLoad.current) initialNavbarLoad.current = false; else void load();
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [pathname]);

  function extraLinks(group: NavbarGroup, mobile = false) {
    return navbarItems.filter((item) => item.group === group).map((item) => mobile
      ? <MobileNavLink key={item.id} href={item.href} label={item.label} onClick={() => setMobileMenuOpen(false)} sub />
      : <HoveredLink key={item.id} href={item.href}>{item.label}</HoveredLink>);
  }

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll);

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleEnquirySubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEnquirySubmitted(true);
  };

  return (
    <header
      className={cn(
        "fixed left-0 top-0 z-50 w-full transition-colors duration-300 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-0 before:h-[130px] before:bg-gradient-to-b before:from-white/70 before:to-transparent before:content-['']",
        isScrolled
          ? "bg-white/95 shadow-md backdrop-blur-md"
          : "bg-transparent"
      )}
    >
      <div className="relative z-10 mx-auto grid max-w-[1400px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 sm:grid-cols-[220px_1fr_auto] sm:px-6 lg:grid-cols-[260px_1fr_auto] xl:grid-cols-[300px_1fr_auto]">
        <Link
          href="/"
          className="relative z-20 col-start-1 block h-14 w-36 shrink-0 self-center sm:row-span-2 sm:h-16 sm:w-44 lg:h-20 lg:w-52 xl:h-24 xl:w-60"
        >
          <Image
            src="/window-king-logo.png"
            alt="Window King Logo"
            fill
            sizes="(min-width: 1280px) 240px, (min-width: 1024px) 208px, (min-width: 640px) 176px, 144px"
            className="object-contain object-left"
            priority
          />
        </Link>

        <div className="col-span-2 col-start-2 hidden items-center justify-end gap-2 lg:flex">
          <ActionButton icon={<BookOpen size={12} />} text="Brochure" />
          <ActionButton
            icon={<MessageSquare size={12} />}
            text="Enquire"
            onClick={() => {
              setEnquirySubmitted(false);
              setEnquiryOpen(true);
            }}
          />
          <a
            href="tel:+917065500903"
            className="flex items-center gap-2 rounded-full bg-[#F85A21] px-4 py-2 text-[11px] font-bold text-white shadow-md"
          >
            <Phone size={12} fill="white" /> +91 7065500903
          </a>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-2 z-30 hidden justify-center xl:flex [&>nav]:pointer-events-auto">
          <Menu setActive={setActive} transparent={!isScrolled}>
            <DesktopLink href="/" isScrolled={isScrolled}>
              Home
            </DesktopLink>

            <MenuItem
              setActive={setActive}
              active={active}
              item="About Us"
              transparent={!isScrolled}
            >
              <div className="flex max-h-[70vh] flex-col space-y-4 overflow-y-auto p-2 text-sm">
                {extraLinks("about")}
                <HoveredLink href="/about/profile">Company Profile</HoveredLink>
                <HoveredLink href="/about/factsheet">
                  Corporate Factsheet
                </HoveredLink>
                <HoveredLink href="/about/infrastructure">
                  Infrastructure & Machinery
                </HoveredLink>
                <HoveredLink href="/about/team">Team of Experts</HoveredLink>
                <HoveredLink href="/about/mentor">Our Mentor</HoveredLink>
              </div>
            </MenuItem>

            <MenuItem
              setActive={setActive}
              active={active}
              item="Products"
              transparent={!isScrolled}
            >
              <div className="grid max-h-[70vh] w-[min(90vw,1120px)] grid-cols-1 gap-5 overflow-y-auto p-4 text-sm lg:grid-cols-2 lg:gap-8">
                {navbarItems.some((item) => item.group === "products") && <div className="col-span-full flex flex-col space-y-4 border-b border-gray-100 pb-4">{extraLinks("products")}</div>}
                {catalog.map((card) => (
                  <ProductItem
                    key={card.slug}
                    title={card.navTitle}
                    href={`/products/${card.slug}`}
                    src={card.image || "/windowking.png"}
                    description={card.description}
                    itemGroups={getProductDropdownGroups(card)}
                  />
                ))}
              </div>
            </MenuItem>

            <MenuItem
              setActive={setActive}
              active={active}
              item="Why Window King"
              transparent={!isScrolled}
            >
              <div className="flex max-h-[70vh] flex-col space-y-4 overflow-y-auto p-2 text-sm text-[#362A71]">
                {extraLinks("why")}
                <HoveredLink href="/quality">Quality Standards</HoveredLink>
                <HoveredLink href="/innovation">Innovation Lab</HoveredLink>
                <HoveredLink href="/service">After Sales Service</HoveredLink>
              </div>
            </MenuItem>

            <MenuItem
              setActive={setActive}
              active={active}
              item="Projects"
              transparent={!isScrolled}
            >
              <div className="grid max-h-[70vh] w-[min(76vw,900px)] grid-cols-1 gap-5 overflow-y-auto p-4 text-sm lg:grid-cols-2 lg:gap-8">
                {navbarItems.some((item) => item.group === "projects") && <div className="col-span-full flex flex-col space-y-4 border-b border-gray-100 pb-4">{extraLinks("projects")}</div>}
                {projectCategories.map((project) => <ProductItem key={project.slug} title={project.navTitle} href={`/projects/${project.slug}`} src={project.image || "/windowking.png"} description={project.description} />)}
              </div>
            </MenuItem>

            <DesktopLink href="/blog" isScrolled={isScrolled}>
              Blog
            </DesktopLink>

            <DesktopLink href="/contact" isScrolled={isScrolled}>
              Contact Us
            </DesktopLink>
          </Menu>
        </div>

        <div className="col-start-2 flex items-center justify-end gap-2 self-center sm:col-start-3 sm:row-span-2 lg:row-start-2 lg:row-span-1 lg:self-start xl:self-center">
          <SearchBox isScrolled={isScrolled} className="hidden lg:block" />

          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-end gap-1.5 p-2 xl:hidden"
          >
            <span
              className={cn(
                "h-1 w-8 rounded-full",
                isScrolled ? "bg-[#362A71]" : "bg-white"
              )}
            />
            <span className="h-1 w-5 rounded-full bg-[#F85A21]" />
            <span
              className={cn(
                "h-1 w-8 rounded-full",
                isScrolled ? "bg-[#362A71]" : "bg-white"
              )}
            />
          </button>
        </div>
      </div>

      {enquiryOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 px-4 py-6 backdrop-blur-sm">
          <div className="relative w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <button
              type="button"
              aria-label="Close enquiry form"
              onClick={() => setEnquiryOpen(false)}
              className="absolute right-4 top-4 z-10 rounded-full bg-gray-100 p-2 text-[#362A71] transition-colors hover:bg-gray-200"
            >
              <X size={20} />
            </button>

            <div className="bg-[#362A71] px-6 py-5 text-white">
              <p className="text-xs font-bold uppercase tracking-widest text-white/70">
                Window King
              </p>
              <h2 className="mt-1 text-2xl font-black">Enquiry Form</h2>
            </div>

            {!enquirySubmitted ? (
              <form
                onSubmit={handleEnquirySubmit}
                className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2"
              >
                <div className="space-y-1">
                  <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-[#362A71]">
                    Full Name
                  </label>
                  <input
                    required
                    className="w-full rounded-xl border-2 border-transparent bg-gray-50 p-3 text-sm outline-none transition-all focus:border-[#362A71] focus:bg-white"
                    placeholder="Rahul Sharma"
                  />
                </div>
                <div className="space-y-1">
                  <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-[#362A71]">
                    Phone
                  </label>
                  <input
                    required
                    type="tel"
                    className="w-full rounded-xl border-2 border-transparent bg-gray-50 p-3 text-sm outline-none transition-all focus:border-[#F85A21] focus:bg-white"
                    placeholder="+91 ..."
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-[#362A71]">
                    Requirement Type
                  </label>
                  <div className="relative">
                    <select className="w-full appearance-none rounded-xl border-2 border-transparent bg-gray-50 p-3 text-sm outline-none transition-all focus:border-[#362A71] focus:bg-white">
                      <option>uPVC Window and Door Series</option>
                      <option>Aluminium Window and Door Series</option>
                      <option>Custom Design</option>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                      size={18}
                    />
                  </div>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-[#362A71]">
                    Message
                  </label>
                  <textarea
                    required
                    rows={3}
                    className="w-full resize-none rounded-xl border-2 border-transparent bg-gray-50 p-3 text-sm outline-none transition-all focus:border-[#362A71] focus:bg-white"
                    placeholder="Project details..."
                  />
                </div>
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-xl bg-[#F85A21] py-3 text-sm font-black uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-[#362A71]"
                >
                  Submit Details
                </button>
              </form>
            ) : (
              <div className="p-8 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-50 text-green-500">
                  <CheckCircle2 size={34} />
                </div>
                <h3 className="text-2xl font-black text-[#362A71]">
                  Message Sent!
                </h3>
                <p className="mt-2 text-sm text-gray-500">
                  We will get back to you within 24 hours.
                </p>
                <button
                  type="button"
                  onClick={() => setEnquiryOpen(false)}
                  className="mt-6 rounded-full bg-[#362A71] px-6 py-2 text-sm font-bold text-white transition-colors hover:bg-[#F85A21]"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {mobileMenuOpen && (
        <>
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm xl:hidden"
          />

          <div className="fixed right-0 top-0 z-[110] flex h-dvh w-[min(92vw,400px)] flex-col bg-white shadow-2xl xl:hidden">
            <div className="flex items-center justify-between border-b p-4 sm:p-6">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="relative block h-16 w-36 sm:h-20 sm:w-40"
              >
                <Image
                  src="/window-king-logo.png"
                  alt="Window King Logo"
                  fill
                  className="object-contain object-left"
                  priority
                />
              </Link>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full bg-gray-100 p-2 transition-colors hover:bg-gray-200"
              >
                <X size={24} className="text-[#362A71]" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:space-y-6 sm:p-6">
              <SearchBox
                isScrolled
                onNavigate={() => setMobileMenuOpen(false)}
                className="xl:hidden"
              />

              <MobileNavLink
                href="/"
                label="Home"
                onClick={() => setMobileMenuOpen(false)}
              />

              <div className="space-y-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  About Window King
                </p>
                {extraLinks("about", true)}
                <MobileNavLink
                  href="/about/profile"
                  label="Company Profile"
                  onClick={() => setMobileMenuOpen(false)}
                  sub
                />
                <MobileNavLink
                  href="/about/factsheet"
                  label="Corporate Factsheet"
                  onClick={() => setMobileMenuOpen(false)}
                  sub
                />
                <MobileNavLink
                  href="/about/infrastructure"
                  label="Infrastructure"
                  onClick={() => setMobileMenuOpen(false)}
                  sub
                />
                <MobileNavLink
                  href="/about/team"
                  label="Team of Experts"
                  onClick={() => setMobileMenuOpen(false)}
                  sub
                />
                <MobileNavLink
                  href="/about/mentor"
                  label="Our Mentor"
                  onClick={() => setMobileMenuOpen(false)}
                  sub
                />
              </div>

              <div className="space-y-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  Solutions
                </p>
                {extraLinks("products", true)}
                <MobileNavLink href="/products" label="All Products" onClick={() => setMobileMenuOpen(false)} sub />
                {catalog.map((category) => <MobileNavLink key={category.slug} href={`/products/${category.slug}`} label={category.navTitle} onClick={() => setMobileMenuOpen(false)} sub />)}
              </div>

              <div className="space-y-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Why Window King</p>
                {extraLinks("why", true)}
                <MobileNavLink href="/quality" label="Quality Standards" onClick={() => setMobileMenuOpen(false)} sub />
                <MobileNavLink href="/innovation" label="Innovation Lab" onClick={() => setMobileMenuOpen(false)} sub />
                <MobileNavLink href="/service" label="After Sales Service" onClick={() => setMobileMenuOpen(false)} sub />
              </div>

              <div className="space-y-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  Projects
                </p>
                {extraLinks("projects", true)}
                <MobileNavLink
                  href="/projects"
                  label="All Projects"
                  onClick={() => setMobileMenuOpen(false)}
                  sub
                />
                {projectCategories.map((project) => <MobileNavLink key={project.slug} href={`/projects/${project.slug}`} label={project.navTitle} onClick={() => setMobileMenuOpen(false)} sub />)}
              </div>

              <MobileNavLink
                href="/blog"
                label="Blog"
                onClick={() => setMobileMenuOpen(false)}
              />

              <MobileNavLink
                href="/contact"
                label="Contact Us"
                onClick={() => setMobileMenuOpen(false)}
              />
            </div>

            <div className="border-t bg-gray-50 p-4 sm:p-6">
              <a
                href="tel:+917065500903"
                className="flex items-center justify-center gap-3 rounded-xl bg-[#362A71] py-4 font-bold text-white transition-all hover:bg-[#F85A21]"
              >
                <Phone size={18} fill="white" /> Call Expert
              </a>
            </div>
          </div>
        </>
      )}
    </header>
  );
}

function SearchBox({
  isScrolled,
  onNavigate,
  className,
}: {
  isScrolled: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const resultsId = useId();
  const projectCategories = useProjectCategories();
  const catalog = useCatalog();
  const blogs = useBlogs() ?? [];
  const results = filterSearchEntries(query, projectCategories, catalog, blogs);
  const showResults = isFocused && query.trim().length > 0;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = results[0];
    if (!target) { setIsFocused(true); return; }

    setIsFocused(false);
    setQuery("");
    onNavigate?.();
    router.push(target.href);
  };

  return (
    <div onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsFocused(false); }} className={cn("relative z-40 w-full lg:w-[285px]", className)}>
      <form
        role="search"
        onSubmit={handleSubmit}
        className={cn(
          "flex h-11 w-full items-center rounded-full border pl-4 pr-1 shadow-lg backdrop-blur-md transition-all duration-300 lg:h-10",
          isScrolled
            ? "border-gray-50 bg-white/90"
            : "border-white/20 bg-white/10"
        )}
      >
        <input
          type="search"
          aria-label="Search Window King"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setIsFocused(true); }}
          onFocus={() => setIsFocused(true)}
          onKeyDown={(event) => { if (event.key === "Escape") setIsFocused(false); }}
          aria-controls={showResults ? resultsId : undefined}
          placeholder="Search products, blogs, projects"
          className={cn(
            "min-w-0 flex-1 bg-transparent text-sm outline-none",
            isScrolled
              ? "text-[#362A71] placeholder:text-gray-500"
              : "text-white placeholder:text-white/85"
          )}
        />
        <button
          type="submit"
          aria-label="Search"
          className="ml-1 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F85A21] text-white transition-colors hover:bg-[#362A71] lg:h-8 lg:w-8"
        >
          <Search size={16} strokeWidth={3} />
        </button>
      </form>

      {showResults ? (
        <div id={resultsId} className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-[90] max-h-[min(65vh,28rem)] overflow-y-auto rounded-xl border border-[#362A71]/10 bg-white shadow-2xl">
          {results.length > 0 ? (
            results.map((result) => (
              <Link
                key={result.href}
                href={result.href}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery("");
                  setIsFocused(false);
                  onNavigate?.();
                }}
                className="block border-b border-gray-100 px-4 py-3 last:border-b-0 hover:bg-[#F85A21]/5"
              >
                <span className="block text-[10px] font-black uppercase tracking-wider text-[#F85A21]">
                  {result.group}
                </span>
                <span className="mt-1 block text-sm font-bold leading-snug text-[#362A71]">
                  {result.title}
                </span>
              </Link>
            ))
          ) : (
            <div role="status" className="px-4 py-3 text-sm font-semibold text-[#362A71]/70">
              No results found
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function DesktopLink({
  href,
  isScrolled,
  children,
}: {
  href: string;
  isScrolled: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "whitespace-nowrap px-2 text-[15px] font-bold transition-colors hover:text-[#F85A21]",
        isScrolled ? "text-[#362A71]" : "text-white"
      )}
    >
      {children}
    </Link>
  );
}

function MobileNavLink({
  href,
  label,
  onClick,
  sub = false,
}: {
  href: string;
  label: string;
  onClick: () => void;
  sub?: boolean;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "group flex items-center justify-between py-1",
        sub
          ? "text-base font-semibold text-[#362A71]/80 sm:text-lg"
          : "text-xl font-black uppercase text-[#362A71] sm:text-2xl"
      )}
    >
      {label}
      <ChevronRight
        className={cn(
          "text-[#F85A21] opacity-0 transition-all group-hover:opacity-100",
          sub ? "h-4 w-4" : "h-6 w-6"
        )}
      />
    </Link>
  );
}

function ActionButton({
  icon,
  text,
  onClick,
}: {
  icon: React.ReactNode;
  text: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-md bg-[#362A71] px-2.5 py-1.5 text-[10px] font-semibold uppercase text-white transition-all hover:bg-[#F85A21] hover:shadow-md"
    >
      {icon} {text}
    </button>
  );
}
