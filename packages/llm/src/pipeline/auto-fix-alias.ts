import { AUTO_FIX_DEFAULTS } from "../config.js";

/**
 * Obvious node/parameter id alias resolution for deterministic pre-repair:
 * a reference like "tex-label", "Label" or "my_label" retargets to the
 * one declared id it unambiguously means ("label", "my-label"). Anything
 * ambiguous resolves to null — the caller drops or declares instead of
 * guessing, and the LLM repair loop only sees genuinely unclear cases.
 */

const KIND_PREFIXES = ["tex", "text", "label", "node", "id", "group", "plot", "axes"];
const KIND_SUFFIXES = ["tex", "text", "label", "node"];

/** Lowercase, separators removed: "My_Label" and "my-label" agree. */
export function normalizeId(id: string): string {
  return id.toLowerCase().replace(/[-_.]/g, "");
}

/** Normalized id with one kind prefix/suffix stripped: tex-label -> label. */
function strippedId(id: string): string {
  const parts = id
    .toLowerCase()
    .split(/[-_.]/)
    .filter((part) => part !== "");
  if (parts.length > 1 && KIND_PREFIXES.includes(parts[0] ?? "")) parts.shift();
  if (parts.length > 1 && KIND_SUFFIXES.includes(parts[parts.length - 1] ?? "")) parts.pop();
  return parts.join("");
}

function unique(matches: readonly string[]): string | null {
  const distinct = [...new Set(matches)];
  return distinct.length === 1 ? (distinct[0] ?? null) : null;
}

/**
 * The declared id `target` unambiguously aliases, or null. Tiers, each
 * requiring exactly one match: case/separator-insensitive equality,
 * kind-prefix/suffix-stripped equality, then unique prefix (either
 * direction) for ids long enough that a prefix is meaningful.
 */
export function resolveIdAlias(target: string, declaredIds: readonly string[]): string | null {
  if (declaredIds.includes(target)) return target;
  const normalized = normalizeId(target);
  const exact = unique(declaredIds.filter((id) => normalizeId(id) === normalized));
  if (exact !== null) return exact;
  const stripped = strippedId(target);
  const byStripped = unique(
    declaredIds.filter((id) => strippedId(id) === stripped || normalizeId(id) === stripped),
  );
  if (byStripped !== null) return byStripped;
  if (normalized.length < AUTO_FIX_DEFAULTS.minPrefixAliasLength) return null;
  return unique(
    declaredIds.filter((id) => {
      const candidate = normalizeId(id);
      return candidate.startsWith(normalized) || normalized.startsWith(candidate);
    }),
  );
}
