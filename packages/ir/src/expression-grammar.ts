/**
 * Vocabulary for plot expressions: limits, constants, functions, operators.
 * The parser (expression-parser.ts) is the only consumer; the public API
 * is expression.ts. Nothing here can reach globals or object properties.
 */

export const MAX_EXPRESSION_LENGTH = 2000;
export const MAX_EXPRESSION_DEPTH = 64;
export const MAX_EXPRESSION_NODES = 1024;

export type EvaluateExpression = (vars: Readonly<Record<string, number>>) => number;

export interface ExpressionFunction {
  minArgs: number;
  maxArgs: number;
  apply: (args: readonly number[]) => number;
}

const fixedArity = (
  arity: number,
  apply: (args: readonly number[]) => number,
): ExpressionFunction => ({ minArgs: arity, maxArgs: arity, apply });

const unary = (fn: (a: number) => number): ExpressionFunction =>
  fixedArity(1, (args) => fn(args[0] ?? Number.NaN));
const binary = (fn: (a: number, b: number) => number): ExpressionFunction =>
  fixedArity(2, (args) => fn(args[0] ?? Number.NaN, args[1] ?? Number.NaN));
const variadic = (fn: (...args: number[]) => number): ExpressionFunction => ({
  minArgs: 1,
  maxArgs: Number.POSITIVE_INFINITY,
  apply: (args) => fn(...args),
});

export const EXPRESSION_FUNCTIONS = new Map<string, ExpressionFunction>([
  ...Object.entries({
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    exp: Math.exp,
    log: Math.log,
    log10: Math.log10,
    sqrt: Math.sqrt,
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
  }).map(([name, fn]): [string, ExpressionFunction] => [name, unary(fn)]),
  ["min", variadic(Math.min)],
  ["max", variadic(Math.max)],
  ["pow", binary(Math.pow)],
  ["atan2", binary(Math.atan2)],
]);

export const EXPRESSION_CONSTANTS = new Map([
  ["pi", Math.PI],
  ["e", Math.E],
]);

/** Names that must never resolve through a vars record's prototype chain. */
export const RESERVED_IDENTIFIERS = new Set(["__proto__", "constructor", "prototype"]);

type BinaryOperator = (a: number, b: number) => number;

export const ADD_OPERATORS = new Map<string, BinaryOperator>([
  ["+", (a, b) => a + b],
  ["-", (a, b) => a - b],
]);

/** `%` is JS remainder (sign follows the dividend). */
export const MULTIPLY_OPERATORS = new Map<string, BinaryOperator>([
  ["*", (a, b) => a * b],
  ["/", (a, b) => a / b],
  ["%", (a, b) => a % b],
]);
