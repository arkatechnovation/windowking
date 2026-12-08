import { DEFAULT_FOOTER, type FooterContent } from "@/lib/footer-shared";

export default function FooterMarquee({ content = DEFAULT_FOOTER.marquee }: { content?: FooterContent["marquee"] }) {
  if (!content.items.length) return null;
  return (
    <section className={`grid w-full border-y border-white/20 bg-white shadow-xl ${content.label ? "grid-cols-[148px_1fr] sm:grid-cols-[178px_1fr]" : "grid-cols-1"}`}>
      {content.label && <div className="flex h-14 items-center justify-center bg-[#362A71] px-4 text-sm font-black uppercase text-white sm:px-6 sm:text-base">{content.label}</div>}
      <div className="flex h-14 min-w-0 items-center overflow-hidden bg-white text-[#362A71]">
        <div className="footer-marquee-track flex w-max items-center gap-12 px-8">
          {[...content.items, ...content.items].map((item, index) => (
            <span
              key={`${item.id}-${index}`}
              className="whitespace-nowrap text-sm font-bold"
            >
              <span className="mr-4 inline-block h-2 w-2 rounded-full bg-[#F85A21] align-middle" />
              {item.text}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
