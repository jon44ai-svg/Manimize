import { AUTO_FIX_DEFAULTS } from "../config.js";
import { hexColorOf, normalizeToken, paletteTokenOf } from "./color-tokens.js";
import { AUTO_FIX_KINDS, type AutoFix } from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";

/**
 * Wave-4 deterministic pre-repair: 3D node-kind aliases, palette /
 * colormap / colour tokens, and camera3d sanity. Models write
 * "surface", "3d-axes", "sphere", "color-blind" or color:"gold";
 * each unambiguously means one frozen token, so fix it here instead
 * of spending an LLM repair call. Unknown palette/colormap/colour
 * tokens are dropped (palette assignment / defaults take over);
 * anything else is left for validation to report.
 */

const KNOWN_KINDS = new Set(
  "group axes plot vector circle line text tex axes3d surface3d points3d line3d vector3d curve3d solid3d".split(
    " ",
  ),
);

const KIND_ALIASES: Readonly<Record<string, string>> = {
  "3daxes": "axes3d",
  axis3d: "axes3d",
  surface: "surface3d",
  "3dsurface": "surface3d",
  surfaceplot: "surface3d",
  plot3d: "surface3d",
  points: "points3d",
  pointcloud: "points3d",
  scatter: "points3d",
  scatter3d: "points3d",
  "3dline": "line3d",
  polyline3d: "line3d",
  "3dvector": "vector3d",
  arrow3d: "vector3d",
  "3dcurve": "curve3d",
  parametriccurve3d: "curve3d",
  solid: "solid3d",
  mesh3d: "solid3d",
};

/** Shape names models use as node kinds: kind "sphere" = solid3d. */
const SHAPE_KINDS: Readonly<Record<string, string>> = {
  sphere: "sphere",
  box: "box",
  cube: "box",
  cone: "cone",
  cylinder: "cylinder",
};

function fixed(fixes: AutoFix[], path: string, message: string): void {
  fixes.push({ kind: AUTO_FIX_KINDS.tokenFixed, path, message });
}

function fixPaletteField(owner: JsonObject, field: string, path: string, fixes: AutoFix[]): void {
  const raw = owner[field];
  if (raw === undefined) return;
  const token = paletteTokenOf(raw);
  if (token === null) {
    delete owner[field];
    fixed(fixes, path, `dropped unknown ${field} token ${JSON.stringify(raw)}`);
  } else if (token !== raw) {
    owner[field] = token;
    fixed(fixes, path, `aliased ${field} ${JSON.stringify(raw)} to "${token}"`);
  }
}

function fixColorField(owner: JsonObject, field: string, path: string, fixes: AutoFix[]): void {
  const raw = owner[field];
  if (raw === undefined) return;
  const hex = hexColorOf(raw);
  if (hex === null) {
    delete owner[field];
    fixed(fixes, path, `dropped unknown colour token ${JSON.stringify(raw)}`);
  } else if (hex !== raw) {
    owner[field] = hex;
    fixed(fixes, path, `aliased colour ${JSON.stringify(raw)} to "${hex}"`);
  }
}

function fixCamera(scene: JsonObject, fixes: AutoFix[]): void {
  const camera = scene["camera3d"];
  if (camera === undefined) return;
  if (!isObject(camera)) {
    delete scene["camera3d"];
    fixed(fixes, "scene.camera3d", "dropped non-object camera3d");
    return;
  }
  const defaults = AUTO_FIX_DEFAULTS.camera3d;
  for (const field of ["azimuthDeg", "elevationDeg", "distance"] as const) {
    const value = camera[field];
    const invalid =
      typeof value !== "number" || !Number.isFinite(value) || (field === "distance" && value <= 0);
    if (invalid) {
      camera[field] = defaults[field];
      fixed(fixes, `scene.camera3d.${field}`, `filled camera3d.${field} with ${defaults[field]}`);
    }
  }
  const elevation = camera["elevationDeg"];
  if (typeof elevation === "number" && (elevation < -90 || elevation > 90)) {
    camera["elevationDeg"] = Math.min(90, Math.max(-90, elevation));
    fixed(fixes, "scene.camera3d.elevationDeg", "clamped elevationDeg into [-90, 90]");
  }
}

/** Scene-level wave-4 fields: palette, background colour, camera3d. */
export function fixSceneWave4Fields(scene: JsonObject, fixes: AutoFix[]): void {
  fixPaletteField(scene, "palette", "scene.palette", fixes);
  fixColorField(scene, "background", "scene.background", fixes);
  fixCamera(scene, fixes);
}

function fixNodeKind(node: JsonObject, path: string, fixes: AutoFix[]): void {
  if (typeof node["kind"] !== "string") return;
  const token = normalizeToken(node["kind"]);
  const shape = SHAPE_KINDS[token];
  const alias = shape === undefined ? KIND_ALIASES[token] : "solid3d";
  const canonical = alias ?? (KNOWN_KINDS.has(token) ? token : node["kind"]);
  if (canonical !== node["kind"]) {
    node["kind"] = canonical;
    fixes.push({
      kind: AUTO_FIX_KINDS.kindAliased,
      path: `${path}.kind`,
      message: `aliased node kind to "${canonical}"`,
    });
  }
  if (shape !== undefined && node["shape"] === undefined) node["shape"] = shape;
  if (node["kind"] !== "solid3d") return;
  const rawShape = typeof node["shape"] === "string" ? normalizeToken(node["shape"]) : "";
  const canonicalShape = SHAPE_KINDS[rawShape];
  if (canonicalShape === undefined) {
    node["shape"] = "sphere";
    fixed(fixes, `${path}.shape`, 'filled missing/unknown solid3d shape with "sphere"');
  } else if (canonicalShape !== node["shape"]) {
    node["shape"] = canonicalShape;
    fixed(fixes, `${path}.shape`, `aliased solid3d shape to "${canonicalShape}"`);
  }
}

/** Node-level wave-4 fields: kind aliases, color, colormap, shape. */
export function fixNodeWave4Fields(nodes: readonly unknown[], fixes: AutoFix[]): void {
  nodes.forEach((node, index) => {
    if (!isObject(node)) return;
    const path = `scene.nodes[${index}]`;
    fixNodeKind(node, path, fixes);
    fixColorField(node, "color", `${path}.color`, fixes);
    fixPaletteField(node, "colormap", `${path}.colormap`, fixes);
  });
}
