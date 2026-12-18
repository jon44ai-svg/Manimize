import { GENERATION_LIMITS } from "../config.js";
import type {
  DecisionAnswer,
  DecisionLogEntry,
  DecisionPoint,
  DecisionPort,
  DecisionProviderConfig,
  DecisionQuestion,
  FetchFn,
} from "../types.js";

/**
 * Shared plumbing for the five decision points: one timed Jev call, or a
 * deterministic fallback. A point never throws — unconfigured provider,
 * timeout, provider error, and unusable answers all land in the fallback,
 * and every outcome produces a DecisionLogEntry (summaries never contain
 * prompt text).
 */

export interface DecisionCall {
  readonly port: DecisionPort | null;
  readonly provider: DecisionProviderConfig | null;
  readonly apiKey: string | null;
  readonly fetchFn: FetchFn;
}

export interface DecisionOutcome<T> {
  readonly decision: T;
  readonly log: DecisionLogEntry;
}

export interface Interpreted<T> {
  readonly kind: "accept" | "fallback";
  readonly decision: T;
  readonly summary: string;
  readonly probabilities: Readonly<Record<string, number>>;
}

let logCounter = 0;

function makeLog(
  point: DecisionPoint,
  source: "jev" | "fallback",
  summary: string,
  probabilities: Readonly<Record<string, number>>,
  startedAtMs: number,
): DecisionLogEntry {
  logCounter += 1;
  return {
    id: `${point}-${Date.now()}-${logCounter}`,
    at: new Date().toISOString(),
    point,
    source,
    summary,
    probabilities,
    latencyMs: Math.max(0, Math.round(performance.now() - startedAtMs)),
  };
}

export function fallbackOutcome<T>(
  point: DecisionPoint,
  decision: T,
  summary: string,
  probabilities: Readonly<Record<string, number>>,
  startedAtMs: number,
): DecisionOutcome<T> {
  return { decision, log: makeLog(point, "fallback", summary, probabilities, startedAtMs) };
}

export async function runDecision<T>(input: {
  readonly call: DecisionCall;
  readonly point: DecisionPoint;
  readonly state: unknown;
  readonly questions: Readonly<Record<string, DecisionQuestion>>;
  readonly interpret: (answers: Readonly<Record<string, DecisionAnswer>>) => Interpreted<T> | null;
  readonly fallback: (reason: string) => Interpreted<T>;
}): Promise<DecisionOutcome<T>> {
  const startedAtMs = performance.now();
  const fallback = (reason: string): DecisionOutcome<T> => {
    const result = input.fallback(reason);
    return fallbackOutcome(
      input.point,
      result.decision,
      result.summary,
      result.probabilities,
      startedAtMs,
    );
  };
  const { port, provider } = input.call;
  if (port === null || provider === null) return fallback("unconfigured");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GENERATION_LIMITS.decisionTimeoutMs);
  const attempt = Promise.resolve()
    .then(() =>
      port.decide({
        provider,
        apiKey: input.call.apiKey,
        state: input.state,
        questions: input.questions,
        signal: controller.signal,
        fetchFn: input.call.fetchFn,
      }),
    )
    .then(
      (result) => result.answers,
      () => null,
    );
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timedOut = new Promise<null>((resolve) => {
    timeoutId = setTimeout(() => resolve(null), GENERATION_LIMITS.decisionTimeoutMs);
  });
  const answers = await Promise.race([attempt, timedOut]);
  clearTimeout(timer);
  if (timeoutId !== null) clearTimeout(timeoutId);
  if (answers === null) return fallback("decision call failed or timed out");
  let interpreted: Interpreted<T> | null;
  try {
    interpreted = input.interpret(answers);
  } catch {
    interpreted = null;
  }
  if (interpreted === null) return fallback("decision answer unusable");
  if (interpreted.kind === "fallback") {
    return fallbackOutcome(
      input.point,
      interpreted.decision,
      interpreted.summary,
      interpreted.probabilities,
      startedAtMs,
    );
  }
  return {
    decision: interpreted.decision,
    log: makeLog(input.point, "jev", interpreted.summary, interpreted.probabilities, startedAtMs),
  };
}
