import { artifactFromScene, type Scene } from "@manimize/ir";
import { CURRENT_PROJECT_ID } from "../chat/config";
import { projectStore } from "../storage/index";

/**
 * Adopt a shared scene as the current chat project. Chat state lives in
 * useChatSession (not reachable from the router), so adoption goes
 * through the autosave slot it restores from: write the scene as the
 * current project, then reload into /chat. Only ever called from an
 * explicit button tap — opening a link never overwrites saved work.
 * The stored project carries no provider config and no keys.
 */
export async function openSharedSceneInChat(scene: Scene): Promise<void> {
  const now = new Date().toISOString();
  await projectStore.save({
    id: CURRENT_PROJECT_ID,
    title: scene.title,
    createdAt: now,
    updatedAt: now,
    messages: [
      {
        id: "shared-scene",
        role: "assistant",
        content: `Loaded “${scene.title}” from a share link. Ask me to change it, or use the sliders.`,
        at: now,
      },
    ],
    scene,
    artifact: artifactFromScene(scene, { at: now }),
    snapshots: [],
    decisionLog: [],
    sliderValues: {},
  });
  const basePath = import.meta.env.BASE_URL;
  window.location.assign(`${window.location.origin}${basePath}chat`);
}
