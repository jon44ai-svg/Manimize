import { describe, expect, it } from "vitest";
import { parseExpression } from "./expression.js";
import { validateScene } from "./validate.js";

function evaluate(source: string, vars: Record<string, number> = {}): number {
  const parsed = parseExpression(source);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error} at ${parsed.position}`);
  return parsed.evaluate(vars);
}

describe("parseExpression arithmetic", () => {
  it("honours precedence, parentheses and associativity", () => {
    expect(evaluate("1 + 2 * 3")).toBe(7);
    expect(evaluate("(1 + 2) * 3")).toBe(9);
    expect(evaluate("10 - 4 - 3")).toBe(3);
    expect(evaluate("2 ^ 3 ^ 2")).toBe(512);
    expect(evaluate("2 ** 3 ** 2")).toBe(512);
    expect(evaluate("-2 ^ 2")).toBe(-4);
    expect(evaluate("2 ^ -2")).toBe(0.25);
    expect(evaluate("(-2) ^ 2")).toBe(4);
    expect(evaluate("--5 + -3")).toBe(2);
    expect(evaluate("10 % 3")).toBe(1);
    expect(evaluate("7 / 2")).toBe(3.5);
    expect(evaluate("1.5e2 + .5")).toBe(150.5);
  });

  it("resolves x, parameters and constants; identifiers are free variables only", () => {
    const parsed = parseExpression("amp * sin(x) + pi + e");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.identifiers).toEqual(["amp", "x"]);
      expect(parsed.evaluate({ amp: 2, x: Math.PI / 2 })).toBeCloseTo(2 + Math.PI + Math.E);
    }
    expect(evaluate("x", {})).toBeNaN();
    expect(evaluate("sqrt(-1)")).toBeNaN();
    expect(evaluate("1 / 0")).toBe(Number.POSITIVE_INFINITY);
  });

  it("supports every documented function", () => {
    expect(evaluate("sin(pi / 2)")).toBeCloseTo(1);
    expect(evaluate("cos(0) + tan(0)")).toBe(1);
    expect(evaluate("asin(1) + acos(1) + atan(1)")).toBeCloseTo(Math.PI / 2 + Math.PI / 4);
    expect(evaluate("exp(1)")).toBeCloseTo(Math.E);
    expect(evaluate("log(e)")).toBeCloseTo(1);
    expect(evaluate("log10(1000)")).toBe(3);
    expect(evaluate("sqrt(9) + abs(-2) + floor(1.9) + ceil(1.1)")).toBe(8);
    expect(evaluate("min(3, 1, 2) + max(3, 1, 2)")).toBe(4);
    expect(evaluate("pow(2, 10)")).toBe(1024);
    expect(evaluate("atan2(1, 1)")).toBeCloseTo(Math.PI / 4);
  });
});

describe("parseExpression rejects unsafe or malformed input", () => {
  it("never evals: injection attempts are parse errors", () => {
    for (const source of [
      "x; process.exit()",
      "__proto__",
      "constructor",
      "prototype",
      "x.__proto__",
      "process.exit()",
      "globalThis.process",
      "x = 1",
      "[1, 2][0]",
      "`template`",
      "'string'",
    ]) {
      expect(parseExpression(source).ok, source).toBe(false);
    }
    // A bare unknown name parses but cannot reach any global.
    expect(evaluate("globalThis", {})).toBeNaN();
  });

  it("reports position for malformed expressions", () => {
    for (const source of [
      "",
      "  ",
      "1 +",
      "(1 + 2",
      "1 2",
      "2x",
      "2(x)",
      "* 3",
      "sin()",
      "sin(1, 2)",
      "pow(1)",
      "foo(1)",
      "sin",
      "min()",
      "1 + )",
    ]) {
      const parsed = parseExpression(source);
      expect(parsed.ok, source).toBe(false);
      if (!parsed.ok) {
        expect(parsed.error.length).toBeGreaterThan(0);
        expect(parsed.position).toBeGreaterThanOrEqual(0);
        expect(parsed.position).toBeLessThanOrEqual(source.length);
      }
    }
  });

  it("caps length, nesting depth and node count", () => {
    expect(parseExpression("1+".repeat(1001) + "1").ok).toBe(false);
    expect(parseExpression("(".repeat(100) + "1" + ")".repeat(100)).ok).toBe(false);
    expect(parseExpression("-".repeat(100) + "1").ok).toBe(false);
    expect(parseExpression("1+".repeat(600) + "1").ok).toBe(false);
    expect(parseExpression("(".repeat(10) + "x" + ")".repeat(10)).ok).toBe(true);
  });
});

describe("validateScene expression checks", () => {
  const sceneWithPlot = (expression: string, parameters: unknown[] = []) => ({
    version: 1,
    id: "s",
    title: "S",
    size: { width: 800, height: 600 },
    parameters,
    timeline: { duration: 4, tracks: [] },
    nodes: [{ kind: "plot", id: "wave", expression, domain: [-3, 3] }],
  });

  it("flags unparseable expressions as bad_expression", () => {
    const result = validateScene(sceneWithPlot("sin(x +"));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.issues.map((i) => i.code)).toContain("bad_expression");
      expect(result.error.issues[0]?.path).toBe("nodes[0].expression");
    }
  });

  it("flags unknown identifiers but accepts x, constants, functions, declared params", () => {
    const unknown = validateScene(sceneWithPlot("amp * sin(x) + q"));
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      const messages = unknown.error.issues.map((i) => i.message).join(" ");
      expect(messages).toContain('"amp"');
      expect(messages).toContain('"q"');
      expect(unknown.error.issues.every((i) => i.code === "bad_expression")).toBe(true);
    }
    const declared = validateScene(
      sceneWithPlot("amp * sin(x) + pi", [
        { id: "amp", label: "Amp", kind: "number", min: 0, max: 3, default: 1 },
      ]),
    );
    expect(declared.ok).toBe(true);
  });
});
