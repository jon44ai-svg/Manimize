import {
  LlmError,
  type DecisionAnswer,
  type DecisionPort,
  type DecisionProviderConfig,
  type DecisionResult,
} from "../types.js";
import { decisionResponseSchema, normalizeAnswer, wireQuestion } from "./wire.js";

/**
 * System-One-compatible decision client. Errors are mapped to LlmError and
 * never echo the API key, request headers, or the response body.
 */

function endpointUrl(provider: DecisionProviderConfig): string {
  const base = provider.baseUrl.replace(/\/+$/, "");
  const path = provider.path.startsWith("/") ? provider.path : `/${provider.path}`;
  return `${base}${path}`;
}

export function createDecisionClient(): DecisionPort {
  return {
    async decide(input): Promise<DecisionResult> {
      const { provider, apiKey, state, questions, signal, fetchFn } = input;
      if (provider.baseUrl.trim() === "" || provider.model.trim() === "") {
        throw new LlmError("unsupported", "Decision provider base URL and model are required.");
      }
      if (Object.keys(questions).length === 0) {
        throw new LlmError("unsupported", "At least one decision question is required.");
      }
      if (provider.requiresKey && (apiKey === null || apiKey.trim() === "")) {
        throw new LlmError("missing_key", "This decision provider requires an API key.");
      }
      if (signal.aborted) throw new LlmError("aborted", "Decision request was aborted.");
      const headers: Record<string, string> = {
        "content-type": "application/json",
        accept: "application/json",
      };
      if (apiKey !== null && apiKey.trim() !== "") {
        headers["authorization"] = `Bearer ${apiKey}`;
      }
      const wireQuestions: Record<string, unknown> = {};
      for (const [name, question] of Object.entries(questions)) {
        wireQuestions[name] = wireQuestion(question);
      }
      let response: Response;
      try {
        response = await fetchFn(endpointUrl(provider), {
          method: "POST",
          headers,
          body: JSON.stringify({ model: provider.model, state, questions: wireQuestions }),
          signal,
        });
      } catch {
        if (signal.aborted) throw new LlmError("aborted", "Decision request was aborted.");
        throw new LlmError("network", "Decision provider could not be reached.");
      }
      if (response.ok === false) {
        throw new LlmError(
          "http",
          `Decision provider returned HTTP ${response.status}.`,
          response.status,
        );
      }
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        if (signal.aborted) throw new LlmError("aborted", "Decision request was aborted.");
        throw new LlmError("bad_response", "Decision provider returned invalid JSON.");
      }
      const parsed = decisionResponseSchema.safeParse(payload);
      if (parsed.success === false) {
        throw new LlmError("bad_response", "Decision provider returned an unexpected shape.");
      }
      const answers: Record<string, DecisionAnswer> = {};
      for (const [name, question] of Object.entries(questions)) {
        const wire = parsed.data.answers[name];
        const answer = wire === undefined ? null : normalizeAnswer(question, wire);
        if (answer === null) {
          throw new LlmError("bad_response", "Decision provider returned an unusable answer.");
        }
        answers[name] = answer;
      }
      return {
        model: parsed.data.model ?? provider.model,
        answers,
        usage: {
          inputTokens: parsed.data.usage?.input_tokens ?? null,
          outputTokens: parsed.data.usage?.output_tokens ?? null,
          costUsd: parsed.data.usage?.cost ?? null,
          reasoningTokens: parsed.data.usage?.reasoning_tokens ?? null,
        },
      };
    },
  };
}
