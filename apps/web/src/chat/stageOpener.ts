import type { PanelId } from "./types";

/** Let the stage panel mount before clicking a control inside it. */
const STAGE_CONTROL_CLICK_DELAY_MS = 50;

export interface StageOpener {
  openStage(): void;
  openStageControl(testId: string): void;
}

/**
 * Reveal the stage panel (portrait phone: switch tab; landscape and
 * desktop: it is already beside chat, so this just scrolls it into
 * view), optionally clicking one of its controls once it mounts —
 * how message-card Export/Share reach the stage's export panel.
 */
export function createStageOpener(selectPanel: (panel: PanelId) => void): StageOpener {
  const openStage = (): void => {
    selectPanel("stage");
    window.requestAnimationFrame(() => {
      document
        .querySelector('[data-testid="scene-stage"]')
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  };
  const openStageControl = (testId: string): void => {
    openStage();
    window.setTimeout(() => {
      document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.click();
    }, STAGE_CONTROL_CLICK_DELAY_MS);
  };
  return { openStage, openStageControl };
}
