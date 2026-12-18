// Frame IR types live in @manimize/ir/frame (the canonical IR package);
// this package exports only the renderer port, adapters and helpers.
export * from "./math.js";
export * from "./port.js";
export * from "./clock.js";
export * from "./fps.js";
export * from "./cache.js";
export * from "./canvas2d.js";
export * from "./tex.js";
// NOTE: ./three.js is deliberately NOT re-exported here so 2D-only
// consumers don't pull three.js into their bundle. Import it via
// "@manimize/renderer/three" (see the exports map in package.json).
