/**
 * Palette data (wave 4): named palettes, per-node color tokens and
 * sequential colormaps. Pure data, no DOM — the authoring schema
 * validates names against these lists, the adapter resolves tokens to hex,
 * and renderers only ever see hex. See docs/3D-COLOR.md for the contract.
 *
 * A palette is categorical tokens (primary/secondary/accent/danger/muted/
 * foreground) plus a sequential ramp reused as the colormap of the same
 * name. `background`/`foreground` are the tested text pair: palette does
 * NOT rewrite scene.background (explicitness + hash stability), authors
 * set background to palette.background to get the tested pairing.
 */

export const PALETTE_NAMES = ["default", "viridis", "plasma", "colorblind", "mono"] as const;
export type PaletteName = (typeof PALETTE_NAMES)[number];

/** Colormaps share the palette namespace: one name picks both. */
export type ColormapName = PaletteName;

export const COLOR_TOKENS = [
  "primary",
  "secondary",
  "accent",
  "danger",
  "muted",
  "foreground",
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

/** A node color: a palette token, or a literal hex (#rgb / #rrggbb). */
export type ColorValue = ColorToken | (string & {});

export interface Palette {
  readonly background: string;
  readonly foreground: string;
  readonly tokens: Readonly<Record<ColorToken, string>>;
  /** Sequential ramp, low → high, luminance-monotonic (tested). */
  readonly ramp: readonly string[];
}

const DARK_BG = "#0f1115";
const FG = "#e8eaf0";
const MUTED = "#9aa3b2";
const DANGER = "#fc6255";

export const PALETTES: Readonly<Record<PaletteName, Palette>> = {
  // Manim-ish stage colors (templates' COLORS), blue→green→yellow ramp.
  default: {
    background: DARK_BG,
    foreground: FG,
    tokens: {
      primary: "#58c4dd",
      secondary: "#83c167",
      accent: "#ffff00",
      danger: DANGER,
      muted: MUTED,
      foreground: FG,
    },
    ramp: ["#1b3a6b", "#3a86c8", "#83c167", "#ffff00"],
  },
  // Matplotlib viridis stops; categorical picks are the bright stops so
  // every token clears 3:1 on the dark stage (tested).
  viridis: {
    background: DARK_BG,
    foreground: FG,
    tokens: {
      primary: "#21918c",
      secondary: "#5ec962",
      accent: "#fde725",
      danger: DANGER,
      muted: MUTED,
      foreground: FG,
    },
    ramp: ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"],
  },
  plasma: {
    background: DARK_BG,
    foreground: FG,
    tokens: {
      primary: "#cc4778",
      secondary: "#f89540",
      accent: "#f0f921",
      danger: DANGER,
      muted: MUTED,
      foreground: FG,
    },
    ramp: ["#0d0887", "#7e03a8", "#cc4778", "#f89540", "#f0f921"],
  },
  // Okabe–Ito hues brightened for the dark stage; blue/orange/green stay
  // separable under deuteranopia/protanopia. Danger is pink-purple, not
  // vermillion, so it cannot merge with the orange secondary. Ramp is
  // cividis-like (blue→gray→yellow), the colorblind-safe sequential map.
  colorblind: {
    background: DARK_BG,
    foreground: FG,
    tokens: {
      primary: "#56b4e9",
      secondary: "#e69f00",
      accent: "#00c08a",
      danger: "#cc79a7",
      muted: MUTED,
      foreground: FG,
    },
    ramp: ["#00224e", "#575c6d", "#a69c75", "#fee838"],
  },
  // Grayscale only: meaning must ride on labels/shape, not hue.
  mono: {
    background: "#101010",
    foreground: "#f5f5f5",
    tokens: {
      primary: "#f5f5f5",
      secondary: "#c9c9c9",
      accent: "#a3a3a3",
      danger: "#ffffff",
      muted: "#8f8f8f",
      foreground: "#f5f5f5",
    },
    ramp: ["#262626", "#737373", "#bdbdbd", "#f5f5f5"],
  },
};
