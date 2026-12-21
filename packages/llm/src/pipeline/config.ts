/**
 * Pipeline-only tunables. Generation caps shared with the rest of M2 live in
 * ../config.ts (GENERATION_LIMITS); these shape only this pipeline's
 * streaming/validation behaviour.
 */
export const PIPELINE_CONFIG = {
  /** Minimum wall time between partial-scene extraction attempts while streaming. */
  partialMinIntervalMs: 150,
  /** Accumulated output must reach this many chars before a partial attempt. */
  partialMinChars: 120,
  /** Upper bound on RFC 6902 ops in one patch envelope. */
  maxPatchOps: 200,
  /** Upper bound on ops in one artifact-patch envelope. */
  maxArtifactOps: 50,
  /** Upper bound on explain/clarify/note text length. */
  maxTextChars: 20_000,
  /** Upper bound on one text block's narration script, chars (~90 words). */
  maxNarrationChars: 2_000,
  /** Upper bound on python envelope code length, chars. */
  maxPythonCodeChars: 20_000,
  /** Wall-clock budget for one sandbox python run, ms. */
  pythonTimeoutMs: 5_000,
  /** Failing-fragment chars sent in one compact repair turn. */
  repairFragmentMaxChars: 6_000,
  /** Raw-output chars resent when the failing output was unparseable. */
  repairRawMaxChars: 8_000,
  /** Validation issues listed in one compact repair turn. */
  repairMaxIssuesListed: 12,
};
