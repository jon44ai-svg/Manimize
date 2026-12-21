/**
 * Targeted repair hints for wave-4 vocabulary: when validation issues
 * mention 3D kinds, colour tokens, camera or narration, restate the
 * exact frozen tokens so the repair turn fixes the token instead of
 * degrading a 3D scene to 2D or dropping narration.
 */

const HINTS: readonly (readonly [readonly string[], string])[] = [
  [
    ["3d", "surface", "solid", "kind"],
    "Hint: 3D node kinds are exactly axes3d, surface3d, points3d, line3d, vector3d, curve3d, solid3d; solid3d shape is sphere|box|cone|cylinder; surface3d is z = f(x,y) with expression, xDomain, yDomain.",
  ],
  [
    ["palette", "colormap", "color", "colour"],
    'Hint: palette/colormap must be one of default|viridis|plasma|colorblind|mono; a node color is "#rrggbb".',
  ],
  [
    ["camera"],
    "Hint: camera3d is {azimuthDeg, elevationDeg, distance} with numeric values (elevationDeg within [-90, 90], distance > 0).",
  ],
  [
    ["narration"],
    "Hint: narration is an optional plain-text spoken script on text blocks and add-text/edit-text ops (no markdown/LaTeX, numbers spelled out).",
  ],
];

/** Hint lines for the given issues; empty when none match. */
export function repairHints(
  issues: readonly { readonly path: string; readonly message: string }[],
): readonly string[] {
  const haystack = issues.map((entry) => `${entry.path} ${entry.message}`.toLowerCase()).join("\n");
  return HINTS.filter(([markers]) => markers.some((marker) => haystack.includes(marker))).map(
    ([, hint]) => hint,
  );
}
