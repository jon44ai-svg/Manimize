/**
 * M2 tunables. Every cap, threshold and timeout that shapes generation or
 * decision behaviour lives here (config, not magic literals in logic).
 */
export const GENERATION_LIMITS = {
  maxRepairAttempts: 3,
  maxOutputTokens: 8192,
  requestTimeoutMs: 120_000,
  decisionTimeoutMs: 8_000,
  maxNodes: 240,
  maxTracks: 120,
  maxParameters: 24,
  maxKeyframesPerTrack: 120,
  maxDurationSeconds: 120,
  maxPlotSamples: 4096,
  maxExpressionLength: 500,
  maxSceneJsonBytes: 512_000,
  maxPromptChars: 20_000,
  maxHistoryMessages: 24,
  /** History chars resent per turn, newest kept (token budget guard). */
  maxHistoryChars: 12_000,
} as const;

/**
 * Whole-turn budget (initial call + every repair). Checked before each
 * repair call and used to cap each request's timeout, so a turn that is
 * not converging stops with a reason instead of burning minutes and
 * tokens (Jo, 2026-12-20: 4 attempts / ~180s / 28-34k input tokens).
 * costUsd only counts provider-reported cost; when a provider reports
 * none, the token and wall caps still bound the turn.
 */
export const TURN_BUDGET = {
  maxWallMs: 150_000,
  maxTotalTokens: 60_000,
  maxCostUsd: 0.5,
} as const;

/**
 * Reasoning defaults for scene generation. Structured scene JSON needs
 * little chain-of-thought; unbounded reasoning is what produced empty
 * finish=length turns, so effort starts low with reasoning text excluded
 * from the response where the provider supports it, and the output cap
 * leaves headroom above the plain-text cap for reasoning tokens.
 */
export const REASONING_DEFAULTS = {
  effort: "low",
  exclude: true,
  /** Output cap when the model is expected to spend tokens reasoning. */
  reasoningMaxOutputTokens: 12_288,
  /** Hard ceiling for the finish=length retry's enlarged output cap. */
  lengthRetryMaxOutputTokens: 16_384,
  /** Multiplier applied to the output cap on a finish=length retry. */
  lengthRetryTokenMultiplier: 2,
} as const;

/** Deterministic pre-repair defaults (pipeline/scene-auto-fix.ts). */
export const AUTO_FIX_DEFAULTS = {
  sceneId: "scene",
  sceneTitle: "Untitled scene",
  sceneWidth: 1280,
  sceneHeight: 720,
  durationSeconds: 6,
  axisRange: [-5, 5],
  plotDomain: [-5, 5],
  circleRadius: 1,
  /** Declared on the fly for a {param} reference with no parameter. */
  declaredParameter: { min: 0, max: 2, default: 1 },
  /** Shortest id that may retarget a track by unique-prefix match. */
  minPrefixAliasLength: 4,
  /** Filled into a partial/invalid camera3d (wave-4 3D viewpoint). */
  camera3d: { azimuthDeg: -35, elevationDeg: 25, distance: 12 },
} as const;

/** Per-model learned reliability (reliability.ts). */
export const RELIABILITY_LIMITS = {
  /** Outcomes needed before a failure-rate warning can fire. */
  minSamplesForWarning: 3,
  /** Failure share at/above which the selector warning fires. */
  warningFailureRate: 0.5,
  /** Consecutive failures that warn even below the sample floor. */
  warningConsecutiveFailures: 3,
  /** Stored provider/model records kept, newest first. */
  maxRecords: 50,
} as const;

export const DECISION_THRESHOLDS = {
  /** noul >= this: treat prompt as injection/unsafe and refuse generation. */
  injectionRefuse: 0.85,
  /** choice confidence below this: fall back to heuristic routing. */
  intentMinConfidence: 0.55,
  /** normalized quality score (0..1) below this: one auto-repair pass. */
  qualityAutoRepairBelow: 0.45,
  /** template choice probability at/above this is surfaced as a hint. */
  templateHintMinProbability: 0.35,
} as const;

export const STORAGE_KEYS = {
  providers: "manimize.providers.v1",
  decisionProvider: "manimize.decisionProvider.v1",
  rememberedKeys: "manimize.rememberedKeys.v1",
  sessionKeys: "manimize.sessionKeys.v1",
  modelReliability: "manimize.modelReliability.v1",
  customUserPrompt: "manimize.customUserPrompt.v1",
} as const;

/** Global custom user prompt/customization (prompt layer 2, docs/ARTIFACT.md). */
export const CUSTOM_USER_PROMPT_LIMITS = {
  maxChars: 4_000,
} as const;
