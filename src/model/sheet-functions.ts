import { z } from "zod";

import { keyProblem, type KeyProblem } from "@/model/names";
import type { ResourceReference, ResourceRenames } from "@/model/resources";
import { functionNameProblem, isValidIdentifier } from "@/script/identifiers";
import { calledFunctionNames, FUNCTION_TAB, referencedInBody, renameInFunctionBody } from "@/script/function-references";
import { TABLE_TAB } from "@/script/values";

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

const REFERENCE_KIND_TABS: Readonly<Record<string, string>> = { colors: "color", icons: "icon", images: "image", tables: TABLE_TAB };

export function renameFunctionReferences(content: FunctionContent, renames: ResourceRenames): FunctionContent {
  let body = content.body;
  for (const [tab, names] of renames) {
    if (tab === "functions") {
      body = renameInFunctionBody(body, { kind: "functions", names });
    }
    const referenceTab = REFERENCE_KIND_TABS[tab];
    if (referenceTab !== undefined) {
      body = renameInFunctionBody(body, { kind: "references", tab: referenceTab, names });
    }
  }
  return { ...content, body };
}

export function functionReferences({ body }: FunctionContent): ResourceReference[] {
  const resources = referencedInBody(body).flatMap((occurrence): ResourceReference[] => {
    const match = /^#(\w+)\.(\w+)/.exec(occurrence.target);
    const [, referenceTab, key] = match ?? [];
    return referenceTab === undefined || key === undefined || referenceTab === FUNCTION_TAB ? [] : [{ referenceTab, key }];
  });
  const references = [...calledFunctionNames(body).map((key) => ({ referenceTab: FUNCTION_TAB, key })), ...resources];
  return references.filter(
    (reference, index) => references.findIndex((other) => other.referenceTab === reference.referenceTab && other.key === reference.key) === index,
  );
}
