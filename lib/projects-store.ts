import "server-only";
import { cache } from "react";
import { adminDatabase } from "./mongodb";
import { projectCategories, type ProjectCategory } from "./projects";
import type { ProjectSettings } from "./projects-shared";
import { assertSeoPathsAvailable } from "./seo-store";

type CategoryRecord = { _id: string; project: ProjectCategory; revision: number; createdAt: Date; updatedAt: Date; updatedBy: string; deleted?: boolean; deletedAt?: Date };

export async function projectSettings(): Promise<ProjectSettings[]> {
  const db = await adminDatabase();
  const saved = await db.collection<CategoryRecord>("project_categories").find().sort({ createdAt: 1, _id: 1 }).toArray();
  const overrides = new Map(saved.map((row) => [row._id, row]));
  const defaults = projectCategories.flatMap((project) => {
    const row = overrides.get(project.slug);
    if (row?.deleted) return [];
    return [row ? { project: row.project, revision: row.revision } : { project, revision: 0 }];
  });
  return [...defaults, ...saved.filter((row) => !row.deleted && !projectCategories.some((project) => project.slug === row._id)).map((row) => ({ project: row.project, revision: row.revision }))];
}

export const publicProjectCategories = cache(async () => {
  try { return (await projectSettings()).map((row) => row.project); }
  catch (error) {
    // Before database setup, retain the original site. Once configured, an outage
    // must not bring deleted built-in categories back into public pages.
    if (!process.env.MONGODB_URI) return projectCategories;
    throw error;
  }
});

export async function createProjectCategory(project: ProjectCategory, username: string): Promise<ProjectSettings | null> {
  await assertSeoPathsAvailable([`/projects/${project.slug}`]);
  const db = await adminDatabase();
  try {
    const now = new Date();
    const restored = await db.collection<CategoryRecord>("project_categories").findOneAndUpdate({ _id: project.slug, deleted: true }, {
      $set: { project, deleted: false, updatedAt: now, updatedBy: username },
      $unset: { deletedAt: "" }, $inc: { revision: 1 },
    }, { returnDocument: "after" });
    if (restored) return { project: restored.project, revision: restored.revision };
    if (projectCategories.some((entry) => entry.slug === project.slug)) return null;
    await db.collection<CategoryRecord>("project_categories").insertOne({ _id: project.slug, project, revision: 1, createdAt: now, updatedAt: now, updatedBy: username });
    return { project, revision: 1 };
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}

export async function saveProjectCategory(project: ProjectCategory, revision: number, username: string): Promise<ProjectSettings | null> {
  await assertSeoPathsAvailable([`/projects/${project.slug}`]);
  const db = await adminDatabase();
  const isDefault = projectCategories.some((entry) => entry.slug === project.slug);
  try {
    const saved = await db.collection<CategoryRecord>("project_categories").findOneAndUpdate({ _id: project.slug, revision, deleted: { $ne: true } }, {
      $set: { project, updatedAt: new Date(), updatedBy: username },
      $setOnInsert: { createdAt: new Date() }, $inc: { revision: 1 },
    }, { upsert: revision === 0 && isDefault, returnDocument: "after" });
    return saved ? { project: saved.project, revision: saved.revision } : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}

export async function deleteProjectCategory(slug: string, revision: number, username: string) {
  const db = await adminDatabase();
  const original = projectCategories.find((entry) => entry.slug === slug);
  try {
    const now = new Date();
    const deleted = await db.collection<CategoryRecord>("project_categories").findOneAndUpdate({ _id: slug, revision, deleted: { $ne: true } }, {
      $set: { deleted: true, deletedAt: now, updatedAt: now, updatedBy: username },
      $setOnInsert: { ...(original ? { project: original } : {}), createdAt: now },
      $inc: { revision: 1 },
    }, { upsert: revision === 0 && Boolean(original), returnDocument: "after" });
    return Boolean(deleted);
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}
