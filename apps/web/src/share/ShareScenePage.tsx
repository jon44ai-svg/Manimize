import { useEffect, useState, type ReactNode } from "react";
import type { Scene } from "@manimize/ir";
import { SceneStage } from "../chat/SceneStage";
import "../chat/chat.css";
import { decodeSharePayload } from "./codec";
import { sharePayloadFromHash } from "./link";
import { openSharedSceneInChat } from "./openInChat";

/**
 * Share-link gate, mounted by the router around the route outlet. When
 * the URL hash is `#/s/<payload>` the shared scene renders here (stage,
 * sliders, export, re-share) instead of the routed page; "Open in chat"
 * adopts it as the current project so it can be patched by prompting.
 * An invalid link shows a friendly error and the app still loads.
 */

type ShareLoadState =
  | { readonly phase: "ready"; readonly scene: Scene }
  | { readonly phase: "error"; readonly message: string };

function useShareHashPayload(): string | null {
  const [payload, setPayload] = useState<string | null>(() =>
    typeof window === "undefined" ? null : sharePayloadFromHash(window.location.hash),
  );
  useEffect(() => {
    const onHashChange = () => setPayload(sharePayloadFromHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  return payload;
}

export function ShareGate(props: { readonly children: ReactNode }) {
  const payload = useShareHashPayload();
  const [loaded, setLoaded] = useState<{
    readonly payload: string;
    readonly state: ShareLoadState;
  } | null>(null);

  useEffect(() => {
    if (payload === null) return;
    let cancelled = false;
    void decodeSharePayload(payload).then((decoded) => {
      if (cancelled) return;
      setLoaded({
        payload,
        state: decoded.ok
          ? { phase: "ready", scene: decoded.scene }
          : { phase: "error", message: decoded.message },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  if (payload === null) return <>{props.children}</>;
  if (loaded === null || loaded.payload !== payload) {
    return (
      <section className="share-page" data-testid="share-loading">
        <p>Opening shared scene…</p>
      </section>
    );
  }
  if (loaded.state.phase === "error") {
    return (
      <section className="share-page" data-testid="share-error">
        <h2>Could not open this share link</h2>
        <p>{loaded.state.message}</p>
        <p>
          <a href={import.meta.env.BASE_URL}>Go to Manimize</a>
        </p>
      </section>
    );
  }
  return <SharedSceneView scene={loaded.state.scene} />;
}

function SharedSceneView(props: { readonly scene: Scene }) {
  const scene = props.scene;
  return (
    <section className="share-page" data-testid="share-page">
      <h2>Shared scene</h2>
      <p>
        Someone shared this scene with you. Play with the sliders, export it, or open it in chat to
        change it with prompts. Opening in chat replaces your current saved project.
      </p>
      <div className="chat-page share-stage">
        <SceneStage
          scene={scene}
          previewScene={null}
          canUndo={false}
          canRedo={false}
          onUndo={() => undefined}
          onRedo={() => undefined}
        />
      </div>
      <button
        type="button"
        className="share-open-in-chat"
        data-testid="share-open-in-chat"
        onClick={() => void openSharedSceneInChat(scene)}
      >
        Open in chat
      </button>
    </section>
  );
}
