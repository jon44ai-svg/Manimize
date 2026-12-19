import type { Template } from "../types.js";
import { attentionConcepts } from "./attention.js";
import { scalingConcepts } from "./scaling.js";
import { diffusionConcepts } from "./diffusion.js";
import { flashConcepts } from "./flashattention.js";
import { loraConcepts } from "./lora.js";
import { mambaConcepts } from "./mamba.js";
import { deepseekConcepts } from "./deepseek.js";
import { wanConcepts } from "./wan.js";
import { riemannConcepts } from "./riemann.js";
import { qwenConcepts } from "./qwen4.js";

/**
 * Canonical concept-visualization catalog: 100 original interactive
 * scenes, 10 mined concepts from each of the 10 research papers
 * (docs/CONCEPTS-100.md). This module owns the one ConceptViz type;
 * the per-paper modules import it type-only, so there is no runtime
 * cycle. Scenes are original work — no figures or text copied from
 * the papers; `citation` points at the section/page/equation each
 * concept comes from.
 */
export interface ConceptViz {
  /** Unique, URL-safe id; used in the gallery's #/c/<id> deep link. */
  readonly id: string;
  /** Readable paper slug; the gallery's filter key. */
  readonly paperId: string;
  /** Full paper title, for filter options and card metadata. */
  readonly paperTitle: string;
  /** arXiv identifier, e.g. "1706.03762". */
  readonly arxiv: string;
  /** Per-concept scene title. */
  readonly title: string;
  /** The single concept this visualization explains. */
  readonly concept: string;
  /** Plain-language explanation shown beside the scene. */
  readonly explanation: string;
  /** Section/page/equation citation within the paper. */
  readonly citation: string;
  /** Scene template rendered (lazily, only when selected). */
  readonly template: Template;
}

/** All 100 concepts, grouped by paper in catalog order (10 each). */
export const allConcepts: readonly ConceptViz[] = [
  ...attentionConcepts,
  ...scalingConcepts,
  ...diffusionConcepts,
  ...flashConcepts,
  ...loraConcepts,
  ...mambaConcepts,
  ...deepseekConcepts,
  ...wanConcepts,
  ...riemannConcepts,
  ...qwenConcepts,
];
