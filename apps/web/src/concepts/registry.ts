import { allConcepts, type ConceptViz } from "@manimize/templates/concepts";

/**
 * Concept visualization registry — the seam between the /concepts
 * gallery UI and the concept catalog. Wired 2026-12-19 to the real
 * 100-concept catalog (10 mined concepts × 10 papers) from
 * packages/templates/src/concepts/index.ts, replacing the paper-POC
 * stub. The UI depends only on ConceptViz, so the swap touched this
 * file alone. Imported via the /concepts subpath (not the templates
 * barrel) so the 100-scene catalog stays in the lazy /concepts chunk
 * instead of the entry bundle.
 */
export type { ConceptViz };

export const conceptRegistry: readonly ConceptViz[] = allConcepts;
