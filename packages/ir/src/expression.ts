import { MAX_EXPRESSION_LENGTH } from "./expression-grammar.js";
import { ExpressionParser, ParseFailure } from "./expression-parser.js";

/**
 * Safe arithmetic expressions for plot nodes (LLM-authored, untrusted):
 * numbers, x, declared parameters, pi, e, + - * / % ^ **, unary minus,
 * parentheses, and sin cos tan asin acos atan exp log log10 sqrt abs
 * floor ceil min max pow atan2. Parsed by recursive descent and compiled
 * to closures — never eval/Function. See expression-parser.ts for the
 * grammar and expression-grammar.ts for limits (length/depth/nodes).
 *
 * `identifiers` lists free variables only (x, parameters, unknowns);
 * constants and function names are excluded, so callers can check every
 * identifier against x + declared parameters. Missing variables and
 * domain errors (sqrt(-1), 1/0) evaluate to NaN/Infinity — the caller
 * decides how to handle non-finite results.
 */

export type ExpressionParseResult =
  | {
      ok: true;
      evaluate: (vars: Readonly<Record<string, number>>) => number;
      identifiers: readonly string[];
    }
  | { ok: false; error: string; position: number };

/** Parse an untrusted expression. Never throws, never evals. */
export function parseExpression(source: string): ExpressionParseResult {
  if (source.length > MAX_EXPRESSION_LENGTH) {
    return {
      ok: false,
      error: `expression over ${MAX_EXPRESSION_LENGTH} characters`,
      position: MAX_EXPRESSION_LENGTH,
    };
  }
  if (source.trim().length === 0) return { ok: false, error: "expression is empty", position: 0 };
  const parser = new ExpressionParser(source);
  try {
    const evaluate = parser.parse();
    return { ok: true, evaluate, identifiers: [...parser.identifiers] };
  } catch (error) {
    if (error instanceof ParseFailure) {
      return { ok: false, error: error.message, position: error.position };
    }
    throw error;
  }
}
