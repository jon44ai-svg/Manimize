import type { ParamDef, ParamValues, SceneIR } from "@manimize/ir/frame";
import { clamp } from "@manimize/renderer";

/**
 * Template contract — the closed, typed vocabulary the LLM composes from
 * (docs/PLAN.md, OPTIMIZATION.md §1). A template is a pure function
 * (params, t) → SceneIR: deterministic, no DOM, no code evaluation.
 * Same params + t + seed ⇒ identical IR ⇒ reproducible artifact.
 */
export interface Template {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** Slider declarations; also embedded in every produced scene. */
  readonly params: readonly ParamDef[];
  readonly duration: number;
  readonly loop: boolean;
  /** KaTeX label strings for the current params (UI / overlay / export). */
  texLabels(params: ParamValues): readonly string[];
  /** Build the scene at time t (seconds, 0..duration). Params are
   *  resolved (defaults filled, values clamped) before use. */
  createScene(params: ParamValues, t: number): SceneIR;
}

/** Fill defaults, clamp to [min,max], ignore unknown keys. This is the
 *  boundary where untrusted LLM/slider values become safe numbers. */
export function resolveParams(
  defs: readonly ParamDef[],
  input: ParamValues,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of defs) {
    const raw = input[d.key];
    out[d.key] = clamp(
      typeof raw === "number" && Number.isFinite(raw) ? raw : d.default,
      d.min,
      d.max,
    );
  }
  return out;
}

export function defaultParams(defs: readonly ParamDef[]): Record<string, number> {
  return resolveParams(defs, {});
}

interface TemplateSpec {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly params: readonly ParamDef[];
  readonly duration: number;
  readonly loop?: boolean;
  readonly texLabels: (p: Record<string, number>) => readonly string[];
  readonly build: (p: Record<string, number>, t: number) => SceneIR;
}

/** Factory that wires param resolution + timeline clamping around a
 *  template's pure builder, so each template file stays declarative. */
export function defineTemplate(spec: TemplateSpec): Template {
  return {
    id: spec.id,
    title: spec.title,
    description: spec.description,
    params: spec.params,
    duration: spec.duration,
    loop: spec.loop ?? true,
    texLabels: (params) => spec.texLabels(resolveParams(spec.params, params)),
    createScene: (params, t) =>
      spec.build(
        resolveParams(spec.params, params),
        clamp(Number.isFinite(t) ? t : 0, 0, spec.duration),
      ),
  };
}

/** Convenience accessor: resolved params always contain every key. */
export const num = (p: Record<string, number>, key: string): number => p[key] ?? 0;
