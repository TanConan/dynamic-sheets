import type { Span } from "@/script/ast";
import type { ValueType } from "@/script/values";

type NoParams = Record<string, never>;

export interface ScriptErrorParams {
  unexpectedCharacter: { character: string };
  unexpectedToken: { token: string };
  unexpectedEnd: NoParams;
  unterminatedString: NoParams;
  unterminatedTemplate: NoParams;
  invalidDeclaration: NoParams;
  anonymousControlNeedsSemicolon: NoParams;
  declarationNotAllowed: NoParams;
  declarationNotFixed: { name: string };
  unknownVariable: { name: string };
  unknownLocal: { name: string };
  invalidStatement: NoParams;
  unclosedBlock: NoParams;
  unexpectedClosing: NoParams;
  shadowedName: { name: string };
  notAssignable: { name: string };
  valueParameterAssigned: { name: string };
  notAReference: { parameter: string };
  recursion: { names: string };
  randomOutsideFunction: NoParams;
  sheetVariableOutsideFunction: NoParams;
  functionRequired: NoParams;
  functionHasErrors: { name: string };
  missingArgument: { parameter: string };
  plainTextRequired: NoParams;
  unknownFunction: { name: string };
  unknownResourceTab: { tab: string; tabs: string };
  unknownResource: { tab: string; key: string };
  referenceAsText: { reference: string };
  markupAsKey: NoParams;
  unknownStyleProperty: { name: string; properties: string };
  invalidWholeNumber: { name: string; minimum: number };
  invalidStyleValue: { name: string; values: string };
  fontSizeNotPositive: NoParams;
  negativeLength: { name: string };
  styleHasErrors: { key: string };
  displayNotForType: { display: string; type: ValueType };
  invalidArgumentCount: { name: string; expected: number };
  tooFewArguments: { name: string; minimum: number };
  typeMismatch: { operator: string; expected: ValueType; actual: ValueType };
  invalidArgumentType: { name: string; expected: ValueType; actual: ValueType };
  expectedType: { expected: ValueType; actual: ValueType };
  duplicateKey: { key: string };
  unknownKey: { key: string };
  tableNeedsLookup: { table: string };
  unknownTableColumn: { table: string; column: string };
  noTableRow: { table: string; value: string };
  emptyTableCell: { table: string; column: string };
  thresholdNeedsNumbers: { table: string; column: string };
  optionsNeedFixedValue: NoParams;
  unknownOption: { name: string; options: string };
  duplicateOption: { name: string };
  optionNeedsValue: { name: string };
  notAnOption: { value: string };
  optionsRequired: NoParams;
  noOptions: NoParams;
  invalidDisplay: { displays: string };
  maxBelowMin: { min: string };
  stepNotPositive: NoParams;
  segmentsNegative: NoParams;
  sizeNotPositive: { name: string };
  invalidDecimals: { max: number };
  invalidFit: { fits: string };
  invalidVerticalAlign: { alignments: string };
  optionNotForType: { name: string; type: ValueType };
  imageNotJoinable: NoParams;
  tableNotJoinable: NoParams;
  tableNotInline: NoParams;
  divisionByZero: NoParams;
  invalidNumber: NoParams;
  invalidName: { name: string };
  reservedName: { name: string };
  duplicateDeclaration: { name: string };
  cycle: { names: string };
  dependencyError: { name: string };
}

export type ScriptErrorCode = keyof ScriptErrorParams;

export type ScriptError = {
  [Code in ScriptErrorCode]: { code: Code; params: ScriptErrorParams[Code]; span?: Span };
}[ScriptErrorCode];

export type Result<T> = { ok: true; value: T } | { ok: false; error: ScriptError };

export class ScriptException extends Error {
  constructor(readonly error: ScriptError) {
    super(error.code);
  }
}

export function scriptError<Code extends ScriptErrorCode>(code: Code, params: ScriptErrorParams[Code], span?: Span): ScriptError {
  return { code, params, span } as ScriptError;
}

export function scriptErrorKey(error: ScriptError) {
  return JSON.stringify([error.code, error.params, error.span?.start, error.span?.end]);
}

export function raise<Code extends ScriptErrorCode>(code: Code, params: ScriptErrorParams[Code], span?: Span): never {
  throw new ScriptException(scriptError(code, params, span));
}

export function success<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function failure(error: ScriptError): Result<never> {
  return { ok: false, error };
}

export function capture<T>(run: () => T): Result<T> {
  try {
    return success(run());
  } catch (exception) {
    if (exception instanceof ScriptException) {
      return failure(exception.error);
    }
    throw exception;
  }
}
