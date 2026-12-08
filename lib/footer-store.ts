import "server-only";
import { adminDatabase } from "./mongodb";
import { DEFAULT_FOOTER, validateFooterContent, type FooterContent, type FooterSettings } from "./footer-shared";

type FooterRecord = { _id: string; content: FooterContent; revision: number; updatedAt: Date; updatedBy: string };

export async function footerSettings(): Promise<FooterSettings> {
  const db = await adminDatabase();
  const saved = await db.collection<FooterRecord>("site_footer").findOne({ _id: "footer" });
  return saved ? { content: validateFooterContent(saved.content), revision: saved.revision } : { content: DEFAULT_FOOTER, revision: 0 };
}

export async function saveFooter(content: FooterContent, revision: number, username: string): Promise<FooterSettings | null> {
  const db = await adminDatabase();
  try {
    const saved = await db.collection<FooterRecord>("site_footer").findOneAndUpdate({ _id: "footer", revision }, {
      $set: { content, updatedAt: new Date(), updatedBy: username },
      $inc: { revision: 1 },
    }, { upsert: revision === 0, returnDocument: "after" });
    return saved ? { content: saved.content, revision: saved.revision } : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}
