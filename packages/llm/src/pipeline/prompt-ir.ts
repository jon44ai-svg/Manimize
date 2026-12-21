import { GENERATION_LIMITS } from "../config.js";

/** IR schema summary embedded in the system prompt; keep in sync with ir schema.ts. */

const L = GENERATION_LIMITS;

export function irSchemaSummary(): string {
  return [
    "Scene IR v1 (JSON): {version:1, id, title, size:{width,height}, background, palette?, camera3d?, parameters, timeline, nodes}.",
    'Optional with defaults: seed=0, fps=60, background="#000000", parameters=[], nodes=[]. Put nodes LAST.',
    'palette: "default"|"viridis"|"plasma"|"colorblind"|"mono" — colour scheme for nodes without explicit color; omit = default.',
    "camera3d: {azimuthDeg, elevationDeg, distance} — 3D viewpoint; omit for 2D.",
    "Ids: [A-Za-z0-9][A-Za-z0-9._-]*, unique across parameters, nodes and tracks.",
    'parameters: [{id, label, kind:"number", min, max, step?, default, unit?}] — rendered as sliders.',
    'A numeric slot is a number or {param:"<parameter id>"} referencing a declared parameter.',
    "timeline: {duration (seconds), tempo? (0.25-2 playback speed, default 1), tracks:[{id, targetId (node id), property, keyframes:[{time, value, easing?}]}]}. Dynamic movement times: vary each track duration by importance (hero motion 1.5-3s, accents 0.3-0.8s), stagger delays 0.1-0.4s between elements, easing per motion (easeOut entrances, easeInOut sweeps, linear rotation); never give every track the same length.",
    'property is e.g. "opacity" or "transform.position.x"; easing: linear|easeIn|easeOut|easeInOut|smoothstep|step.',
    'Every node: {id, kind, name?, color? "#rrggbb" (overrides palette), transform?:{position:[x,y,z], rotation, scale}, style?:{stroke, fill, opacity, lineWidth}, visible?}.',
    "Node kinds and their extra fields:",
    "- group: childIds [node ids]",
    "- axes: xRange [min,max], yRange, zRange?, xLabel?, yLabel?",
    "- plot: expression (in x and parameter ids), domain [min,max], samples? (default 256)",
    "- vector: from? [x,y,z], to [x,y,z], label?",
    "- circle: center? [x,y,z], radius (numeric slot)",
    "- line: points [[x,y,z], ...] (at least 2)",
    "- text: content, fontSize? (numeric slot, default 0.5)",
    "- tex: latex, fontSize? (numeric slot, default 0.5)",
    "- axes3d: xRange, yRange, zRange, xLabel?, yLabel?, zLabel?",
    "- surface3d: expression in x, y, parameter ids (z = f(x,y)), xDomain, yDomain, samples? (per axis, default 48), colormap? (palette name; colour encodes height)",
    "- points3d: points [[x,y,z], ...], radius? (numeric slot)",
    "- line3d: points [[x,y,z], ...] (at least 2)",
    "- vector3d: from? [x,y,z], to [x,y,z], label?",
    "- curve3d: xExpression, yExpression, zExpression (in t and parameter ids), domain [tMin,tMax], samples?",
    '- solid3d: shape "sphere"|"box"|"cone"|"cylinder", center? [x,y,z], radius? (sphere/cone/cylinder), height? (cone/cylinder), size? [x,y,z] (box)',
    "Expressions: x (plot), x and y (surface3d), t (curve3d), parameter ids, pi, e, + - * / ^ **, parentheses, sin cos tan exp log sqrt abs min max pow. No other identifiers, no statements.",
    `Caps: at most ${L.maxNodes} nodes, ${L.maxTracks} tracks, ${L.maxParameters} parameters, ${L.maxKeyframesPerTrack} keyframes per track, duration at most ${L.maxDurationSeconds}s, plot samples at most ${L.maxPlotSamples}, expression at most ${L.maxExpressionLength} chars.`,
  ].join("\n");
}
