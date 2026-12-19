import type { ConceptViz } from "./registry";

/** Cards rendered per page; the list grows via "Show more" so a
 * 100-concept catalog never mounts 100 cards (or any canvas) at once. */
export const CONCEPT_PAGE_SIZE = 20;

/** Deep links are #/c/<concept-id> on /concepts (share links own #/s/). */
const CONCEPT_HASH_PREFIX = "#/c/";

export function hashForConcept(id: string): string {
  return `${CONCEPT_HASH_PREFIX}${id}`;
}

/** Concept id from a location hash, or null when it is not a concept link. */
export function conceptIdFromHash(hash: string): string | null {
  if (!hash.startsWith(CONCEPT_HASH_PREFIX)) return null;
  const id = hash.slice(CONCEPT_HASH_PREFIX.length);
  return id === "" ? null : decodeURIComponent(id);
}

export interface PaperOption {
  readonly paperId: string;
  readonly title: string;
  readonly arxiv: string;
  readonly count: number;
}

/** Distinct papers in registry order, for the filter control. */
export function paperOptions(registry: readonly ConceptViz[]): readonly PaperOption[] {
  const byPaperId = new Map<string, PaperOption>();
  for (const entry of registry) {
    const existing = byPaperId.get(entry.paperId);
    byPaperId.set(entry.paperId, {
      paperId: entry.paperId,
      title: entry.paperTitle,
      arxiv: entry.arxiv,
      count: (existing?.count ?? 0) + 1,
    });
  }
  return [...byPaperId.values()];
}

function haystack(entry: ConceptViz): string {
  return [
    entry.concept,
    entry.title,
    entry.paperTitle,
    entry.explanation,
    entry.citation,
    entry.arxiv,
    entry.paperId,
  ]
    .join(" ")
    .toLowerCase();
}

/** Every whitespace-separated query token must appear somewhere in the
 * entry; paperId null means all papers. Registry order is preserved. */
export function filterConcepts(
  registry: readonly ConceptViz[],
  query: string,
  paperId: string | null,
): readonly ConceptViz[] {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token !== "");
  return registry.filter((entry) => {
    if (paperId !== null && entry.paperId !== paperId) return false;
    const text = haystack(entry);
    return tokens.every((token) => text.includes(token));
  });
}
