import {
  fixedValueOf,
  type AssignmentOperator,
  type BinaryOperator,
  type Declaration,
  type Expression,
  type FunctionLine,
  type Interpolation,
  type MapEntry,
  type OptionEntry,
  type Span,
  type SpannedName,
} from "@/script/ast";
import { capture, raise, type Result } from "@/script/errors";
import { tokenize, type Operator, type Token } from "@/script/lexer";
import { isOptionName } from "@/script/options";
import { parseTemplateString } from "@/script/template";
import { TABLE_TAB } from "@/script/values";

const BINARY_BINDING_POWERS: Partial<Record<Operator, number>> = {
  "||": 2,
  "&&": 3,
  "==": 4,
  "!=": 4,
  "<": 5,
  "<=": 5,
  ">": 5,
  ">=": 5,
  "+": 6,
  "-": 6,
  "*": 7,
  "/": 7,
  "%": 7,
};

const ASSIGNMENT_OPERATORS: readonly Operator[] = ["=", "+=", "-=", "*=", "/="];

export const STATEMENT_KEYWORDS = ["let", "if", "else"] as const;

const CONDITIONAL_BINDING_POWER = 1;
const UNARY_BINDING_POWER = 8;

export interface ParseContext {
  sheetVariables: boolean;
  controls: boolean;
}

const EXPRESSION_CONTEXT: ParseContext = { sheetVariables: false, controls: false };

export function parseExpression(source: string, offset = 0, context = EXPRESSION_CONTEXT): Result<Expression> {
  return capture(() => {
    const parser = new Parser(tokenize(source, offset), context);
    const expression = parser.parseExpression();
    parser.expectEnd();
    return expression;
  });
}

export function parseInterpolation(source: string, offset = 0, context = EXPRESSION_CONTEXT): Result<Interpolation> {
  return capture(() => {
    const parser = new Parser(tokenize(source, offset), context);
    const interpolation = parser.parseInterpolation();
    parser.expectEnd();
    return interpolation;
  });
}

export function parseDeclaration(source: string, offset = 0, context = EXPRESSION_CONTEXT): Result<Declaration> {
  return capture(() => {
    const parser = new Parser(tokenize(source, offset), context);
    const declaration = parser.parseDeclaration({ start: offset, end: offset + source.length });
    parser.expectEnd();
    return declaration;
  });
}

export function parseFunctionLine(source: string, offset = 0): Result<FunctionLine> {
  return capture(() => {
    const parser = new Parser(tokenize(source, offset), { sheetVariables: true, controls: false });
    const line = parser.parseFunctionLine();
    parser.expectEnd();
    return line;
  });
}

class Parser {
  private position = 0;

  private readonly sheetVariables: boolean;

  constructor(
    private readonly tokens: Token[],
    private readonly context: ParseContext,
  ) {
    this.sheetVariables = context.sheetVariables;
  }

  parseFunctionLine(): FunctionLine {
    const first = this.peek();
    if (this.isOperator(first, "}")) {
      this.next();
      if (this.peek().kind === "end") {
        return { kind: "close" };
      }
      this.expectKeyword("else");
      if (this.isKeyword(this.peek(), "if")) {
        this.next();
        return { kind: "else-if", condition: this.parseOpeningCondition() };
      }
      this.expectOperator("{");
      return { kind: "else" };
    }
    if (this.isKeyword(first, "if")) {
      this.next();
      return { kind: "if", condition: this.parseOpeningCondition() };
    }
    if (this.isKeyword(first, "let")) {
      this.next();
      const name = spannedName(this.expectIdentifier());
      this.expectOperator("=");
      return { kind: "let", name, value: this.parseExpression() };
    }
    const assignment = this.parseAssignment();
    if (assignment !== undefined) {
      return assignment;
    }
    const expression = this.parseExpression();
    if (expression.kind !== "call") {
      return raise("invalidStatement", {}, expression.span);
    }
    const nameSpan = { start: expression.span.start, end: expression.span.start + expression.name.length };
    return { kind: "call", name: { name: expression.name, span: nameSpan }, arguments: expression.arguments };
  }

  private parseAssignment(): FunctionLine | undefined {
    const first = this.peek();
    const sheet = this.isOperator(first, "@");
    const name = this.tokens[this.position + (sheet ? 1 : 0)] ?? this.endToken();
    const operator = this.tokens[this.position + (sheet ? 2 : 1)] ?? this.endToken();
    if (name.kind !== "identifier" || operator.kind !== "operator" || !ASSIGNMENT_OPERATORS.includes(operator.text)) {
      return undefined;
    }
    this.position += sheet ? 3 : 2;
    return {
      kind: "assign",
      target: { name: name.text, span: name.span, sheet },
      operator: operator.text as AssignmentOperator,
      operatorSpan: operator.span,
      value: this.parseExpression(),
    };
  }

  private parseOpeningCondition(): Expression {
    this.expectOperator("(");
    const condition = this.parseExpression();
    this.expectOperator(")");
    this.expectOperator("{");
    return condition;
  }

  private isKeyword(token: Token, keyword: (typeof STATEMENT_KEYWORDS)[number]) {
    return token.kind === "identifier" && token.text === keyword;
  }

  private expectKeyword(keyword: (typeof STATEMENT_KEYWORDS)[number]) {
    const token = this.next();
    return this.isKeyword(token, keyword) ? token : unexpected(token);
  }

  parseInterpolation(): Interpolation {
    const expression = this.parseExpression();
    return this.consumeOperator(";") ? { expression, options: this.parseOptions() } : { expression };
  }

  parseDeclaration(span: Span): Declaration {
    const name = this.peek();
    if (name.kind === "identifier" && this.isOperator(this.tokens[this.position + 1] ?? this.endToken(), "=")) {
      this.position += 2;
      const expression = this.parseExpression();
      if (!this.consumeOperator(";")) {
        return { name: name.text, nameSpan: name.span, expression };
      }
      return { name: name.text, nameSpan: name.span, expression, options: this.parseOptions() };
    }
    return this.parseAnonymousDeclaration(span);
  }

  private parseAnonymousDeclaration(span: Span): Declaration {
    if (this.peek().kind === "end" || this.isOperator(this.peek(), "=")) {
      raise("invalidDeclaration", {}, span);
    }
    const expression = this.parseExpression();
    if (fixedValueOf(expression) === undefined) {
      raise("invalidDeclaration", {}, span);
    }
    if (!this.consumeOperator(";")) {
      if (this.peek().kind === "end") {
        raise("anonymousControlNeedsSemicolon", {}, span);
      }
      this.expectEnd();
    }
    return { expression, options: this.parseOptions() };
  }

  private parseOptions(): OptionEntry[] {
    const options: OptionEntry[] = [];
    while (this.peek().kind !== "end") {
      options.push(this.parseOption());
      if (!this.consumeOperator(",")) {
        break;
      }
    }
    return options;
  }

  private parseOption(): OptionEntry {
    if (!this.startsNamedOption()) {
      const expression = this.parseExpression();
      return { kind: "map", expression, span: expression.span };
    }
    const { name, span } = this.parseKey();
    if (!this.consumeOperator(":")) {
      return { kind: "option", name, nameSpan: span, span };
    }
    const value = this.parseExpression();
    return { kind: "option", name, nameSpan: span, value, span: { start: span.start, end: this.lastSpan().end } };
  }

  private startsNamedOption() {
    const token = this.peek();
    const following = this.tokens[this.position + 1] ?? this.endToken();
    if (token.kind !== "identifier" && token.kind !== "string") {
      return false;
    }
    if (this.isOperator(following, ":")) {
      return true;
    }
    const ends = following.kind === "end" || this.isOperator(following, ",");
    return ends && (token.kind === "string" || isOptionName(token.text));
  }

  parseExpression(minBindingPower = 0): Expression {
    const start = this.position;
    let left = this.parsePrefix();

    for (;;) {
      const token = this.peek();
      if (token.kind !== "operator") {
        return left;
      }

      if (token.text === "?") {
        if (CONDITIONAL_BINDING_POWER <= minBindingPower) {
          return left;
        }
        this.next();
        const consequent = this.parseExpression();
        this.expectOperator(":");
        const alternate = this.parseExpression(CONDITIONAL_BINDING_POWER - 1);
        left = { kind: "conditional", condition: left, consequent, alternate, span: this.spanSince(start) };
        continue;
      }

      const bindingPower = BINARY_BINDING_POWERS[token.text];
      if (bindingPower === undefined || bindingPower <= minBindingPower) {
        return left;
      }
      this.next();
      const right = this.parseExpression(bindingPower);
      left = { kind: "binary", operator: token.text as BinaryOperator, left, right, span: this.spanSince(start) };
    }
  }

  expectEnd() {
    const token = this.peek();
    if (token.kind !== "end") {
      raise("unexpectedToken", { token: token.text }, token.span);
    }
  }

  private parsePrefix(): Expression {
    const start = this.position;
    let expression = this.parsePrimary();
    for (;;) {
      if (this.consumeOperator(".")) {
        const key = this.expectWord();
        const keyLiteral: Expression = { kind: "literal", value: key.text, span: key.span };
        expression = { kind: "access", target: expression, key: keyLiteral, span: this.spanSince(start) };
      } else if (this.consumeOperator("[")) {
        const key = this.parseExpression();
        this.expectOperator("]");
        expression = { kind: "access", target: expression, key, span: this.spanSince(start) };
      } else {
        return expression;
      }
    }
  }

  private templateString(token: Extract<Token, { kind: "string" }>): Expression {
    const template = parseTemplateString(token.value, token.span.start + 1, {
      allowDeclarations: this.context.controls,
      sheetVariables: this.context.sheetVariables,
    });
    return { kind: "template", template, span: token.span };
  }

  private parsePrimary(): Expression {
    const token = this.next();

    switch (token.kind) {
      case "string":
        return token.template === true ? this.templateString(token) : { kind: "literal", value: token.value, span: token.span };
      case "number":
      case "boolean":
        return { kind: "literal", value: token.value, span: token.span };
      case "identifier":
        return this.isOperator(this.peek(), "(") ? this.parseCall(token) : { kind: "identifier", name: token.text, span: token.span };
      case "end":
        return raise("unexpectedEnd", {}, token.span);
      case "operator":
        return this.parseOperatorPrefix(token);
    }
  }

  private parseOperatorPrefix(token: Extract<Token, { kind: "operator" }>): Expression {
    if (token.text === "(") {
      const expression = this.parseExpression();
      this.expectOperator(")");
      return expression;
    }
    if (token.text === "{") {
      return this.parseMap(token);
    }
    if (token.text === "#") {
      return this.parseReference(token);
    }
    if (token.text === "@") {
      if (!this.sheetVariables) {
        return raise("sheetVariableOutsideFunction", {}, token.span);
      }
      const name = this.expectIdentifier();
      return { kind: "identifier", name: name.text, span: joinSpans(token.span, name.span), sheet: true };
    }
    if (token.text === "!" || token.text === "-") {
      const operand = this.parseExpression(UNARY_BINDING_POWER);
      return { kind: "unary", operator: token.text, operand, span: { start: token.span.start, end: this.lastSpan().end } };
    }
    return raise("unexpectedToken", { token: token.text }, token.span);
  }

  private parseReference(hash: Token): Expression {
    const tab = this.expectIdentifier();
    this.expectOperator(".");
    const key = this.expectWord();
    if (tab.text === TABLE_TAB && (this.isOperator(this.peek(), ".") || this.isOperator(this.peek(), "["))) {
      return this.parseLookup(hash, key);
    }
    return {
      kind: "reference",
      tab: tab.text,
      key: key.text,
      tabSpan: joinSpans(hash.span, tab.span),
      keySpan: key.span,
      span: joinSpans(hash.span, key.span),
    };
  }

  private parseLookup(hash: Token, key: Extract<Token, { kind: "identifier" | "boolean" }>): Expression {
    const tableSpan = joinSpans(hash.span, key.span);
    const column = this.consumeOperator(".") ? spannedName(this.expectWord()) : undefined;
    const open = this.peek();
    if (!this.isOperator(open, "[")) {
      return raise("tableNeedsLookup", { table: key.text }, joinSpans(hash.span, this.lastSpan()));
    }
    this.next();
    const keyColumn =
      this.peek().kind === "identifier" && this.isOperator(this.tokens[this.position + 1] ?? this.endToken(), ":") ? spannedName(this.next()) : undefined;
    if (keyColumn !== undefined) {
      this.next();
    }
    const lookupKey = this.parseExpression();
    const closing = this.expectOperator("]");
    return {
      kind: "lookup",
      table: key.text,
      tableSpan,
      keySpan: key.span,
      ...(column === undefined ? {} : { column }),
      ...(keyColumn === undefined ? {} : { keyColumn }),
      key: lookupKey,
      open: open.span,
      span: joinSpans(hash.span, closing.span),
    };
  }

  private parseMap(opening: Token): Expression {
    const entries: MapEntry[] = [];
    while (!this.isOperator(this.peek(), "}")) {
      const entry = this.parseMapEntry();
      if (entries.some((existing) => existing.key === entry.key)) {
        raise("duplicateKey", { key: entry.key }, entry.keySpan);
      }
      entries.push(entry);
      if (!this.consumeOperator(",")) {
        break;
      }
    }
    const closing = this.expectOperator("}");
    return { kind: "map", entries, span: joinSpans(opening.span, closing.span) };
  }

  private parseMapEntry(): MapEntry {
    const { name, span } = this.parseKey();
    const value: Expression = this.consumeOperator(":") ? this.parseExpression() : { kind: "literal", value: name, span };
    return { key: name, keySpan: span, value };
  }

  private parseKey(): { name: string; span: Span } {
    const token = this.next();
    if (token.kind === "string" && token.template === true) {
      return raise("unexpectedToken", { token: token.text }, token.span);
    }
    if (token.kind === "identifier" || token.kind === "string") {
      return { name: token.kind === "string" ? token.value : token.text, span: token.span };
    }
    return unexpected(token);
  }

  private parseCall(name: Extract<Token, { kind: "identifier" }>): Expression {
    this.next();
    const args: Expression[] = [];

    if (!this.isOperator(this.peek(), ")")) {
      do {
        args.push(this.parseExpression());
      } while (this.consumeOperator(","));
    }

    const closing = this.expectOperator(")");
    return { kind: "call", name: name.text, arguments: args, span: joinSpans(name.span, closing.span) };
  }

  private spanSince(startPosition: number): Span {
    return { start: this.tokens[startPosition]?.span.start ?? 0, end: this.lastSpan().end };
  }

  private lastSpan(): Span {
    return this.tokens[this.position - 1]?.span ?? { start: 0, end: 0 };
  }

  private peek(): Token {
    return this.tokens[this.position] ?? this.endToken();
  }

  private next(): Token {
    const token = this.peek();
    if (token.kind !== "end") {
      this.position++;
    }
    return token;
  }

  private endToken(): Token {
    const last = this.tokens.at(-1);
    return { kind: "end", text: "", span: last?.span ?? { start: 0, end: 0 } };
  }

  private isOperator(token: Token, operator: Operator) {
    return token.kind === "operator" && token.text === operator;
  }

  private consumeOperator(operator: Operator) {
    if (this.isOperator(this.peek(), operator)) {
      this.next();
      return true;
    }
    return false;
  }

  private expectOperator(operator: Operator): Token {
    const token = this.next();
    return this.isOperator(token, operator) ? token : unexpected(token);
  }

  private expectIdentifier(): Extract<Token, { kind: "identifier" }> {
    const token = this.next();
    return token.kind === "identifier" ? token : unexpected(token);
  }

  private expectWord(): Extract<Token, { kind: "identifier" | "boolean" }> {
    const token = this.next();
    return token.kind === "identifier" || token.kind === "boolean" ? token : unexpected(token);
  }
}

function unexpected(token: Token): never {
  return token.kind === "end" ? raise("unexpectedEnd", {}, token.span) : raise("unexpectedToken", { token: token.text }, token.span);
}

function spannedName(token: Token): SpannedName {
  return { name: token.text, span: token.span };
}

function joinSpans(first: Span, second: Span): Span {
  return { start: first.start, end: second.end };
}
