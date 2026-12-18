import { useCallback, useRef, useState } from "react";
import type { Scene } from "@manimize/ir";
import { errorMessage, rawTextOf, scrubSecrets } from "./errors";
import { runGeneration } from "./runGeneration";
import { assistantTextForOutcome, makeMessage } from "./sessionMessages";
import type { GenerationTurn, SettingsController, TurnContext } from "./controllerTypes";
import type { GenerationErrorView, GenerationPhase, UsageView } from "./types";

function validationProblem(
  provider: SettingsController["settings"]["provider"],
  apiKey: string | null,
): string | null {
  if (provider.model.trim().length === 0) {
    return "Choose a model in Settings first (fetch the list or type one).";
  }
  if (provider.requiresKey && apiKey === null) {
    return `Add an API key for ${provider.name} in Settings — it stays on this device.`;
  }
  return null;
}

/** Generation lifecycle FSM: idle -> generating -> idle | error. */
export function useGenerationTurn(): GenerationTurn {
  const [phase, setPhase] = useState<GenerationPhase>("idle");
  const [statusText, setStatusText] = useState("Ready");
  const [streamingText, setStreamingText] = useState("");
  const [error, setError] = useState<GenerationErrorView | null>(null);
  const [usage, setUsage] = useState<UsageView | null>(null);
  const [previewScene, setPreviewScene] = useState<Scene | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fail = useCallback(
    (settings: SettingsController, message: string, rawText: string | null) => {
      const secrets = [settings.resolveApiKey(), settings.resolveDecisionApiKey()];
      setError({
        message: scrubSecrets(message, secrets),
        rawText: rawText === null ? null : scrubSecrets(rawText, secrets),
      });
      setPhase("error");
      setStatusText("Generation failed");
    },
    [],
  );

  const send = useCallback(
    async (prompt: string, context: TurnContext) => {
      const trimmed = prompt.trim();
      if (trimmed.length === 0 || phase === "generating") return;
      const { settings } = context;
      const view = settings.settings;
      const apiKey = settings.resolveApiKey();
      const problem = validationProblem(view.provider, apiKey);
      if (problem !== null) {
        fail(settings, problem, null);
        return;
      }
      const userMessage = makeMessage("user", trimmed);
      const nextMessages = [...context.messages, userMessage];
      context.appendMessages([userMessage]);
      setPhase("generating");
      setError(null);
      setStreamingText("");
      setPreviewScene(null);
      setStatusText(`Contacting ${view.provider.name}…`);
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const outcome = await runGeneration({
          provider: view.provider,
          apiKey,
          decisionEnabled: view.decisionEnabled,
          decisionProvider: view.decisionProvider,
          decisionApiKey: settings.resolveDecisionApiKey(),
          prompt: trimmed,
          messages: nextMessages,
          currentScene: context.scene,
          signal: controller.signal,
          onEvent: (event) => {
            if (event.type === "status") setStatusText(event.message);
            if (event.type === "text-delta") setStreamingText((prev) => prev + event.delta);
            if (event.type === "partial-scene") setPreviewScene(event.scene);
            if (event.type === "decision") context.onDecisionEntries([event.entry]);
            if (event.type === "usage") setUsage(event.usage);
          },
        });
        context.onDecisionEntries(outcome.decisionLog);
        if (outcome.usage !== null) setUsage(outcome.usage);
        if (outcome.templateHint !== null) context.onTemplateHint(outcome.templateHint);
        if (outcome.kind === "error") {
          // Provider/pipeline failures surface as an error (with Retry),
          // not as a normal assistant bubble.
          fail(
            settings,
            outcome.text ?? "Generation failed for an unknown reason.",
            outcome.rawText,
          );
          return;
        }
        const reply = assistantTextForOutcome(outcome);
        if (reply === null) {
          fail(
            settings,
            "The model reply did not contain a usable scene. Try rephrasing, or inspect the raw output below.",
            outcome.rawText,
          );
          return;
        }
        if (outcome.scene !== null) context.onScene(outcome.scene);
        context.appendMessages([makeMessage("assistant", reply)]);
        setPhase("idle");
        setStatusText("Ready");
      } catch (caught) {
        if (controller.signal.aborted) {
          context.appendMessages([makeMessage("assistant", "Generation cancelled.")]);
          setPhase("idle");
          setStatusText("Cancelled");
        } else {
          fail(settings, errorMessage(caught), rawTextOf(caught));
        }
      } finally {
        abortRef.current = null;
        setStreamingText("");
        setPreviewScene(null);
      }
    },
    [phase, fail],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setStatusText("Cancelling…");
  }, []);

  return {
    phase,
    statusText,
    streamingText,
    error,
    usage,
    previewScene,
    setStatusText,
    setPhase,
    setError,
    clearPreview: () => setPreviewScene(null),
    fail,
    send,
    cancel,
  };
}
