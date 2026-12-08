import styles from "./BlogRichContent.module.css";

// HTML is sanitized on the server for saved content and draft previews.
export default function BlogRichContent({ html }: { html: string }) {
  const content = html.replace(/<img\b([^>]*?)(?:\s*\/)?>/g, '<img$1 loading="lazy" decoding="async">');
  return <div className={styles.content} dangerouslySetInnerHTML={{ __html: content }} />;
}
