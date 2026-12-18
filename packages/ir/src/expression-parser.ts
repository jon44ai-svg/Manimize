import {
  ADD_OPERATORS,
  EXPRESSION_CONSTANTS,
  EXPRESSION_FUNCTIONS,
  MAX_EXPRESSION_DEPTH,
  MAX_EXPRESSION_NODES,
  MULTIPLY_OPERATORS,
  RESERVED_IDENTIFIERS,
  type EvaluateExpression,
} from "./expression-grammar.js";

/**
 * Recursive-descent parser compiling an expression to a closure.
 * Precedence: + - < * / % < unary - < ^ ** (right-associative, binds
 * tighter than unary minus: -2^2 = -4, 2^-2 = 0.25). No implicit
 * multiplication, property access, or assignment — anything outside
 * the grammar is a ParseFailure with a character position.
 */

export class ParseFailure extends Error {
  readonly position: number;
  constructor(message: string, position: number) {
    super(message);
    this.position = position;
  }
}

const NUMBER_PATTERN = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*/;

export class ExpressionParser {
  readonly identifiers = new Set<string>();
  private readonly source: string;
  private index = 0;
  private depth = 0;
  private nodes = 0;

  constructor(source: string) {
    this.source = source;
  }

  parse(): EvaluateExpression {
    const evaluate = this.parseAddSub();
    this.skipSpaces();
    if (this.index < this.source.length) this.fail(`unexpected "${this.source[this.index]}"`);
    return evaluate;
  }

  private fail(message: string, position: number = this.index): never {
    throw new ParseFailure(message, position);
  }

  private skipSpaces(): void {
    while (/\s/.test(this.source[this.index] ?? "")) this.index += 1;
  }

  private peek(): string | undefined {
    this.skipSpaces();
    return this.source[this.index];
  }

  private consume(text: string): boolean {
    this.skipSpaces();
    if (!this.source.startsWith(text, this.index)) return false;
    this.index += text.length;
    return true;
  }

  private expect(text: string): void {
    if (!this.consume(text)) this.fail(`expected "${text}"`);
  }

  private countNode(): void {
    this.nodes += 1;
    if (this.nodes > MAX_EXPRESSION_NODES) {
      this.fail(`expression too complex (over ${MAX_EXPRESSION_NODES} nodes)`);
    }
  }

  private descend<T>(inner: () => T): T {
    this.depth += 1;
    if (this.depth > MAX_EXPRESSION_DEPTH) {
      this.fail(`expression nested too deeply (over ${MAX_EXPRESSION_DEPTH})`);
    }
    const result = inner();
    this.depth -= 1;
    return result;
  }

  private parseBinaryLevel(
    nextLevel: () => EvaluateExpression,
    operators: ReadonlyMap<string, (a: number, b: number) => number>,
  ): EvaluateExpression {
    let left = nextLevel();
    for (;;) {
      const apply = operators.get(this.peek() ?? "");
      if (apply === undefined) return left;
      this.index += 1;
      const right = nextLevel();
      const captured = left;
      this.countNode();
      left = (vars) => apply(captured(vars), right(vars));
    }
  }

  private parseAddSub(): EvaluateExpression {
    return this.parseBinaryLevel(() => this.parseMulDiv(), ADD_OPERATORS);
  }

  private parseMulDiv(): EvaluateExpression {
    return this.parseBinaryLevel(() => this.parseUnary(), MULTIPLY_OPERATORS);
  }

  private parseUnary(): EvaluateExpression {
    if (this.consume("-")) {
      const operand = this.descend(() => this.parseUnary());
      this.countNode();
      return (vars) => -operand(vars);
    }
    if (this.consume("+")) return this.descend(() => this.parseUnary());
    return this.parsePower();
  }

  private parsePower(): EvaluateExpression {
    const base = this.parsePrimary();
    if (!this.consume("**") && !this.consume("^")) return base;
    const exponent = this.descend(() => this.parseUnary());
    this.countNode();
    return (vars) => Math.pow(base(vars), exponent(vars));
  }

  private parsePrimary(): EvaluateExpression {
    const char = this.peek();
    if (char === undefined) this.fail("unexpected end of expression");
    if (char === "(") {
      this.index += 1;
      const inner = this.descend(() => this.parseAddSub());
      this.expect(")");
      return inner;
    }
    if (/[0-9.]/.test(char)) {
      const match = NUMBER_PATTERN.exec(this.source.slice(this.index));
      if (match === null) this.fail("invalid number");
      this.index += match[0].length;
      const value = Number(match[0]);
      this.countNode();
      return () => value;
    }
    if (/[A-Za-z_]/.test(char)) return this.parseName();
    return this.fail(`unexpected "${char}"`);
  }

  private parseName(): EvaluateExpression {
    const start = this.index;
    const match = NAME_PATTERN.exec(this.source.slice(this.index));
    if (match === null) this.fail("invalid identifier", start);
    const name = match[0];
    this.index += name.length;
    if (RESERVED_IDENTIFIERS.has(name)) this.fail(`identifier "${name}" is reserved`, start);
    if (this.peek() === "(") return this.parseCall(name, start);
    const constant = EXPRESSION_CONSTANTS.get(name);
    if (constant !== undefined) {
      this.countNode();
      return () => constant;
    }
    if (EXPRESSION_FUNCTIONS.has(name)) {
      this.fail(`function "${name}" must be called with arguments`, start);
    }
    this.identifiers.add(name);
    this.countNode();
    return (vars) => (Object.hasOwn(vars, name) ? (vars[name] ?? Number.NaN) : Number.NaN);
  }

  private parseCall(name: string, start: number): EvaluateExpression {
    const def = EXPRESSION_FUNCTIONS.get(name);
    if (def === undefined) this.fail(`unknown function "${name}"`, start);
    this.expect("(");
    const args: EvaluateExpression[] = [];
    if (this.peek() !== ")") {
      for (;;) {
        args.push(this.descend(() => this.parseAddSub()));
        if (!this.consume(",")) break;
      }
    }
    this.expect(")");
    if (args.length < def.minArgs || args.length > def.maxArgs) {
      const wanted = def.minArgs === def.maxArgs ? `${def.minArgs}` : `at least ${def.minArgs}`;
      this.fail(`function "${name}" takes ${wanted} argument(s), got ${args.length}`, start);
    }
    this.countNode();
    return (vars) => def.apply(args.map((arg) => arg(vars)));
  }
}
