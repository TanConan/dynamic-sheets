export {
  collectDependencies,
  type BinaryOperator,
  type Declaration,
  fixedValueOf,
  type NamedDeclaration,
  type ValueOption,
  type Expression,
  type Span,
  type UnaryOperator,
  walkExpression,
} from "@/script/ast";
export { type CompletionResource, type CompletionResources } from "@/script/completion";
export { declarationChoiceKeys, NUMBER_CONTROL_DEFAULTS, type Choice, type InlineControl } from "@/script/controls";
export { DISPLAYS, VALUE_DISPLAYS, type Display, type DisplayKind } from "@/script/displays";
export { failure, scriptError, scriptErrorKey, success, type Result, type ScriptError, type ScriptErrorCode, type ScriptErrorParams } from "@/script/errors";
export { evaluateExpression, type Scope } from "@/script/evaluator";
export { identifierProblem, isReservedName, isValidIdentifier, variableNameProblem, type VariableNameProblem } from "@/script/identifiers";
export {
  combineNumberFields,
  evaluateNumber,
  evaluateNumberFields,
  NO_SEGMENTS,
  numberFieldErrors,
  type NumberField,
  type NumberRange,
  type NumberSettings,
} from "@/script/number-range";
export { literalValueOf, parseMapLiteral, withMapEntry } from "@/script/map-literal";
export { markupAt, type Markup, type MarkupAction, type MarkupBlock, type MarkupColor, type MarkupState, type MarkupToggle } from "@/script/markup";
export { parseDeclaration, parseExpression, parseInterpolation } from "@/script/parser";
export {
  COLUMN_TYPES,
  isReferenceColumnType,
  TABLE_MATCHINGS,
  type ColumnType,
  type LookupColumn,
  type LookupTable,
  type ReferenceColumnType,
  type TableCell,
  type TableMatching,
} from "@/script/tables";
export { declaredNames, renameInExpressionField, renameInTemplate, type Rename } from "@/script/rename";
export {
  parseExpressionField,
  parseTemplate,
  renderTemplate,
  renderTemplateToValue,
  richTextOf,
  templateDeclarations,
  templateDependencies,
  templateExpressions,
  type RenderedPart,
  type Template,
  type TemplateOptions,
  type TemplatePart,
} from "@/script/template";
export {
  BORDER_STYLES,
  evaluateStyle,
  STYLE_PROPERTIES,
  styleOfValue,
  TEXT_ALIGNS,
  type BorderStyle,
  type FontStyle,
  type FontWeight,
  type StylePlace,
  type StylePropertyName,
  type TextAlign,
  type ValueStyle,
} from "@/script/style";
export { parseNamedStyle, parseStyleSource, styleSourceText, withStyleBase, withStyleEntry, type StyleSource } from "@/script/style-source";
export { expressionOccurrences, referenceTarget, tableColumnTarget, templateOccurrences, type ControlOptionPlace, type Occurrence } from "@/script/uses";
export {
  formatValue,
  isPresentedPart,
  joinParts,
  partsText,
  isReferenceTab,
  isMapValue,
  isReferenceValue,
  isRichString,
  RESOURCE_REFERENCE_TABS,
  REFERENCE_TABS,
  STYLE_TAB,
  TABLE_TAB,
  referenceLiteral,
  referenceValue,
  sourceLiteral,
  stringParts,
  trimParts,
  typeOf,
  valuesEqual,
  type PresentedPart,
  type ReferenceTab,
  type ReferenceValue,
  type StringPart,
  type Value,
  type ValueType,
} from "@/script/values";
export {
  evaluateVariables,
  type Evaluation,
  type NamedStyles,
  type ResourceScope,
  type Variable,
  type VariableDefinition,
  type VariableSource,
} from "@/script/variables";
export { bodyLines, lineNumberAt, parseFunctionBody, type ParsedBody } from "@/script/function-body";
export { expressionMarks, functionBodyMarks, type CodeMark, type CodeMarkKind } from "@/script/code-marks";
export {
  calledFunctions,
  checkFunctions,
  type FunctionContext,
  type FunctionParameter,
  type FunctionSignature,
  type ParsedFunction,
} from "@/script/function-check";
export {
  calledFunctionNames,
  FUNCTION_TAB,
  functionBodyOccurrences,
  functionTarget,
  referencedInBody,
  renameInFunctionBody,
  type BodyRename,
} from "@/script/function-references";
export { runFunction, type FunctionWorld, type RunArgument, type RunFailure, type RunResult } from "@/script/function-runner";
export { functionNameProblem } from "@/script/identifiers";
export { formatNumber, MAX_DECIMALS, NUMBER_FORMAT_OPTIONS, numberParts, type NumberFormat } from "@/script/number-format";
