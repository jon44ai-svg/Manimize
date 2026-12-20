import type { Artifact, Scene } from "@manimize/ir";
import type { ProviderConfig } from "@manimize/llm";
import { makeMessage } from "./sessionMessages";
import { buildTurnStatus } from "./turnStatus";
import { EMPTY_USAGE } from "./usage";
import type { SettingsController, TurnContext } from "./controllerTypes";
import type { PythonRunView, TurnOutcome, UsageView } from "./types";

/** Live per-turn facts collected while the pipeline streams. */
export interface LiveTurn {
  readonly startedAt: number;
  readonly trail: string[];
  usage: UsageView | null;
  maxAttempt: number | null;
}

export function createLiveTurn(): LiveTurn {
  return { startedAt: Date.now(), trail: [], usage: null, maxAttempt: null };
}

export interface TurnAppender {
  appendTurn(
    text: string,
    outcome: TurnOutcome,
    attempts: number | null,
    turnUsage: UsageView | null,
    scene: Scene | null,
    python: PythonRunView | null,
    issues: readonly string[],
    rawText: string | null,
    artifact?: Artifact | null,
  ): void;
  failTurn(
    message: string,
    attempts: number | null,
    turnUsage: UsageView | null,
    python: PythonRunView | null,
    issues: readonly string[],
    rawText: string | null,
  ): void;
}

/**
 * Appends the single assistant message a turn ends with — success,
 * failure, or cancellation — carrying usage, scene, and turn status.
 */
export function createTurnAppender(args: {
  readonly context: TurnContext;
  readonly provider: ProviderConfig;
  readonly live: LiveTurn;
  scrub(text: string): string;
  fail(settings: SettingsController, message: string, rawText: string | null): void;
}): TurnAppender {
  const { context, provider, live, scrub, fail } = args;
  const appendTurn: TurnAppender["appendTurn"] = (
    text,
    outcome,
    attempts,
    turnUsage,
    scene,
    python,
    issues,
    rawText,
    artifact,
  ) => {
    context.appendMessages([
      makeMessage("assistant", text, {
        usage: turnUsage ?? EMPTY_USAGE,
        scene,
        artifact: artifact ?? null,
        python,
        turn: buildTurnStatus({
          outcome,
          attempts: attempts ?? live.maxAttempt,
          startedAt: live.startedAt,
          provider,
          trail: live.trail,
          issues,
          rawText: rawText === null ? null : scrub(rawText),
        }),
      }),
    ]);
  };
  const failTurn: TurnAppender["failTurn"] = (
    message,
    attempts,
    turnUsage,
    python,
    issues,
    rawText,
  ) => {
    // One collapsed turn card in history replaces repeated error bubbles;
    // the live error state marks it as the current failure
    // (generation-error / chat-retry testids) until the next send.
    appendTurn(scrub(message), "failed", attempts, turnUsage, null, python, issues, rawText);
    fail(context.settings, message, rawText);
  };
  return { appendTurn, failTurn };
}
