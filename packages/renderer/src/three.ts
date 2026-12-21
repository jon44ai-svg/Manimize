import * as THREE from "three";
import type { Camera3d, ParamValues, SceneIR } from "@manimize/ir/frame";
import { FpsMeter } from "./fps.js";
import type { RenderStats, RendererPort } from "./port.js";
import { attachOrbitGestures } from "./three-gestures.js";
import { buildLights, buildNodeObject } from "./three-nodes.js";
import {
  camera3dFromOrbit,
  defaultOrbit,
  orbitCameraPosition,
  orbitFromCamera3d,
  type OrbitState,
} from "./three-orbit.js";

/**
 * Three.js adapter for 3D frame nodes (legacy grid3d/cube3d plus the
 * wave-4 axes3d/surface3d/points3d/line3d/vector3d/curve3d/solid3d).
 * WebGL2 is the baseline; WebGPU is attempted only when `preferWebGPU`
 * is set, with silent fallback. 2D nodes are ignored here — mixed
 * scenes composite this layer under the Canvas2D overlay (export does
 * this today; see docs/3D-COLOR.md).
 *
 * Camera determinism: scene.camera3d is applied when it *changes*
 * (first setScene, or a new baked view), so interactive orbit survives
 * per-frame setScene calls with the same camera, while a fresh export
 * renderer renders exactly the baked view. Interactive orbit is never
 * written back unless the host calls camera3dFromOrbit(orbit) and
 * bakes it into the scene.
 */

export {
  ORBIT_LIMITS,
  camera3dFromOrbit,
  defaultOrbit,
  mathToThree,
  orbitBy,
  orbitCameraPosition,
  orbitFromCamera3d,
  panOrbit,
  threeToMath,
  zoomOrbit,
  type OrbitState,
} from "./three-orbit.js";
export { GEOMETRY_CONFIG, NODE_CONFIG } from "./three-config.js";
export { lineGeometry, pointsGeometry, surfaceGeometry, valueToUnit } from "./three-geometry.js";
export { tubeGeometry } from "./three-tube.js";
export { buildLights, buildNodeObject } from "./three-nodes.js";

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

const CAMERA_CONFIG = { fovDeg: 45, near: 0.1, far: 200 } as const;

export class ThreeRenderer implements RendererPort {
  readonly kind = "three" as const;
  readonly orbit: OrbitState = defaultOrbit();
  readonly #preferWebGPU: boolean;
  readonly #now: () => number;
  readonly #fps = new FpsMeter();
  #renderer: MinimalRenderer | null = null;
  #backend = "webgl2";
  #scene3d = new THREE.Scene();
  #camera = new THREE.PerspectiveCamera(
    CAMERA_CONFIG.fovDeg,
    16 / 9,
    CAMERA_CONFIG.near,
    CAMERA_CONFIG.far,
  );
  #cssW = 800;
  #cssH = 450;
  #dpr = 1;
  #frames = 0;
  #detachGestures: (() => void) | null = null;
  #appliedCameraKey: string | null = null;
  #sceneCamera: Camera3d | undefined;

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
    // Pinch/pan must not scroll or zoom the page on touch devices.
    canvas.style.touchAction = "none";
    this.#applySize();
    this.#detachGestures = attachOrbitGestures(canvas, this.orbit, () => this.#cssH);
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
    const palette = scene.palette ?? "default";
    this.#scene3d.add(buildLights(palette));
    for (const node of scene.nodes) {
      if (node.visible === false) continue;
      const object = buildNodeObject(node, palette);
      if (object !== null) this.#scene3d.add(object);
    }
    this.#sceneCamera = scene.camera3d;
    const cameraKey = scene.camera3d === undefined ? null : JSON.stringify(scene.camera3d);
    if (cameraKey !== this.#appliedCameraKey) {
      this.#appliedCameraKey = cameraKey;
      if (scene.camera3d !== undefined) this.#setOrbit(orbitFromCamera3d(scene.camera3d));
    }
  }

  /** Re-apply the scene's baked camera, discarding interactive orbit. */
  applySceneCamera(): void {
    if (this.#sceneCamera !== undefined) this.#setOrbit(orbitFromCamera3d(this.#sceneCamera));
  }

  /** Current interactive view as an IR camera3d, for baking into a scene. */
  currentCamera3d(): Camera3d {
    return camera3dFromOrbit(this.orbit);
  }

  #setOrbit(next: OrbitState): void {
    this.orbit.theta = next.theta;
    this.orbit.phi = next.phi;
    this.orbit.radius = next.radius;
    this.orbit.target = next.target;
  }

  render(_t: number, _params?: ParamValues): void {
    if (!this.#renderer) return;
    const start = this.#now();
    this.#camera.position.set(...orbitCameraPosition(this.orbit));
    this.#camera.lookAt(...this.orbit.target);
    this.#renderer.render(this.#scene3d, this.#camera);
    this.#frames += 1;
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
    this.#detachGestures?.();
    this.#detachGestures = null;
    this.#disposeSceneObjects();
    this.#renderer?.dispose();
    this.#renderer = null;
  }

  #disposeSceneObjects(): void {
    this.#scene3d.traverse((obj) => {
      const mesh = obj as {
        geometry?: THREE.BufferGeometry;
        material?: { dispose?: () => void; map?: { dispose?: () => void } };
      };
      mesh.geometry?.dispose();
      mesh.material?.map?.dispose?.();
      mesh.material?.dispose?.();
    });
  }
}
