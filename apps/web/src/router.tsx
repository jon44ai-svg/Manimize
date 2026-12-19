import { Suspense, lazy, useMemo, useState } from "react";
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  useRouterState,
} from "@tanstack/react-router";
import {
  defaultParams,
  findTemplate,
  paperEntries,
  templates,
  type Template,
} from "@manimize/templates";
import { Stage } from "./stage";
import { ChatPage } from "./chat/index";
import { ShareGate } from "./share/ShareScenePage";

// /concepts is code-split: the concept catalog chunk loads only when the
// gallery is visited, keeping it out of the gallery/chat entry bundle.
const ConceptsPage = lazy(() =>
  import("./concepts/ConceptsPage").then((module) => ({ default: module.ConceptsPage })),
);

function ConceptsRoute() {
  return (
    <Suspense fallback={<p>Loading concepts…</p>}>
      <ConceptsPage />
    </Suspense>
  );
}

function Layout() {
  // The chat route is app-like on phones (full-height, compact header);
  // styles.css keys that off app-shell-chat. Other routes keep the
  // regular header, compacted only at phone width.
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const shellClassName = pathname === "/chat" ? "app-shell app-shell-chat" : "app-shell";
  return (
    <main data-testid="app-root" className={shellClassName}>
      <header className="site-header" data-testid="site-header">
        <h1>
          <Link to="/">Manimize</Link>
        </h1>
        <p className="site-tagline">
          manim + minimize + oxidize — interactive math, physics &amp; CS scenes
        </p>
        <nav className="site-nav">
          <Link to="/">Gallery</Link> · <Link to="/papers">Paper POCs</Link> ·{" "}
          <Link to="/concepts">Concepts</Link> · <Link to="/chat">Chat</Link>
        </nav>
      </header>
      {/* Share links (#/s/<payload>) render the shared scene instead of
          the routed page; the hash never reaches the server. */}
      <ShareGate>
        <Outlet />
      </ShareGate>
    </main>
  );
}

function Gallery() {
  const featured = templates[4] ?? templates[0];
  return (
    <section>
      {featured !== undefined && (
        <>
          <h2>{featured.title}</h2>
          <Stage
            key={featured.id}
            template={featured}
            params={defaultParams(featured.params)}
            controls={false}
          />
        </>
      )}
      <h2>Template gallery</h2>
      <div className="grid">
        {templates
          .filter((t) => !t.id.startsWith("paper-"))
          .map((template) => (
            <article key={template.id} data-testid="template-card" className="card">
              <h3>{template.title}</h3>
              <p>{template.description}</p>
              <p className="card-meta">
                {template.params.length} sliders · {template.duration}s
                {template.loop ? " · loops" : ""}
              </p>
              <Link to="/scene/$templateId" params={{ templateId: template.id }}>
                Open
              </Link>
            </article>
          ))}
      </div>
    </section>
  );
}

function Papers() {
  return (
    <section>
      <h2>Research paper POCs</h2>
      <p>
        Ten papers, one original interactive Manimize scene each — animated, with sliders. Manifest
        and honest status notes in docs/PAPERS.md.
      </p>
      <div className="grid">
        {paperEntries.map((entry) => (
          <article key={entry.template.id} data-testid="paper-card" className="card">
            <h3>{entry.paperTitle}</h3>
            <p className="card-meta">
              {entry.authors} · {entry.year} ·{" "}
              <a href={`https://arxiv.org/abs/${entry.arxivId}`}>arXiv:{entry.arxivId}</a>
            </p>
            <p>{entry.template.description}</p>
            <p className="card-meta">Concepts: {entry.concepts.join(" · ")}</p>
            {entry.note !== undefined && <p className="card-meta">⚠ {entry.note}</p>}
            <Link to="/scene/$templateId" params={{ templateId: entry.template.id }}>
              Open visualization
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

function SceneView({ template }: { template: Template }) {
  const [params, setParams] = useState<Record<string, number>>(() =>
    defaultParams(template.params),
  );
  const frameJson = useMemo(
    () => JSON.stringify(template.createScene(params, 0), null, 2).slice(0, 6000),
    [template, params],
  );
  return (
    <section>
      <p>
        <Link to="/">← Gallery</Link>
      </p>
      <h2>{template.title}</h2>
      <p>{template.description}</p>
      <Stage key={template.id} template={template} params={params} controls />
      <div className="sliders">
        {template.params.map((param) => (
          <label key={param.key} className="slider">
            <span>
              {param.label}: {(params[param.key] ?? param.default).toFixed(2)}
              {param.unit !== undefined ? ` ${param.unit}` : ""}
            </span>
            <input
              type="range"
              data-testid={`param-${param.key}`}
              aria-label={param.label}
              min={param.min}
              max={param.max}
              step={param.step}
              value={params[param.key] ?? param.default}
              onChange={(event) => {
                const value = Number(event.target.value);
                setParams((prev) => ({ ...prev, [param.key]: value }));
              }}
            />
          </label>
        ))}
      </div>
      <details>
        <summary>Frame IR JSON (t = 0, current sliders)</summary>
        <pre>{frameJson}</pre>
      </details>
    </section>
  );
}

function ScenePage() {
  const { templateId } = sceneRoute.useParams();
  const template = findTemplate(templateId);
  if (template === undefined) {
    return (
      <section>
        <p>
          <Link to="/">← Gallery</Link>
        </p>
        <p>Unknown template: {templateId}</p>
      </section>
    );
  }
  return <SceneView key={template.id} template={template} />;
}

const rootRoute = createRootRoute({ component: Layout });
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Gallery,
});
const papersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/papers",
  component: Papers,
});
const conceptsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/concepts",
  component: ConceptsRoute,
});
const chatRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/chat",
  component: ChatPage,
});
const sceneRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/scene/$templateId",
  component: ScenePage,
});

// Base path follows the Vite base (GitHub Pages: /Manimize/); the SPA
// fallback (404.html copy of index.html) makes deep links work there.
const basepath = import.meta.env.BASE_URL.replace(/\/$/, "");

export const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, papersRoute, conceptsRoute, chatRoute, sceneRoute]),
  ...(basepath === "" ? {} : { basepath }),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
