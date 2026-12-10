import { collectIdentifiers, type Expression } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { stronglyConnectedComponents } from "@/script/graph";
import { isReservedName, isValidIdentifier } from "@/script/identifiers";
import { renderTemplateToValue, templateDependencies, type Template } from "@/script/template";
import type { Value } from "@/script/values";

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
}

export type ResourceScope = Pick<Scope, "hasResource" | "tableOf">;

export function evaluateVariables<Origin>(definitions: readonly VariableDefinition<Origin>[], resources: ResourceScope): Evaluation<Origin> {
  const definitionsByName = Map.groupBy(definitions, (definition) => definition.name);
  const dependenciesByName = new Map<string, string[]>();
  const results = new Map<string, Result<Value>>();
  const evaluable = new Map<string, VariableDefinition<Origin>>();

  for (const [name, namedDefinitions] of definitionsByName) {
    dependenciesByName.set(name, [...new Set(namedDefinitions.flatMap((definition) => sourceDependencies(definition.source)))]);

    const error = definitionError(name, namedDefinitions);
    const [definition] = namedDefinitions;
    if (error !== undefined) {
      results.set(name, failure(error));
    } else if (definition !== undefined) {
      evaluable.set(name, definition);
    }
  }

  const scope: Scope = { lookup: (name) => results.get(name), hasResource: resources.hasResource, tableOf: resources.tableOf };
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

    const definition = evaluable.get(name);
    if (definition !== undefined) {
      results.set(name, evaluateSource(definition.source, scope));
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

  return { ...scope, variables };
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
      return collectIdentifiers(source.expression);
    case "template":
      return templateDependencies(source.template);
  }
}

function evaluateSource(source: VariableSource, scope: Scope): Result<Value> {
  switch (source.kind) {
    case "value":
      return success(source.value);
    case "expression":
      return evaluateExpression(source.expression, scope);
    case "template":
      return renderTemplateToValue(source.template, scope);
  }
}
