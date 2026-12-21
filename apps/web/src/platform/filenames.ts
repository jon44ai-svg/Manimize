/**
 * Dated export filenames: `<title-slug>-YYYY-MM-DD.<ext>` for every
 * user-facing download (logs, project, artifact, narration), so repeat
 * exports never collide silently in Downloads. Media exports build the
 * same shape inside the encoder (`export/manifest.ts`, kept platform-
 * free for encoder purity); the slug rules match on purpose.
 */

const MAX_SLUG_LENGTH = 60;
const FALLBACK_SLUG = "manimize-export";

/** Filesystem-safe slug from a title; never empty. */
export function slugifyTitle(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
  return slug.length > 0 ? slug : FALLBACK_SLUG;
}

/** Local calendar date as YYYY-MM-DD (the day the user sees). */
export function isoDateOf(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * `extension` may be compound ("manimize.json") and is used verbatim
 * after the date: datedExportFilename("My Scene", "manimize.json", d)
 * is "my-scene-2026-12-21.manimize.json".
 */
export function datedExportFilename(title: string, extension: string, date: Date): string {
  return `${slugifyTitle(title)}-${isoDateOf(date)}.${extension}`;
}
