import type { SceneIR, SceneNode } from "@manimize/ir/frame";

/**
 * Dirty-layer / cache basics (OPTIMIZATION.md §3–4).
 *
 * Static nodes are hashed (stable stringify → FNV-1a). If the hash and the
 * surface size are unchanged, the cached offscreen layer is composited
 * instead of redrawn — a slider that only moves dynamic nodes then costs
 * one drawImage + the dynamic nodes, not a full repaint.
 */

/** JSON.stringify with sorted object keys (arrays keep order). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "undefined";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

/** FNV-1a 32-bit, hex. Content identity, not cryptography. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const hashNode = (node: SceneNode): string => hashString(stableStringify(node));

export const staticNodesOf = (scene: SceneIR): readonly SceneNode[] =>
  scene.nodes.filter((n) => n.layer === "static" && n.visible !== false);

export const dynamicNodesOf = (scene: SceneIR): readonly SceneNode[] =>
  scene.nodes.filter((n) => n.layer !== "static" && n.visible !== false);

/** Cache key for a scene's static layer at a given surface size. Includes
 *  background + bounds because both are baked into the layer. */
export function staticLayerKey(scene: SceneIR, width: number, height: number, dpr: number): string {
  return hashString(
    stableStringify({
      bg: scene.background ?? null,
      bounds: scene.bounds,
      w: width,
      h: height,
      dpr,
      nodes: staticNodesOf(scene),
    }),
  );
}

/** Tiny LRU for derived assets (KaTeX HTML, tessellation, …). */
export class LruCache<K, V> {
  readonly #map = new Map<K, V>();
  readonly #capacity: number;
  #hits = 0;
  #misses = 0;

  constructor(capacity = 256) {
    this.#capacity = Math.max(1, Math.floor(capacity));
  }

  get(key: K): V | undefined {
    const v = this.#map.get(key);
    if (v === undefined) {
      this.#misses++;
      return undefined;
    }
    this.#hits++;
    this.#map.delete(key);
    this.#map.set(key, v); // refresh recency
    return v;
  }

  set(key: K, value: V): void {
    this.#map.delete(key);
    this.#map.set(key, value);
    while (this.#map.size > this.#capacity) {
      const oldest = this.#map.keys().next().value;
      if (oldest === undefined) break;
      this.#map.delete(oldest);
    }
  }

  getOrCompute(key: K, compute: () => V): V {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const v = compute();
    this.set(key, v);
    return v;
  }

  get size(): number {
    return this.#map.size;
  }
  get hits(): number {
    return this.#hits;
  }
  get misses(): number {
    return this.#misses;
  }
  clear(): void {
    this.#map.clear();
  }
}
