/**
 * Frozen wave-4 colour vocabulary: scene palette / surface colormap
 * tokens and per-node colour tokens. Shared by deterministic
 * pre-repair (auto-fix-3d.ts) so aliases resolve in exactly one place.
 */

export const PALETTE_TOKENS = ["default", "viridis", "plasma", "colorblind", "mono"] as const;
export type PaletteToken = (typeof PALETTE_TOKENS)[number];

/** Lowercase with separators removed: "color-blind" and "colorBlind" agree. */
export function normalizeToken(token: string): string {
  return token.toLowerCase().replace(/[-_\s]/g, "");
}

const PALETTE_ALIASES: Readonly<Record<string, PaletteToken>> = {
  standard: "default",
  normal: "default",
  colourblind: "colorblind",
  colorblindsafe: "colorblind",
  cb: "colorblind",
  monochrome: "mono",
  grayscale: "mono",
  greyscale: "mono",
  grey: "mono",
  gray: "mono",
};

/** Canonical palette token for a raw value, or null when unknown. */
export function paletteTokenOf(value: unknown): PaletteToken | null {
  if (typeof value !== "string") return null;
  const token = normalizeToken(value);
  const canonical = PALETTE_TOKENS.find((entry) => entry === token);
  return canonical ?? PALETTE_ALIASES[token] ?? null;
}

/** Bright-on-dark hex for the colour names models actually emit. */
const NAMED_COLORS: Readonly<Record<string, string>> = {
  red: "#ff5252",
  green: "#69f0ae",
  blue: "#448aff",
  yellow: "#ffd740",
  orange: "#ffab40",
  purple: "#b388ff",
  pink: "#ff80ab",
  white: "#ffffff",
  black: "#000000",
  grey: "#9e9e9e",
  gray: "#9e9e9e",
  gold: "#ffd700",
  cyan: "#18ffff",
  magenta: "#ff4081",
  teal: "#64ffda",
  lime: "#b2ff59",
  brown: "#a1887f",
  navy: "#304ffe",
};

/** "#rrggbb" for a hex/named colour token, or null when unknown. */
export function hexColorOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim().toLowerCase();
  const named = NAMED_COLORS[token];
  if (named !== undefined) return named;
  const hex = token.startsWith("#") ? token.slice(1) : token;
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((digit) => digit + digit).join("")}`;
  return null;
}
