import * as THREE from "three";
import { FpsMeter } from "./fps.js";
import type { ParamValues, SceneIR, Vec3 } from "@manimize/ir/frame";
import { applyMat3, clamp, interpolateFromIdentity } from "./math.js";
import type { RenderStats, RendererPort } from "./port.js";

/**
 * Three.js adapter for 3D nodes (grid3d / cube3d / vector3d).
 * WebGL2 is the baseline (docs/OPTIMIZATION.md §5); WebGPU is an optional
 * enhancement attempted only when `preferWebGPU` is set and `navigator.gpu`
 * exists, with silent fallback to WebGL2. 2D nodes are ignored here — the
 * shell composites Canvas2D + Three, or picks one adapter via sceneNeeds3d.
 *
 * Orbit is hand-rolled spherical camera (drag = orbit, wheel = zoom) to
 * avoid an examples/jsm import path dependency in the prototype.
 */

export interface OrbitState {
  theta: number; // azimuth, rad
  phi: number; // polar from +Y, rad, clamped away from poles
  radius: number;
  target: Vec3;
}

export const defaultOrbit = (): OrbitState => ({
  theta: 0.7,
  phi: 1.05,
  radius: 9,
  target: [0, 0, 0],
});

export function orbitCameraPosition(o: OrbitState): Vec3 {
  const phi = clamp(o.phi, 0.05, Math.PI - 0.05);
  return [
    o.target[0] + o.radius * Math.sin(phi) * Math.sin(o.theta),
    o.target[1] + o.radius * Math.cos(phi),
    o.target[2] + o.radius * Math.sin(phi) * Math.cos(o.theta),
  ];
}

export interface ThreeOptions {
  readonly preferWebGPU?: boolean;
  readonly now?: () => number;
}

interface MinimalRenderer {
  domElement: HTMLCanvasElement;
  setSize(w: number, h: number, updateStyle?: boolean): void;
  setPixelRatio(ratio: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
  setClearColor?(color: THREE.ColorRepresentation): void;
}

const CUBE_VERTICES: readonly Vec3[] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];
const CUBE_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

export class ThreeRenderer implements RendererPort {
  readonly kind = "three" as const;
  readonly orbit: OrbitState = defaultOrbit();
  readonly #preferWebGPU: boolean;
  readonly #now: () => number;
  readonly #fps = new FpsMeter();
  #renderer: MinimalRenderer | null = null;
  #backend = "webgl2";
  #scene3d = new THREE.Scene();
  #camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
  #cssW = 800;
  #cssH = 450;
  #dpr = 1;
  #frames = 0;
  #detachOrbit: (() => void) | null = null;

  constructor(options: ThreeOptions = {}) {
    this.#preferWebGPU = options.preferWebGPU ?? false;
    this.#now = options.now ?? (() => performance.now());
  }

  mount(canvas: HTMLCanvasElement): void {
    this.#renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
    }) as unknown as MinimalRenderer;
    this.#applySize();
    this.#attachOrbit(canvas);
    if (this.#preferWebGPU) void this.#tryWebGPU(canvas);
  }

  /** Optional WebGPU upgrade path. Any failure keeps the WebGL2 renderer. */
  async #tryWebGPU(canvas: HTMLCanvasElement): Promise<void> {
    try {
      const gpu = (globalThis.navigator as { gpu?: unknown } | undefined)?.gpu;
      if (!gpu) return;
      const specifier = "three/webgpu";
      const mod = (await import(/* @vite-ignore */ specifier)) as {
        WebGPURenderer?: new (opts: {
          canvas: HTMLCanvasElement;
          antialias: boolean;
        }) => MinimalRenderer & { init(): Promise<void> };
      };
      if (!mod.WebGPURenderer) return;
      const renderer = new mod.WebGPURenderer({ canvas, antialias: true });
      await renderer.init();
      this.#renderer?.dispose();
      this.#renderer = renderer;
      this.#backend = "webgpu";
      this.#applySize();
    } catch {
      // Baseline stays WebGL2 — by design, never a hard failure.
    }
  }

  setScene(scene: SceneIR): void {
    this.#disposeSceneObjects();
    this.#scene3d = new THREE.Scene();
    this.#scene3d.background = new THREE.Color(scene.background ?? "#0f1115");
    for (const node of scene.nodes) {
      if (node.visible === false) continue;
      if (node.kind === "grid3d") {
        const grid = new THREE.GridHelper(node.size ?? 8, node.divisions ?? 8, 0x3a4152, 0x232833);
        this.#scene3d.add(grid);
        this.#scene3d.add(new THREE.AxesHelper(2.5));
      } else if (node.kind === "cube3d") {
        const m = interpolateFromIdentity(node.matrix, node.progress ?? 1);
        const verts = CUBE_VERTICES.map((v) => applyMat3(m, v));
        const positions: number[] = [];
        for (const [a, b] of CUBE_EDGES) {
          const va = verts[a];
          const vb = verts[b];
          if (va && vb) positions.push(...va, ...vb);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        const lines = new THREE.LineSegments(
          geo,
          new THREE.LineBasicMaterial({
            color: node.style?.stroke ?? "#e8eaf0",
            transparent: true,
            opacity: node.style?.opacity ?? 1,
          }),
        );
        this.#scene3d.add(lines);
        // Transformed basis vectors î, ĵ, k̂ as columns of the matrix.
        const basisColors = [0xff6b6b, 0x7ee787, 0x58c4dd];
        for (let i = 0; i < 3; i++) {
          const col: Vec3 = [m[i] ?? 0, m[3 + i] ?? 0, m[6 + i] ?? 0];
          this.#addArrow([0, 0, 0], col, basisColors[i] ?? 0xffffff);
        }
      } else if (node.kind === "vector3d") {
        this.#addArrow(
          node.from,
          node.to,
          new THREE.Color(node.style?.stroke ?? "#58c4dd").getHex(),
        );
      }
    }
  }

  #addArrow(from: Vec3, to: Vec3, color: number): void {
    const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = dir.length();
    if (len < 1e-9) return;
    const arrow = new THREE.ArrowHelper(
      dir.normalize(),
      new THREE.Vector3(...from),
      len,
      color,
      Math.min(0.35, len * 0.18),
      0.18,
    );
    this.#scene3d.add(arrow);
  }

  render(_t: number, _params?: ParamValues): void {
    if (!this.#renderer) return;
    const start = this.#now();
    const pos = orbitCameraPosition(this.orbit);
    this.#camera.position.set(...pos);
    this.#camera.lookAt(...this.orbit.target);
    this.#renderer.render(this.#scene3d, this.#camera);
    this.#frames++;
    this.#fps.record(Math.max(0.01, this.#now() - start));
  }

  resize(cssWidth: number, cssHeight: number, dpr = 1): void {
    this.#cssW = Math.max(1, cssWidth);
    this.#cssH = Math.max(1, cssHeight);
    this.#dpr = Math.max(1, dpr);
    this.#applySize();
  }

  #applySize(): void {
    if (!this.#renderer) return;
    this.#renderer.setPixelRatio(this.#dpr);
    this.#renderer.setSize(this.#cssW, this.#cssH, false);
    this.#camera.aspect = this.#cssW / this.#cssH;
    this.#camera.updateProjectionMatrix();
  }

  stats(): RenderStats {
    return {
      fps: this.#fps.fps,
      p95FrameMs: this.#fps.p95FrameMs,
      framesRendered: this.#frames,
      staticRedraws: 0,
      staticCacheHits: 0,
      backend: this.#backend,
    };
  }

  dispose(): void {
    this.#detachOrbit?.();
    this.#detachOrbit = null;
    this.#disposeSceneObjects();
    this.#renderer?.dispose();
    this.#renderer = null;
  }

  #disposeSceneObjects(): void {
    this.#scene3d.traverse((obj) => {
      const mesh = obj as { geometry?: THREE.BufferGeometry; material?: unknown };
      mesh.geometry?.dispose();
      const mat = mesh.material as { dispose?: () => void } | undefined;
      mat?.dispose?.();
    });
  }

  #attachOrbit(canvas: HTMLCanvasElement): void {
    if (typeof canvas.addEventListener !== "function") return;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const down = (e: PointerEvent): void => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const move = (e: PointerEvent): void => {
      if (!dragging) return;
      this.orbit.theta -= (e.clientX - lastX) * 0.008;
      this.orbit.phi = clamp(this.orbit.phi - (e.clientY - lastY) * 0.008, 0.05, Math.PI - 0.05);
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const up = (): void => {
      dragging = false;
    };
    const wheel = (e: WheelEvent): void => {
      e.preventDefault();
      this.orbit.radius = clamp(this.orbit.radius * (1 + Math.sign(e.deltaY) * 0.1), 3, 40);
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    this.#detachOrbit = () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("wheel", wheel);
    };
  }
}
