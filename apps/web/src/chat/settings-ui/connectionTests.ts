import {
  createDecisionClient,
  createLlmClient,
  type DecisionProviderConfig,
  type FetchFn,
  type ProviderConfig,
} from "@manimize/llm";
import { CONNECTION_TEST_TIMEOUT_MS, DECISION_TEST_TIMEOUT_MS } from "../config";
import { describeTestError, type ConnectionTestResult } from "./testResult";

export type { ConnectionTestResult } from "./testResult";

export interface ChatConnectionTestInput {
  readonly provider: ProviderConfig;
  readonly apiKey: string | null;
  readonly fetchFn: FetchFn;
  readonly signal: AbortSignal;
}

export interface DecisionConnectionTestInput {
  readonly provider: DecisionProviderConfig;
  readonly apiKey: string | null;
  readonly fetchFn: FetchFn;
  readonly signal: AbortSignal;
}

export function connectionTestSignal(): AbortSignal {
  return AbortSignal.timeout(CONNECTION_TEST_TIMEOUT_MS);
}

export function decisionTestSignal(): AbortSignal {
  return AbortSignal.timeout(DECISION_TEST_TIMEOUT_MS);
}

/** Test the chat provider by listing its models (no generation spend). */
export async function testChatConnection(
  input: ChatConnectionTestInput,
): Promise<ConnectionTestResult> {
  const { provider, apiKey } = input;
  if (provider.requiresKey && (apiKey === null || apiKey.trim().length === 0)) {
    return {
      ok: false,
      headline: "No API key yet",
      detail: `Paste a ${provider.name} key above, then test again.`,
    };
  }
  try {
    const models = await createLlmClient().listModels({
      provider,
      apiKey,
      signal: input.signal,
      fetchFn: input.fetchFn,
    });
    const chosen = provider.model.trim();
    const detail =
      chosen.length === 0
        ? "Pick a model from the fetched list, or type one."
        : models.includes(chosen)
          ? `Model “${chosen}” is available.`
          : `Model “${chosen}” was not in the returned list — it may still work, or pick one from the list.`;
    return {
      ok: true,
      headline: `Connected to ${provider.name} — ${models.length} model${models.length === 1 ? "" : "s"} available`,
      detail,
    };
  } catch (error) {
    return describeTestError(error, [apiKey]);
  }
}

const SAMPLE_QUESTION_ID = "topic";
const SAMPLE_STATE =
  "The user asked: “Show a pendulum swinging with a length slider.” Classify the topic.";

/** Test the decision provider with one sample choice question. */
export async function testDecisionConnection(
  input: DecisionConnectionTestInput,
): Promise<ConnectionTestResult> {
  const { provider, apiKey } = input;
  if (provider.requiresKey && (apiKey === null || apiKey.trim().length === 0)) {
    return {
      ok: false,
      headline: "No decision API key yet",
      detail: `Paste a ${provider.name} key above, then test again.`,
    };
  }
  try {
    const result = await createDecisionClient().decide({
      provider,
      apiKey,
      state: SAMPLE_STATE,
      questions: {
        [SAMPLE_QUESTION_ID]: {
          type: "choice",
          instructions: "Which topic is this request about?",
          criteria: { physics: null, algebra: null, geometry: null },
        },
      },
      signal: input.signal,
      fetchFn: input.fetchFn,
    });
    const answer = result.answers[SAMPLE_QUESTION_ID];
    if (answer === undefined || answer.type !== "choice") {
      return {
        ok: false,
        headline: "Decision endpoint answered unexpectedly",
        detail: "The sample question did not come back as a choice answer.",
      };
    }
    const distribution = Object.entries(answer.probabilities)
      .sort(([, a], [, b]) => b - a)
      .map(([label, probability]) => `${label} ${Math.round(probability * 100)}%`)
      .join(" · ");
    const topProbability = answer.probabilities[answer.choice] ?? 0;
    return {
      ok: true,
      headline: `Decision model answered: ${answer.choice} (${Math.round(topProbability * 100)}%)`,
      detail: `${distribution} — model ${result.model}`,
    };
  } catch (error) {
    return describeTestError(error, [apiKey]);
  }
}
