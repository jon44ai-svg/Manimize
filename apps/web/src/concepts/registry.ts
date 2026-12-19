import { paperEntries, type Template } from "@manimize/templates";

/**
 * Concept visualization registry — the seam between the /concepts
 * gallery UI and the concept catalog.
 *
 * STUB (2026-12-19): the 100 concept visualizations are being built in
 * parallel streams; the coordinator wires the real registry from
 * packages/templates/src/concepts/index.ts by replacing the
 * `conceptRegistry` source below. The UI depends only on ConceptViz,
 * so the swap touches this file alone. Until then each existing paper
 * POC contributes one entry per concept it lists, all rendering that
 * paper's template, so the gallery works standalone.
 */
export interface ConceptViz {
  /** Unique, URL-safe id; used in the #/c/<id> deep link. */
  readonly id: string;
  /** Paper this concept belongs to; the gallery's filter key. */
  readonly paperId: string;
  /** arXiv identifier, e.g. "1706.03762". */
  readonly arxiv: string;
  /** Paper title. */
  readonly title: string;
  /** The single concept this visualization explains. */
  readonly concept: string;
  /** Plain-language explanation shown beside the scene. */
  readonly explanation: string;
  /** Full citation line shown beside the scene. */
  readonly citation: string;
  /** Scene template rendered (lazily, only when selected). */
  readonly template: Template;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const conceptRegistry: readonly ConceptViz[] = paperEntries.flatMap((entry) =>
  entry.concepts.map((concept) => ({
    id: `${entry.template.id}--${slugify(concept)}`,
    paperId: entry.template.id,
    arxiv: entry.arxivId,
    title: entry.paperTitle,
    concept,
    explanation: entry.template.description,
    citation: `${entry.authors} (${entry.year}). "${entry.paperTitle}." arXiv:${entry.arxivId}.`,
    template: entry.template,
  })),
);
