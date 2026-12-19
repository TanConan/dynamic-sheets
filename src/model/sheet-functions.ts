import { z } from "zod";

import { keyProblem, type KeyProblem } from "@/model/names";
import { occurrenceReferences, referenceRenames, uniqueReferences, type ResourceReference, type ResourceRenames } from "@/model/resources";
import { functionNameProblem, isValidIdentifier } from "@/script/identifiers";
import { calledFunctionNames, FUNCTION_TAB, referencedInBody, renameInFunctionBody } from "@/script/function-references";

export const NEW_FUNCTION_NAME = "function";

export const functionParameterSchema = z.object({
  name: z.string(),
  ref: z.boolean(),
});

const functionShape = {
  description: z.string().default(""),
  params: z.array(functionParameterSchema).default([]),
  body: z.string().default(""),
};

export const functionContentSchema = z.object(functionShape);

export const sheetFunctionSchema = z.object({ name: z.string().refine(isValidIdentifier), ...functionShape });

export type FunctionParameter = z.infer<typeof functionParameterSchema>;
export type FunctionContent = z.infer<typeof functionContentSchema>;
export type SheetFunction = z.infer<typeof sheetFunctionSchema>;

export type FunctionNameProblem = KeyProblem | "reserved";

export function functionNameProblemOf(functions: readonly SheetFunction[], name: string, currentName: string | undefined): FunctionNameProblem | undefined {
  const problem = keyProblem(name, currentName, (candidate) => functions.some((sheetFunction) => sheetFunction.name === candidate));
  if (problem !== undefined || name === currentName) {
    return problem;
  }
  return functionNameProblem(name) === undefined ? undefined : "reserved";
}

export function functionSignature({ name, params }: Pick<SheetFunction, "name" | "params">) {
  return `${name}(${params.map((param) => (param.ref ? `ref ${param.name}` : param.name)).join(", ")})`;
}

export function functionContentOf({ description, params, body }: SheetFunction): FunctionContent {
  return { description, params: params.map((param) => ({ ...param })), body };
}

export function renameFunctionReferences(content: FunctionContent, renames: ResourceRenames): FunctionContent {
  const functionNames = renames.get("functions");
  const renamed = functionNames === undefined ? content.body : renameInFunctionBody(content.body, { kind: "functions", names: functionNames });
  return { ...content, body: referenceRenames(renames).reduce((body, rename) => renameInFunctionBody(body, rename), renamed) };
}

export function functionReferences({ body }: FunctionContent): ResourceReference[] {
  const resources = occurrenceReferences(referencedInBody(body)).filter((reference) => reference.referenceTab !== FUNCTION_TAB);
  return uniqueReferences([...calledFunctionNames(body).map((key) => ({ referenceTab: FUNCTION_TAB, key })), ...resources]);
}
