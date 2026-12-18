import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { Store } from "@tanstack/store";
import { useStore } from "@tanstack/react-store";
import { hashScene, validateScene } from "@manimize/ir";
import { DEFAULT_CAMERA, createStubRenderer } from "@manimize/renderer";
import { getTemplate, listTemplates } from "@manimize/templates";

/** Interactive preview state: slider values by parameter id (M1 wires all params). */
const previewStore = new Store<{ params: Record<string, number> }>({ params: {} });

function Layout() {
  return (
    <main>
      <header>
        <h1>Manimize</h1>
        <p>manim + minimize + oxidize — M0 scaffold shell</p>
        <nav>
          <Link to="/">Gallery</Link>
        </nav>
      </header>
      <Outlet />
    </main>
  );
}

function Gallery() {
  return (
    <section>
      <h2>Template gallery</h2>
      <div className="grid">
        {listTemplates().map((template) => {
          const scene = template.create();
          const valid = validateScene(scene).ok;
          return (
            <article key={template.id} data-testid="template-card" className="card">
              <h3>{template.title}</h3>
              <p>{template.description}</p>
              <p>
                {scene.nodes.length} nodes · {scene.parameters.length} sliders · IR{" "}
                {valid ? "valid" : "INVALID"}
              </p>
              <Link to="/scene/$templateId" params={{ templateId: template.id }}>
                Open
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ScenePage() {
  const { templateId } = sceneRoute.useParams();
  const template = getTemplate(templateId);
  const params = useStore(previewStore, (s) => s.params);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hash, setHash] = useState<string>("…");
  const scene = useMemo(() => template?.create(), [template]);

  useEffect(() => {
    if (scene === undefined) return;
    let cancelled = false;
    void hashScene(scene).then((h) => {
      if (!cancelled) setHash(h.slice(0, 16));
    });
    const canvas = canvasRef.current;
    if (canvas !== null) {
      const renderer = createStubRenderer();
      renderer.mount(canvas);
      renderer.render(scene, { time: 0, params, camera: DEFAULT_CAMERA });
      return () => {
        cancelled = true;
        renderer.dispose();
      };
    }
    return () => {
      cancelled = true;
    };
  }, [scene, params]);

  if (template === undefined || scene === undefined) {
    return <p>Unknown template: {templateId}</p>;
  }

  return (
    <section>
      <h2>{template.title}</h2>
      <p>
        Scene <code>{scene.id}</code> · IR v{scene.version} · sha256 <code>{hash}…</code> ·
        renderer: stub (M1: WebGPU/Canvas2D)
      </p>
      <canvas ref={canvasRef} width={640} height={360} className="preview" />
      {scene.parameters.map((param) => (
        <label key={param.id} className="slider">
          {param.label}: {(params[param.id] ?? param.default).toFixed(2)}
          {param.unit ?? ""}
          <input
            type="range"
            min={param.min}
            max={param.max}
            step={param.step ?? 0.01}
            value={params[param.id] ?? param.default}
            onChange={(event) => {
              const value = Number(event.target.value);
              previewStore.setState((s) => ({ params: { ...s.params, [param.id]: value } }));
            }}
          />
        </label>
      ))}
      <details>
        <summary>Scene IR JSON</summary>
        <pre>{JSON.stringify(scene, null, 2)}</pre>
      </details>
    </section>
  );
}

const rootRoute = createRootRoute({ component: Layout });
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Gallery,
});
const sceneRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/scene/$templateId",
  component: ScenePage,
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, sceneRoute]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
