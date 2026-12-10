import BlogRichContent from "./BlogRichContent";
import Image from "./SiteImage";
import { splitSeoPageContent } from "@/lib/seo-page-layout";
import styles from "./SeoPageLayout.module.css";

// Both callers supply sanitized HTML: the public page and admin preview.
export default function SeoPageLayout({ title, html, preview = false }: { title: string; html: string; preview?: boolean }) {
  const { contentHtml, imageHtml } = splitSeoPageContent(html);
  const Heading = preview ? "h2" : "h1";
  return <article className={`bg-white ${preview ? "" : "pt-[72px] sm:pt-20 lg:pt-24 xl:pt-28"}`}>
    <header className="relative isolate flex min-h-48 items-center justify-center overflow-hidden bg-[#362A71] px-5 py-12 sm:min-h-56 sm:px-8 sm:py-16">
      {imageHtml
        ? <div aria-hidden="true" className={styles.bannerImage} dangerouslySetInnerHTML={{ __html: imageHtml }} />
        : <Image src="/images/banner/banner1.webp" alt="" fill priority={!preview} sizes="100vw" className="-z-20 object-cover" />}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black/55" />
      <Heading className="mx-auto max-w-7xl text-center text-3xl font-bold leading-snug text-white sm:text-4xl lg:text-[42px]">{title}</Heading>
    </header>
    <div className={`mx-auto grid max-w-[1400px] items-start gap-8 px-5 py-8 sm:px-8 sm:py-10 lg:gap-12 lg:px-12 ${imageHtml ? "lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.42fr)]" : "grid-cols-1"}`}>
      <div className={`min-w-0 ${styles.bodyContent}`}><BlogRichContent html={contentHtml} /></div>
      {imageHtml && <aside aria-label="Page image" className={`order-first mx-auto w-full max-w-xl lg:order-last lg:max-w-none ${styles.pageImage} ${preview ? "" : styles.stickyImage}`}><BlogRichContent html={imageHtml} /></aside>}
    </div>
  </article>;
}
