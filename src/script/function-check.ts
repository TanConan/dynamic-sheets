import { walkExpression, walkStatements, type Expression, type Statement } from "@/script/ast";
import { isBuiltinName } from "@/script/builtins";
import { scriptError, type ScriptError } from "@/script/errors";
import type { ParsedBody } from "@/script/function-body";
import { stronglyConnectedComponents } from "@/script/graph";
import { functionNameProblem } from "@/script/identifiers";
import { isReferenceTab, RESOURCE_REFERENCE_TABS, STYLE_TAB, TABLE_TAB } from "@/script/values";
import type { ResourceScope } from "@/script/variables";

export interface FunctionParameter {
  name: string;
  ref: boolean;
}

export interface FunctionSignature {
  name: string;
  params: readonly FunctionParameter[];
}

export interface ParsedFunction extends FunctionSignature {
  body: ParsedBody;
}

export interface FunctionContext extends ResourceScope {
  functions: ReadonlyMap<string, FunctionSignature>;
  isSheetVariable(name: string): boolean;
  isAssignable(name: string): boolean;
}

type Binding = "value" | "ref" | "local";

type Scopes = readonly ReadonlyMap<string, Binding>[];

export function checkFunctions(functions: readonly ParsedFunction[], context: FunctionContext): Map<string, ScriptError[]> {
  const errors = new Map(functions.map((parsed) => [parsed.name, [...parsed.body.errors, ...parameterErrors(parsed), ...statementErrors(parsed, context)]]));
  for (const [name, error] of recursionErrors(functions)) {
    errors.get(name)?.push(error);
  }
  return errors;
}

export function calledFunctions(statements: readonly Statement[]): Extract<Statement, { kind: "call" }>[] {
  const calls: Extract<Statement, { kind: "call" }>[] = [];
  walkStatements(statements, (statement) => {
    if (statement.kind === "call") {
      calls.push(statement);
    }
  });
  return calls;
}

function parameterErrors({ params }: FunctionSignature): ScriptError[] {
  return params.flatMap((param, index) => {
    const problem = functionNameProblem(param.name);
    if (problem !== undefined) {
      return [problem];
    }
    return params.findIndex((other) => other.name === param.name) < index ? [scriptError("duplicateDeclaration", { name: param.name })] : [];
  });
}

function statementErrors({ params, body }: ParsedFunction, context: FunctionContext): ScriptError[] {
  const errors: ScriptError[] = [];
  const parameters = new Map(params.map((param): [string, Binding] => [param.name, param.ref ? "ref" : "value"]));
  checkBlock(body.statements, [parameters], context, errors);
  return errors;
}

function bindingOf(scopes: Scopes, name: string): Binding | undefined {
  return scopes.findLast((scope) => scope.has(name))?.get(name);
}

function checkBlock(statements: readonly Statement[], outer: Scopes, context: FunctionContext, errors: ScriptError[]) {
  const scope = new Map<string, Binding>();
  const scopes = [...outer, scope];
  for (const statement of statements) {
    switch (statement.kind) {
      case "let": {
        checkExpression(statement.value, scopes, context, errors);
        const { name, span } = statement.name;
        const problem = functionNameProblem(name);
        if (problem !== undefined) {
          errors.push({ ...problem, span });
        } else if (bindingOf(scopes, name) !== undefined) {
          errors.push(scriptError("shadowedName", { name }, span));
        }
        scope.set(name, "local");
        break;
      }
      case "assign":
        checkExpression(statement.value, scopes, context, errors);
        checkTarget(statement.target, scopes, context, errors);
        break;
      case "call":
        checkCall(statement, scopes, context, errors);
        break;
      case "if":
        for (const branch of statement.branches) {
          checkExpression(branch.condition, scopes, context, errors);
          checkBlock(branch.body, scopes, context, errors);
        }
        checkBlock(statement.otherwise ?? [], scopes, context, errors);
        break;
    }
  }
}

function checkTarget(target: Extract<Statement, { kind: "assign" }>["target"], scopes: Scopes, context: FunctionContext, errors: ScriptError[]) {
  const { name, span } = target;
  if (target.sheet) {
    const error = sheetTargetError(name, context);
    if (error !== undefined) {
      errors.push({ ...error, span });
    }
    return;
  }
  const binding = bindingOf(scopes, name);
  if (binding === undefined) {
    errors.push(scriptError("unknownLocal", { name }, span));
  } else if (binding === "value") {
    errors.push(scriptError("valueParameterAssigned", { name }, span));
  }
}

function sheetTargetError(name: string, context: FunctionContext): ScriptError | undefined {
  if (!context.isSheetVariable(name)) {
    return scriptError("unknownVariable", { name });
  }
  return context.isAssignable(name) ? undefined : scriptError("notAssignable", { name });
}

function checkCall(statement: Extract<Statement, { kind: "call" }>, scopes: Scopes, context: FunctionContext, errors: ScriptError[]) {
  const { name, span } = statement.name;
  const called = context.functions.get(name);
  if (called === undefined) {
    errors.push(scriptError("unknownFunction", { name }, span));
    statement.arguments.forEach((argument) => checkExpression(argument, scopes, context, errors));
    return;
  }
  if (called.params.length !== statement.arguments.length) {
    errors.push(scriptError("invalidArgumentCount", { name, expected: called.params.length }, statement.span));
  }
  statement.arguments.forEach((argument, index) => {
    const param = called.params[index];
    if (param?.ref === true) {
      checkReferenceArgument(argument, param.name, scopes, context, errors);
    } else {
      checkExpression(argument, scopes, context, errors);
    }
  });
}

function checkReferenceArgument(argument: Expression, parameter: string, scopes: Scopes, context: FunctionContext, errors: ScriptError[]) {
  if (argument.kind !== "identifier") {
    errors.push(scriptError("notAReference", { parameter }, argument.span));
    return;
  }
  if (argument.sheet === true) {
    const error = sheetTargetError(argument.name, context);
    if (error !== undefined) {
      errors.push({ ...error, span: argument.span });
    }
    return;
  }
  const binding = bindingOf(scopes, argument.name);
  if (binding === undefined) {
    errors.push(scriptError("unknownLocal", { name: argument.name }, argument.span));
  } else if (binding !== "ref") {
    errors.push(scriptError("notAReference", { parameter }, argument.span));
  }
}

function checkExpression(expression: Expression, scopes: Scopes, context: FunctionContext, errors: ScriptError[]) {
  walkExpression(expression, (node) => {
    switch (node.kind) {
      case "identifier":
        if (node.sheet === true) {
          if (!context.isSheetVariable(node.name)) {
            errors.push(scriptError("unknownVariable", { name: node.name }, node.span));
          }
        } else if (bindingOf(scopes, node.name) === undefined) {
          errors.push(scriptError("unknownLocal", { name: node.name }, node.span));
        }
        break;
      case "reference":
        if (node.tab === STYLE_TAB) {
          if (context.styleOf?.(node.key) === undefined) {
            errors.push(scriptError("unknownResource", { tab: node.tab, key: node.key }, node.span));
          }
        } else if (!isReferenceTab(node.tab)) {
          errors.push(scriptError("unknownResourceTab", { tab: node.tab, tabs: RESOURCE_REFERENCE_TABS.map((tab) => `#${tab}`).join(", ") }, node.tabSpan));
        } else if (!context.hasResource(node.tab, node.key)) {
          errors.push(scriptError("unknownResource", { tab: node.tab, key: node.key }, node.span));
        }
        break;
      case "lookup":
        if (context.tableOf(node.table) === undefined) {
          errors.push(scriptError("unknownResource", { tab: TABLE_TAB, key: node.table }, node.tableSpan));
        }
        break;
      case "call":
        if (!isBuiltinName(node.name)) {
          errors.push(scriptError("unknownFunction", { name: node.name }, node.span));
        }
        break;
      default:
        break;
    }
  });
}

function recursionErrors(functions: readonly ParsedFunction[]): [string, ScriptError][] {
  const byName = new Map(functions.map((parsed) => [parsed.name, parsed]));
  const callsOf = (name: string) => calledFunctions(byName.get(name)?.body.statements ?? []);
  const calleesOf = (name: string) => [...new Set(callsOf(name).map((call) => call.name.name))].filter((callee) => byName.has(callee));
  return stronglyConnectedComponents(byName.keys(), calleesOf).flatMap((component) => {
    const [only] = component;
    if (component.length === 1 && (only === undefined || !calleesOf(only).includes(only))) {
      return [];
    }
    const members = new Set(component);
    const names = component.toSorted().join(", ");
    return component.map((name): [string, ScriptError] => {
      const call = callsOf(name).find((candidate) => members.has(candidate.name.name));
      return [name, scriptError("recursion", { names }, call?.name.span)];
    });
  });
}
