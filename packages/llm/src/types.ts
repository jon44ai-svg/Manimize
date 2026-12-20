/**
 * Shared M2 contracts (coordinator-owned; streams implement against these).
 * Protocol-family based, per Jo 2026-12-19: "Use compatible llm apis, not
 * just openai and anthropic" + "use jev compatible models for decision
 * points". Absence is explicit (null), never optional-field soup.
 */

export const PROTOCOLS = {
  openAiChat: "openai-chat",
  openAiResponses: "openai-responses",
  anthropicMessages: "anthropic-messages",
} as const;
export type Protocol = (typeof PROTOCOLS)[keyof typeof PROTOCOLS];

export const AUTH_STYLES = {
  bearer: "bearer",
  xApiKey: "x-api-key",
  none: "none",
} as const;
export type AuthStyle = (typeof AUTH_STYLES)[keyof typeof AUTH_STYLES];

export const STRUCTURED_MODES = {
  jsonSchema: "json-schema",
  toolUse: "tool-use",
  jsonObject: "json-object",
  promptOnly: "prompt-only",
} as const;
export type StructuredMode = (typeof STRUCTURED_MODES)[keyof typeof STRUCTURED_MODES];

export interface ProviderCapabilities {
  readonly streaming: boolean;
  readonly structuredOutput: StructuredMode;
  readonly modelList: boolean;
  readonly usage: boolean;
}

/** One configurable compatible endpoint. Presets are just prefilled values. */
export interface ProviderConfig {
  readonly id: string;
  readonly name: string;
  readonly protocol: Protocol;
  /** Base URL without trailing slash, e.g. https://api.openai.com/v1 */
  readonly baseUrl: string;
  readonly authStyle: AuthStyle;
  readonly requiresKey: boolean;
  readonly model: string;
  readonly capabilities: ProviderCapabilities;
  readonly extraHeaders: Readonly<Record<string, string>>;
  /** OpenRouter upstream-provider routing payload (`provider` object);
   * null/absent = provider defaults. Only sent to OpenRouter. */
  readonly openRouterRouting?: {
    readonly order?: readonly string[];
    readonly only?: readonly string[];
    readonly ignore?: readonly string[];
    readonly quantizations?: readonly string[];
    readonly allow_fallbacks?: boolean;
    readonly sort?: string;
    readonly max_price?: { readonly prompt?: number; readonly completion?: number };
  } | null;
}

export interface ChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

/**
 * Provider-reported usage for one call, or accumulated across calls.
 * Every field is null when the provider did not report it — never zero,
 * never estimated. costUsd only ever comes from a provider-reported cost
 * (OpenRouter `usage.cost`); Manimize keeps no price table.
 * reasoningTokens is the reasoning/thinking share of outputTokens when
 * the provider breaks it out.
 */
export interface TokenUsage {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly reasoningTokens: number | null;
}

export type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

/**
 * Reasoning effort for one call. Scene generation defaults to low with
 * reasoning text excluded from the response (REASONING_DEFAULTS);
 * providers/reasoning.ts maps this to each protocol's wire fields and
 * only sends them where the provider/model is known to accept them.
 */
export const REASONING_EFFORTS = {
  none: "none",
  low: "low",
  medium: "medium",
  high: "high",
} as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[keyof typeof REASONING_EFFORTS];

export interface ReasoningSetting {
  readonly effort: ReasoningEffort;
  /** Ask the provider not to return reasoning text (OpenRouter exclude). */
  readonly exclude: boolean;
}

export interface ChatRequest {
  readonly provider: ProviderConfig;
  readonly apiKey: string | null;
  readonly messages: readonly ChatMessage[];
  readonly maxOutputTokens: number;
  readonly reasoning: ReasoningSetting;
  /** JSON Schema for structured output; null = plain text turn. */
  readonly jsonSchema: Readonly<Record<string, unknown>> | null;
  readonly schemaName: string;
  readonly signal: AbortSignal;
  readonly fetchFn: FetchFn;
  readonly onTextDelta: (delta: string) => void;
}

export interface ChatResult {
  readonly text: string;
  /** Accumulated reasoning/thinking text; "" when none was reported.
   * Never part of `text` and never emitted via onTextDelta. */
  readonly reasoningText: string;
  readonly usage: TokenUsage;
  readonly model: string;
  readonly finishReason: string | null;
  /** Inference provider that actually served the call (OpenRouter
   * `provider` / metadata.provider_name, e.g. Fireworks, Groq); null
   * when the endpoint does not report one. */
  readonly servedBy?: string | null;
}

export type LlmErrorCode =
  | "http"
  | "network"
  | "aborted"
  | "timeout"
  | "bad_response"
  | "missing_key"
  | "unsupported";

export class LlmError extends Error {
  readonly code: LlmErrorCode;
  readonly status: number | null;
  /**
   * Usage billed by the failed call(s) when the provider reported it
   * (empty/length completions especially); null when unreported. The
   * pipeline adds it to the turn total so failed turns still count.
   */
  readonly usage: TokenUsage | null;
  constructor(
    code: LlmErrorCode,
    message: string,
    status: number | null = null,
    usage: TokenUsage | null = null,
  ) {
    super(message);
    this.name = "LlmError";
    this.code = code;
    this.status = status;
    this.usage = usage;
  }
}

export interface LlmPort {
  complete(request: ChatRequest): Promise<ChatResult>;
  listModels(input: {
    readonly provider: ProviderConfig;
    readonly apiKey: string | null;
    readonly signal: AbortSignal;
    readonly fetchFn: FetchFn;
  }): Promise<readonly string[]>;
}

/* ---------------- Jev / System-One-compatible decisions ---------------- */

export type DecisionQuestion =
  | { readonly type: "noul"; readonly instructions: string; readonly criteria: string | null }
  | {
      readonly type: "choice";
      readonly instructions: string;
      readonly criteria: Readonly<Record<string, string | null>>;
    }
  | { readonly type: "score"; readonly instructions: string; readonly criteria: readonly string[] };

export type DecisionAnswer =
  | { readonly type: "noul"; readonly noul: number }
  | {
      readonly type: "choice";
      readonly choice: string;
      readonly probabilities: Readonly<Record<string, number>>;
      readonly confidence: number;
    }
  | {
      readonly type: "score";
      readonly score: number;
      readonly probabilities: readonly number[];
      readonly confidence: number;
    };

export interface DecisionProviderConfig {
  readonly id: string;
  readonly name: string;
  /** Base URL without trailing slash, e.g. https://api.typesafe.ai */
  readonly baseUrl: string;
  /** Path appended to baseUrl, e.g. /v1/systemone */
  readonly path: string;
  readonly model: string;
  readonly requiresKey: boolean;
}

export interface DecisionResult {
  readonly model: string;
  readonly answers: Readonly<Record<string, DecisionAnswer>>;
  readonly usage: TokenUsage;
}

export interface DecisionPort {
  decide(input: {
    readonly provider: DecisionProviderConfig;
    readonly apiKey: string | null;
    readonly state: unknown;
    readonly questions: Readonly<Record<string, DecisionQuestion>>;
    readonly signal: AbortSignal;
    readonly fetchFn: FetchFn;
  }): Promise<DecisionResult>;
}

export const DECISION_POINTS = {
  injectionGuard: "injection-guard",
  intentRouting: "intent-routing",
  templateRanking: "template-ranking",
  repairTriage: "repair-triage",
  qualityGate: "quality-gate",
} as const;
export type DecisionPoint = (typeof DECISION_POINTS)[keyof typeof DECISION_POINTS];

export interface DecisionLogEntry {
  readonly id: string;
  readonly at: string;
  readonly point: DecisionPoint;
  readonly source: "jev" | "fallback";
  readonly summary: string;
  readonly probabilities: Readonly<Record<string, number>>;
  readonly latencyMs: number;
  /** Usage of the decision call that produced this entry; null for
   * heuristic fallbacks and failed/unconfigured calls. Entries persisted
   * before this field existed parse with usage: null (UI-side). */
  readonly usage: TokenUsage | null;
}
