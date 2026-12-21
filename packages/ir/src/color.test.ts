import { describe, expect, it } from "vitest";
import {
  COLOR_TOKENS,
  PALETTES,
  PALETTE_NAMES,
  colormapColor,
  contrastRatio,
  isHexColor,
  normalizeHexColor,
  relativeLuminance,
  resolveColor,
} from "./color.js";

describe("palettes", () => {
  it("every palette foreground/background text pair clears WCAG AA (4.5:1)", () => {
    for (const name of PALETTE_NAMES) {
      const palette = PALETTES[name];
      expect(contrastRatio(palette.foreground, palette.background)).toBeGreaterThanOrEqual(4.5);
      expect(palette.tokens.foreground).toBe(palette.foreground);
    }
  });

  it("every categorical token clears 3:1 (WCAG non-text) on its background", () => {
    for (const name of PALETTE_NAMES) {
      const palette = PALETTES[name];
      for (const token of COLOR_TOKENS) {
        expect(
          contrastRatio(palette.tokens[token], palette.background),
          `${name}.${token}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("colormap ramps are luminance-monotonic low to high", () => {
    for (const name of PALETTE_NAMES) {
      const ramp = PALETTES[name].ramp;
      for (let i = 1; i < ramp.length; i += 1) {
        const prev = ramp[i - 1];
        const next = ramp[i];
        if (prev === undefined || next === undefined) throw new Error("ramp hole");
        expect(relativeLuminance(next), `${name} stop ${i}`).toBeGreaterThan(
          relativeLuminance(prev),
        );
      }
      // Sampled midpoint luminance sits between the endpoints.
      const mid = relativeLuminance(colormapColor(name, 0.5));
      expect(mid).toBeGreaterThan(relativeLuminance(colormapColor(name, 0)));
      expect(mid).toBeLessThan(relativeLuminance(colormapColor(name, 1)));
    }
  });
});

describe("resolveColor / colormapColor", () => {
  it("resolves tokens per palette and normalizes hex literals", () => {
    expect(resolveColor("primary")).toBe(PALETTES.default.tokens.primary);
    expect(resolveColor("primary", "colorblind")).toBe("#56b4e9");
    expect(resolveColor("#ABC")).toBe("#aabbcc");
    expect(resolveColor("#58C4DD")).toBe("#58c4dd");
    expect(resolveColor("not-a-color")).toBe(PALETTES.default.foreground);
    expect(resolveColor("not-a-color", "mono")).toBe("#f5f5f5");
  });

  it("colormap endpoints are the ramp ends; t clamps; deterministic", () => {
    expect(colormapColor("viridis", 0)).toBe("#440154");
    expect(colormapColor("viridis", 1)).toBe("#fde725");
    expect(colormapColor("viridis", -3)).toBe("#440154");
    expect(colormapColor("viridis", 99)).toBe("#fde725");
    expect(colormapColor("plasma", 0.37)).toBe(colormapColor("plasma", 0.37));
    expect(isHexColor(colormapColor("colorblind", 0.5))).toBe(true);
  });

  it("contrastRatio is order-independent with known anchors", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#123456", "#123456")).toBeCloseTo(1, 10);
    expect(normalizeHexColor("red")).toBeUndefined();
    expect(() => contrastRatio("red", "#000000")).toThrow(TypeError);
  });
});
