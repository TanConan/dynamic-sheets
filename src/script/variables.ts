import { collectDependencies, styleDependency, walkExpression, type Expression } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { stronglyConnectedComponents } from "@/script/graph";
import { isReservedName, isValidIdentifier } from "@/script/identifiers";
import { entrySpans, styleOfValue } from "@/script/style";
import { parseTemplateCell, renderTemplateToValue, templateDependencies, templateExpressions, type Template } from "@/script/template";
import { STYLE_TAB, type Value } from "@/script/values";

export type VariableSource = { kind: "value"; value: Value } | { kind: "expression"; expression: Expression } | { kind: "template"; template: Template };

export interface VariableDefinition<Origin = unknown> {
  name: string;
  source: VariableSource;
  origin: Origin;
}

export interface Variable<Origin = unknown> {
  name: string;
  definitions: VariableDefinition<Origin>[];
  dependencies: string[];
  result: Result<Value>;
}

export interface Evaluation<Origin = unknown> extends Scope {
  variables: ReadonlyMap<string, Variable<Origin>>;
  styles: ReadonlyMap<string, Result<Value>>;
}

export type ResourceScope = Pick<Scope, "hasResource" | "tableOf" | "styleOf">;

export type NamedStyles = ReadonlyMap<string, Result<Expression>>;

export function evaluateVariables<Origin>(
  definitions: readonly VariableDefinition<Origin>[],
  resources: ResourceScope,
  styles: NamedStyles = new Map(),
): Evaluation<Origin> {
  const definitionsByName = Map.groupBy(definitions, (definition) => definition.name);
  const dependenciesByName = new Map<string, string[]>();
  const results = new Map<string, Result<Value>>();
  const evaluable = new Map<string, EvaluableSource>();

  for (const [name, namedDefinitions] of definitionsByName) {
    dependenciesByName.set(name, [
      ...new Set(
        namedDefinitions.flatMap((definition) => [
          ...sourceDependencies(definition.source),
          ...tableDependencies(sourceExpressions(definition.source), resources.tableOf),
        ]),
      ),
    ]);

    const error = definitionError(name, namedDefinitions);
    const [definition] = namedDefinitions;
    if (error !== undefined) {
      results.set(name, failure(error));
    } else if (definition !== undefined) {
      evaluable.set(name, definition.source);
    }
  }

  for (const [key, parsed] of styles) {
    const node = styleDependency(key);
    if (parsed.ok) {
      dependenciesByName.set(node, [...new Set([...collectDependencies(parsed.value), ...tableDependencies([parsed.value], resources.tableOf)])]);
      evaluable.set(node, { kind: "style", expression: parsed.value });
    } else {
      results.set(node, parsed);
    }
  }

  const scope: Scope = {
    lookup: (name) => results.get(name),
    hasResource: resources.hasResource,
    tableOf: resources.tableOf,
    styleOf: (key) => (styles.has(key) ? (results.get(styleDependency(key)) ?? failure(scriptError("unknownResource", { tab: STYLE_TAB, key }))) : undefined),
  };
  const evaluableDependencies = (name: string) => (dependenciesByName.get(name) ?? []).filter((dependency) => evaluable.has(dependency));

  for (const component of stronglyConnectedComponents(evaluable.keys(), evaluableDependencies)) {
    const [name] = component;
    if (name === undefined) {
      continue;
    }

    if (component.length > 1 || evaluableDependencies(name).includes(name)) {
      const cycle = failure(scriptError("cycle", { names: component.toSorted().join(", ") }));
      component.forEach((member) => results.set(member, cycle));
      continue;
    }

    const source = evaluable.get(name);
    if (source !== undefined) {
      results.set(name, evaluateSource(source, scope));
    }
  }

  const variables = new Map<string, Variable<Origin>>();
  for (const [name, namedDefinitions] of definitionsByName) {
    variables.set(name, {
      name,
      definitions: namedDefinitions,
      dependencies: dependenciesByName.get(name) ?? [],
      result: results.get(name) ?? failure(scriptError("unknownVariable", { name })),
    });
  }

  const styleResults = new Map(
    [...styles.keys()].map((key) => [key, results.get(styleDependency(key)) ?? failure(scriptError("unknownResource", { tab: STYLE_TAB, key }))]),
  );
  return { ...scope, variables, styles: styleResults };
}

function definitionError(name: string, definitions: readonly VariableDefinition<unknown>[]): ScriptError | undefined {
  if (!isValidIdentifier(name)) {
    return scriptError("invalidName", { name });
  }
  if (isReservedName(name)) {
    return scriptError("reservedName", { name });
  }
  if (definitions.length > 1) {
    return scriptError("duplicateDeclaration", { name });
  }
  return undefined;
}

function sourceDependencies(source: VariableSource): string[] {
  switch (source.kind) {
    case "value":
      return [];
    case "expression":
      return collectDependencies(source.expression);
    case "template":
      return templateDependencies(source.template);
  }
}

function sourceExpressions(source: VariableSource): readonly Expression[] {
  switch (source.kind) {
    case "value":
      return [];
    case "expression":
      return [source.expression];
    case "template":
      return templateExpressions(source.template);
  }
}

function tableDependencies(expressions: readonly Expression[], tableOf: Scope["tableOf"], visited = new Set<string>()): string[] {
  const dependencies: string[] = [];
  for (const expression of expressions) {
    walkExpression(expression, (node) => {
      if (node.kind !== "lookup" || visited.has(node.table)) {
        return;
      }
      visited.add(node.table);
      const table = tableOf(node.table);
      table?.columns.forEach((column, index) => {
        if (column.type !== "template") {
          return;
        }
        for (const row of table.rows) {
          const cell = row[index];
          if (typeof cell === "string") {
            const template = parseTemplateCell(cell);
            dependencies.push(...templateDependencies(template), ...tableDependencies(templateExpressions(template), tableOf, visited));
          }
        }
      });
    });
  }
  return dependencies;
}

type EvaluableSource = VariableSource | { kind: "style"; expression: Expression };

function evaluateSource(source: EvaluableSource, scope: Scope): Result<Value> {
  switch (source.kind) {
    case "value":
      return success(source.value);
    case "expression":
      return evaluateExpression(source.expression, scope);
    case "template":
      return renderTemplateToValue(source.template, scope);
    case "style":
      return evaluateNamedStyle(source.expression, scope);
  }
}

function evaluateNamedStyle(expression: Expression, scope: Scope): Result<Value> {
  const result = evaluateExpression(expression, scope);
  if (!result.ok) {
    return result;
  }
  const style = styleOfValue(result.value, expression.span, entrySpans(expression));
  return style.ok ? result : style;
}
