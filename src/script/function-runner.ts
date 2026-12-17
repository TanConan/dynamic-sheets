import type { AssignmentTarget, Expression, Span, Statement } from "@/script/ast";
import { raise, ScriptException, scriptError, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import type { ParsedFunction } from "@/script/function-check";
import { typeOf, type Value } from "@/script/values";
import type { ResourceScope } from "@/script/variables";

export interface FunctionWorld extends ResourceScope {
  read(name: string): Result<Value> | undefined;
  write(name: string, value: Value, span: Span): void;
  random(): number;
}

export type RunArgument = { kind: "value"; value: Value } | { kind: "ref"; name: string };

export interface RunFailure {
  error: ScriptError;
  functionName: string;
  line: number;
}

export type RunResult = { ok: true } | ({ ok: false } & RunFailure);

type Binding = { kind: "value"; value: Value } | { kind: "ref"; name: string };

class FailedRun extends Error {
  constructor(readonly failure: RunFailure) {
    super(failure.error.code);
  }
}

export function runFunction(functions: ReadonlyMap<string, ParsedFunction>, name: string, args: readonly RunArgument[], world: FunctionWorld): RunResult {
  try {
    call(functions, name, args, world, { name, line: 1 });
    return { ok: true };
  } catch (exception) {
    if (exception instanceof FailedRun) {
      return { ok: false, ...exception.failure };
    }
    throw exception;
  }
}

interface Caller {
  name: string;
  line: number;
}

function call(functions: ReadonlyMap<string, ParsedFunction>, name: string, args: readonly RunArgument[], world: FunctionWorld, caller: Caller) {
  const called = functions.get(name);
  if (called === undefined) {
    throw new FailedRun({ error: scriptError("unknownFunction", { name }), functionName: caller.name, line: caller.line });
  }
  const parameters = new Map<string, Binding>(called.params.map((param, index): [string, Binding] => [param.name, bindingOf(args[index])]));
  new Run(functions, called, world).block(called.body.statements, [parameters]);
}

function bindingOf(argument: RunArgument | undefined): Binding {
  return argument ?? { kind: "value", value: false };
}

class Run {
  constructor(
    private readonly functions: ReadonlyMap<string, ParsedFunction>,
    private readonly current: ParsedFunction,
    private readonly world: FunctionWorld,
  ) {}

  block(statements: readonly Statement[], outer: readonly Map<string, Binding>[]) {
    const scopes = [...outer, new Map<string, Binding>()];
    for (const statement of statements) {
      try {
        this.statement(statement, scopes);
      } catch (exception) {
        if (exception instanceof ScriptException) {
          throw new FailedRun({ error: exception.error, functionName: this.current.name, line: statement.line });
        }
        throw exception;
      }
    }
  }

  private statement(statement: Statement, scopes: Map<string, Binding>[]) {
    switch (statement.kind) {
      case "let":
        scopes.at(-1)?.set(statement.name.name, { kind: "value", value: this.evaluate(statement.value, scopes) });
        return;
      case "assign":
        this.assign(statement, scopes);
        return;
      case "call":
        call(this.functions, statement.name.name, this.arguments(statement, scopes), this.world, { name: this.current.name, line: statement.line });
        return;
      case "if": {
        const branch = statement.branches.find((candidate) => this.condition(candidate.condition, scopes));
        const body = branch === undefined ? statement.otherwise : branch.body;
        if (body !== undefined) {
          this.block(body, scopes);
        }
        return;
      }
    }
  }

  private arguments(statement: Extract<Statement, { kind: "call" }>, scopes: Map<string, Binding>[]): RunArgument[] {
    const params = this.functions.get(statement.name.name)?.params ?? [];
    return statement.arguments.map((argument, index): RunArgument => {
      if (params[index]?.ref !== true) {
        return { kind: "value", value: this.evaluate(argument, scopes) };
      }
      if (argument.kind !== "identifier") {
        return raise("notAReference", { parameter: params[index]?.name ?? "" }, argument.span);
      }
      if (argument.sheet === true) {
        return { kind: "ref", name: argument.name };
      }
      const binding = this.binding(argument.name, scopes);
      return binding?.kind === "ref" ? binding : raise("notAReference", { parameter: params[index]?.name ?? "" }, argument.span);
    });
  }

  private condition(expression: Expression, scopes: Map<string, Binding>[]): boolean {
    const value = this.evaluate(expression, scopes);
    return typeof value === "boolean" ? value : raise("expectedType", { expected: "boolean", actual: typeOf(value) }, expression.span);
  }

  private assign(statement: Extract<Statement, { kind: "assign" }>, scopes: Map<string, Binding>[]) {
    const { target, operator, value } = statement;
    const next =
      operator === "="
        ? this.evaluate(value, scopes)
        : this.evaluate(
            {
              kind: "binary",
              operator: operator === "+=" ? "+" : operator === "-=" ? "-" : operator === "*=" ? "*" : "/",
              left: { kind: "literal", value: this.read(target, scopes), span: target.span },
              right: value,
              span: { start: target.span.start, end: value.span.end },
            },
            scopes,
          );
    if (target.sheet) {
      this.world.write(target.name, next, target.span);
      return;
    }
    const binding = this.binding(target.name, scopes);
    const scope = scopes.findLast((candidate) => candidate.has(target.name));
    if (binding?.kind === "ref") {
      this.world.write(binding.name, next, target.span);
    } else if (scope !== undefined) {
      scope.set(target.name, { kind: "value", value: next });
    } else {
      raise("unknownLocal", { name: target.name }, target.span);
    }
  }

  private read(target: AssignmentTarget, scopes: Map<string, Binding>[]): Value {
    const result = target.sheet ? this.world.read(target.name) : this.lookup(target.name, scopes);
    if (result === undefined) {
      return raise(target.sheet ? "unknownVariable" : "unknownLocal", { name: target.name }, target.span);
    }
    return result.ok ? result.value : raise("dependencyError", { name: target.name }, target.span);
  }

  private binding(name: string, scopes: readonly Map<string, Binding>[]) {
    return scopes.findLast((scope) => scope.has(name))?.get(name);
  }

  private lookup(name: string, scopes: readonly Map<string, Binding>[]): Result<Value> | undefined {
    const binding = this.binding(name, scopes);
    if (binding === undefined) {
      return undefined;
    }
    return binding.kind === "value" ? { ok: true, value: binding.value } : this.world.read(binding.name);
  }

  private evaluate(expression: Expression, scopes: Map<string, Binding>[]): Value {
    const scope: Scope = {
      lookup: (name) => this.lookup(name, scopes),
      lookupSheet: (name) => this.world.read(name),
      random: () => this.world.random(),
      hasResource: (tab, key) => this.world.hasResource(tab, key),
      tableOf: (key) => this.world.tableOf(key),
      styleOf: (key) => this.world.styleOf?.(key),
    };
    const result = evaluateExpression(expression, scope);
    if (!result.ok) {
      throw new ScriptException(result.error);
    }
    return result.value;
  }
}
