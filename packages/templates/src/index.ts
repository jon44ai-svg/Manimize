import type { Template } from "./types.js";
import { binarySearch } from "./templates/binary-search.js";
import { derivativeTangent } from "./templates/derivative-tangent.js";
import { functionPlot } from "./templates/function-plot.js";
import { integralArea } from "./templates/integral-area.js";
import { matrixTransform3d } from "./templates/matrix-transform-3d.js";
import { pendulum } from "./templates/pendulum.js";
import { projectile } from "./templates/projectile.js";
import { sortingBars } from "./templates/sorting-bars.js";
import { vectorField } from "./templates/vector-field.js";
import { waveInterference } from "./templates/wave-interference.js";
import { paperTemplates } from "./papers.js";

export * from "./types.js";
export * from "./papers.js";
export * from "./math.js";
export { COLORS, BG } from "./shared.js";
export {
  binarySearch,
  derivativeTangent,
  functionPlot,
  integralArea,
  matrixTransform3d,
  pendulum,
  projectile,
  sortingBars,
  vectorField,
  waveInterference,
};

/** Registry — the LLM-facing catalog. Order is presentation order. */
export const templates: readonly Template[] = [
  functionPlot,
  derivativeTangent,
  integralArea,
  vectorField,
  pendulum,
  projectile,
  waveInterference,
  sortingBars,
  binarySearch,
  matrixTransform3d,
  ...paperTemplates,
];

export const templateIds: readonly string[] = templates.map((t) => t.id);

const byId = new Map(templates.map((t) => [t.id, t]));

export function getTemplate(id: string): Template {
  const t = byId.get(id);
  if (!t) throw new Error(`unknown template: ${id}`);
  return t;
}

export function findTemplate(id: string): Template | undefined {
  return byId.get(id);
}
