import type { Scene } from "@manimize/ir";
import { errorMessage, rawTextOf, scrubSecrets } from "./errors";
import { runGeneration } from "./runGeneration";
import { assistantTextForOutcome, makeMessage } from "./sessionMessages";
import { createLiveTurn, createTurnAppender } from "./turnAppend";
import { autoFixDetailLines, budgetStopDetailLine, outcomeForKind } from "./turnStatus";
import type { SettingsController, TurnContext } from "./controllerTypes";
import type { GenerationPhase, UsageView } from "./types";

/**
 * Executes one generation turn against the pipeline and appends exactly
 * one assistant message for it — success, failure, or cancellation —
 * carrying usage, the built scene, and the collapsed turn status.
 * The hook (useGenerationTurn) owns phase/abort state; this owns the run.
 */

export interface TurnSink {
  setStatusText(text: string): void;
  appendDelta(delta: string): void;
  setPreviewScene(scene: Scene): void;
  setUsage(usage: UsageView): void;
  setPhase(phase: GenerationPhase): void;
  fail(settings: SettingsController, message: string, rawText: string | null): void;
}

export async function executeTurn(
  prompt: string,
  context: TurnContext,
  signal: AbortSignal,
  sink: TurnSink,
): Promise<void> {
  const { settings } = context;
  const view = settings.settings;
  const apiKey = settings.resolveApiKey();
  const userMessage = makeMessage("user", prompt);
  const nextMessages = [...context.messages, userMessage];
  context.appendMessages([userMessage]);
  const live = createLiveTurn();
  const secrets = [apiKey, settings.resolveDecisionApiKey()];
  const { appendTurn, failTurn } = createTurnAppender({
    context,
    provider: view.provider,
    live,
    scrub: (text) => scrubSecrets(text, secrets),
    fail: sink.fail,
  });

  try {
    const outcome = await runGeneration({
      provider: view.provider,
      apiKey,
      decisionEnabled: view.decisionEnabled,
      decisionProvider: view.decisionProvider,
      decisionApiKey: settings.resolveDecisionApiKey(),
      prompt,
      messages: nextMessages,
      currentScene: context.scene,
      currentArtifact: context.artifact,
      customUserPrompt: view.customUserPrompt,
      signal,
      onEvent: (event) => {
        if (event.type === "status") {
          sink.setStatusText(event.message);
          if (live.trail[live.trail.length - 1] !== event.message) {
            live.trail.push(event.message);
          }
        }
        if (event.type === "python") {
          const label =
            event.status === "running"
              ? "Running Python in sandbox…"
              : event.status === "ok"
                ? "Python built the scene"
                : "Python failed — repairing…";
          sink.setStatusText(label);
          if (live.trail[live.trail.length - 1] !== label) live.trail.push(label);
        }
        if (event.type === "text-delta") sink.appendDelta(event.delta);
        if (event.type === "partial-scene") sink.setPreviewScene(event.scene);
        if (event.type === "decision") context.onDecisionEntries([event.entry]);
        if (event.type === "usage") {
          // Cumulative within the turn; the message carries the total.
          live.usage = event.usage;
          if (event.attempt !== null) {
            live.maxAttempt = Math.max(live.maxAttempt ?? 0, event.attempt);
          }
          sink.setUsage(event.usage);
        }
      },
    });
    context.onDecisionEntries(outcome.decisionLog);
    if (outcome.usage !== null) sink.setUsage(outcome.usage);
    if (outcome.templateHint !== null) context.onTemplateHint(outcome.templateHint);
    const turnUsage = outcome.usage ?? live.usage;
    // Auto-fix/budget facts ride the issues detail until turnAppend
    // carries them as structured TurnFacts (turnStatus already renders
    // facts.autoFixes/budgetStop when provided).
    const budgetLine = budgetStopDetailLine(outcome.budgetStop);
    const detailIssues = [
      ...outcome.issues,
      ...autoFixDetailLines(outcome.autoFixes),
      ...(budgetLine === null ? [] : [budgetLine]),
      ...(outcome.servedBy === null ? [] : [`Served by inference provider: ${outcome.servedBy}`]),
    ];
    if (outcome.kind === "error") {
      failTurn(
        outcome.text ?? "Generation failed for an unknown reason.",
        outcome.attempts,
        turnUsage,
        outcome.python,
        detailIssues,
        outcome.rawText,
      );
      return;
    }
    const reply = assistantTextForOutcome(outcome);
    if (reply === null) {
      failTurn(
        "The model reply did not contain a usable scene. Try rephrasing, or expand the turn details below.",
        outcome.attempts,
        turnUsage,
        outcome.python,
        detailIssues,
        outcome.rawText,
      );
      return;
    }
    if (outcome.scene !== null) context.onScene(outcome.scene);
    if (outcome.artifact !== null) context.onArtifact(outcome.artifact);
    appendTurn(
      reply,
      outcomeForKind(outcome.kind),
      outcome.attempts,
      turnUsage,
      outcome.scene,
      outcome.python,
      detailIssues,
      null,
      outcome.artifact,
    );
    sink.setPhase("idle");
    sink.setStatusText("Ready");
  } catch (caught) {
    if (signal.aborted) {
      appendTurn("Generation cancelled.", "cancelled", null, live.usage, null, null, [], null);
      sink.setPhase("idle");
      sink.setStatusText("Cancelled");
    } else {
      failTurn(errorMessage(caught), null, live.usage, null, [], rawTextOf(caught));
    }
  }
}
