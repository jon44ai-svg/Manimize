import {
  COLOR_TOKENS,
  PALETTES,
  type ColorToken,
  type ColormapName,
  type PaletteName,
} from "./palettes.js";

/**
 * Color resolution + WCAG contrast math over the palette data in
 * palettes.ts. Renderers only ever see resolved #rrggbb hex.
 */

export {
  COLOR_TOKENS,
  PALETTES,
  PALETTE_NAMES,
  type ColorToken,
  type ColorValue,
  type ColormapName,
  type Palette,
  type PaletteName,
} from "./palettes.js";

export const DEFAULT_PALETTE: PaletteName = "default";

const HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isHexColor(value: string): boolean {
  return HEX_PATTERN.test(value);
}

function isColorToken(value: string): value is ColorToken {
  return COLOR_TOKENS.some((token) => token === value);
}

/** Normalize #rgb/#RRGGBB to lowercase #rrggbb; undefined when not hex. */
export function normalizeHexColor(value: string): string | undefined {
  if (!isHexColor(value)) return undefined;
  const body = value.slice(1).toLowerCase();
  if (body.length === 3) return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`;
  return `#${body}`;
}

/**
 * Resolve a token or hex literal to #rrggbb under a palette. Unknown
 * values (hand-authored frame IR bypassing schema) fall back to the
 * palette foreground instead of throwing inside a renderer.
 */
export function resolveColor(color: string, palette: PaletteName = DEFAULT_PALETTE): string {
  if (isColorToken(color)) return PALETTES[palette].tokens[color];
  return normalizeHexColor(color) ?? PALETTES[palette].foreground;
}

function hexChannels(hex: string): readonly [number, number, number] {
  const normalized = normalizeHexColor(hex);
  if (normalized === undefined) throw new TypeError(`not a hex color: ${hex}`);
  const n = Number.parseInt(normalized.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function channelsToHex(channels: readonly [number, number, number]): string {
  const part = (v: number): string =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(channels[0])}${part(channels[1])}${part(channels[2])}`;
}

/** Sample a colormap ramp at t in [0,1] (clamped); sRGB-space lerp
 *  between the published stops, deterministic. */
export function colormapColor(name: ColormapName, t: number): string {
  const ramp = PALETTES[name].ramp;
  const clamped = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  const scaled = clamped * (ramp.length - 1);
  const index = Math.min(ramp.length - 2, Math.floor(scaled));
  const frac = scaled - index;
  // Every ramp has at least two stops (see PALETTES), so both exist.
  const fromHex = ramp[index];
  const toHex = ramp[index + 1];
  if (fromHex === undefined || toHex === undefined) return PALETTES[name].foreground;
  const from = hexChannels(fromHex);
  const to = hexChannels(toHex);
  return channelsToHex([
    from[0] + (to[0] - from[0]) * frac,
    from[1] + (to[1] - from[1]) * frac,
    from[2] + (to[2] - from[2]) * frac,
  ]);
}

/** WCAG 2.x relative luminance of a hex color, in [0,1]. */
export function relativeLuminance(hex: string): number {
  const linear = hexChannels(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

/** WCAG contrast ratio in [1,21]; order-independent. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}
