import { parseScene, type Scene } from "@manimize/ir";

/**
 * Template library (stub for M0; M1 adds axes/plot/vector/pendulum/orbit/…).
 * Templates constrain the LLM to a known, golden-tested vocabulary: each one
 * is a typed factory producing a valid Scene, never free-form code.
 */
export interface TemplateDefinition {
  id: string;
  title: string;
  description: string;
  create(): Scene;
}

export const blankTemplate: TemplateDefinition = {
  id: "blank",
  title: "Blank scene",
  description: "Axes and a unit circle with a radius slider. Placeholder for M1 templates.",
  create(): Scene {
    return parseScene({
      version: 1,
      id: "blank",
      title: "Blank scene",
      size: { width: 1920, height: 1080 },
      parameters: [
        {
          id: "radius",
          label: "Radius",
          kind: "number",
          min: 0.1,
          max: 3,
          step: 0.05,
          default: 1,
        },
      ],
      timeline: { duration: 4, tracks: [] },
      nodes: [
        { kind: "axes", id: "axes", xRange: [-4, 4], yRange: [-2.25, 2.25] },
        { kind: "circle", id: "circle", radius: { param: "radius" } },
      ],
    });
  },
};

export const templates: readonly TemplateDefinition[] = [blankTemplate];

export function listTemplates(): readonly TemplateDefinition[] {
  return templates;
}

export function getTemplate(id: string): TemplateDefinition | undefined {
  return templates.find((t) => t.id === id);
}
