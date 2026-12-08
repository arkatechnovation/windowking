export type SearchEntry = { title: string; href: string; group: string; keywords: string };

function normalize(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function searchSiteEntries(query: string, entries: SearchEntry[], limit = 6): SearchEntry[] {
  const normalized = normalize(query);
  if (!normalized) return [];
  const words = normalized.split(/\s+/);
  return entries.map((entry) => {
    const title = normalize(entry.title);
    const text = normalize(`${entry.title} ${entry.group} ${entry.keywords}`);
    const score = title === normalized ? 100 : title.includes(normalized) ? 50 : words.filter((word) => title.includes(word)).length;
    return { entry, score, matches: words.every((word) => text.includes(word)) };
  }).filter((result) => result.matches).sort((a, b) => b.score - a.score).slice(0, limit).map(({ entry }) => entry);
}
