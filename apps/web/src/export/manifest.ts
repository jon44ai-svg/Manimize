import { EXPORT_CONFIG } from "./config";
import type { ExportFrameSource, ExportManifest, ExportSettings } from "./types";
import type { ResolvedExportPlan } from "./validate";

const MAX_SLUG_LENGTH = 60;

/** Filesystem-safe slug from a scene title; never empty. */
function slugifyTitle(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
  return slug.length > 0 ? slug : "manimize-scene";
}

/**
 * `<title-slug>-YYYY-MM-DD.<format>`; the date is the UTC date part of
 * the manifest timestamp so filename and manifest always agree.
 */
export function exportFilename(
  title: string,
  format: ExportSettings["format"],
  exportedAtIso: string,
): string {
  return `${slugifyTitle(title)}-${exportedAtIso.slice(0, 10)}.${format}`;
}

/**
 * Build the reproducibility manifest. Pure given `exportedAtIso`: same
 * source/settings/plan/timestamp in, identical manifest out. Fields come
 * only from the source and settings — there is no path for credentials,
 * storage or provider data to enter (asserted in export.test.ts).
 */
export function buildManifest(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  exportedAtIso: string,
): ExportManifest {
  return {
    app: "manimize",
    manifestVersion: 1,
    title: source.title,
    sceneHash: source.sceneHash,
    rendererVersion: EXPORT_CONFIG.rendererVersion,
    seed: source.seed,
    fonts: EXPORT_CONFIG.fonts,
    format: settings.format,
    width: plan.width,
    height: plan.height,
    fps: plan.fps,
    // For a PNG still the caller collapses trim to the sampled instant.
    trimStartSeconds: settings.trimStartSeconds,
    trimEndSeconds: settings.trimEndSeconds,
    frameCount: plan.frameCount,
    exportedAtIso,
  };
}

export function manifestToBlob(manifest: ExportManifest): Blob {
  return new Blob([`${JSON.stringify(manifest, null, 2)}\n`], { type: "application/json" });
}
