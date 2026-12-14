import type { Metadata } from "next";
import { seoMetadata } from "@/lib/seo-metadata";
import Image from "@/components/SiteImage";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Clock } from "lucide-react";
import { publicBlogPost } from "@/lib/blog-store";
import { blogSummary } from "@/lib/blog-shared";
import BlogRichContent from "@/components/BlogRichContent";
import UpvcText from "@/components/UpvcText";
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await publicBlogPost(slug);

  if (!post) return {};

  return seoMetadata(`/blog/${slug}`, {
    title: `${post.title} | Window King Blog`,
    description: post.excerpt,
  });
}


export default async function BlogDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await publicBlogPost(slug);

  if (!post) {
    notFound();
  }

  return (
    <main className="bg-[#f7f7f8] pb-16 md:pb-24">
      <article className="mx-auto max-w-5xl px-4 pb-12 pt-32 sm:px-6 md:pb-16 md:pt-40">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#F85A21] transition-colors hover:text-[#362A71]"
        >
          <ArrowLeft size={16} />
          Back To Blogs
        </Link>

        <header className="mt-8">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-[#F85A21]">
            <UpvcText text={post.category} />
          </p>
          <h1 className="mt-4 text-3xl font-black uppercase leading-tight text-[#362A71] sm:text-4xl md:text-5xl">
            <UpvcText text={post.title} />
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-gray-600">
            {post.excerpt}
          </p>
          <div className="mt-6 flex flex-wrap gap-4 text-xs font-bold text-[#362A71]/60">
            <span className="inline-flex items-center gap-2">
              <Calendar size={14} className="text-[#F85A21]" />
              {blogSummary(post).date}
            </span>
            <span className="inline-flex items-center gap-2">
              <Clock size={14} className="text-[#F85A21]" />
              {post.readTime}
            </span>
          </div>
        </header>

        <div className="relative mt-10 h-[320px] overflow-hidden rounded-xl bg-white shadow-xl md:h-[460px]">
          <Image
            src={post.image} unoptimized={post.image.startsWith("/api/blogs/images/")}
            alt={post.title}
            fill
            priority
            sizes="(min-width: 1024px) 960px, 100vw"
            className="object-cover"
          />
        </div>

        <div className="mt-10 rounded-xl border border-[#362A71]/10 bg-white p-6 shadow-sm md:p-10">
          <BlogRichContent html={post.description} />

          <div className="mt-10 rounded-xl bg-[#362A71] p-6 text-white">
            <h2 className="text-xl font-black uppercase">
              Need Help Choosing?
            </h2>
            <p className="mt-3 text-sm leading-7 text-white/75">
              Window King can guide you with product selection, measurements,
              and practical design choices for your site.
            </p>
            <Link
              href="/contact"
              className="mt-5 inline-flex rounded-full bg-[#F85A21] px-6 py-3 text-xs font-black uppercase text-white transition-colors hover:bg-white hover:text-[#362A71]"
            >
              Contact Us
            </Link>
          </div>
        </div>
      </article>
    </main>
  );
}
