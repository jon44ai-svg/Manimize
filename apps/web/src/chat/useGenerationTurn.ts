import { useCallback, useRef, useState } from "react";
import type { Scene } from "@manimize/ir";
import { scrubSecrets } from "./errors";
import { executeTurn } from "./turnRunner";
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
  const [startedAt, setStartedAt] = useState<number | null>(null);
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

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setPhase("idle");
    setStatusText("Ready");
    setStreamingText("");
    setError(null);
    setUsage(null);
    setPreviewScene(null);
    setStartedAt(null);
  }, []);

  const send = useCallback(
    async (prompt: string, context: TurnContext) => {
      const trimmed = prompt.trim();
      if (trimmed.length === 0 || phase === "generating") return;
      const { settings } = context;
      const problem = validationProblem(settings.settings.provider, settings.resolveApiKey());
      if (problem !== null) {
        // No turn ran, so no history message: the live error box shows it.
        fail(settings, problem, null);
        return;
      }
      setPhase("generating");
      setError(null);
      setStreamingText("");
      setPreviewScene(null);
      setUsage(null);
      setStatusText(`Contacting ${settings.settings.provider.name}…`);
      setStartedAt(Date.now());
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        await executeTurn(trimmed, context, controller.signal, {
          setStatusText,
          appendDelta: (delta) => setStreamingText((prev) => prev + delta),
          setPreviewScene,
          setUsage,
          setPhase,
          fail,
        });
      } finally {
        abortRef.current = null;
        setStreamingText("");
        setPreviewScene(null);
        setStartedAt(null);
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
    startedAt,
    setStatusText,
    setPhase,
    setError,
    clearPreview: () => setPreviewScene(null),
    reset,
    fail,
    send,
    cancel,
  };
}
