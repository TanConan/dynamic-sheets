import { describe, expect, it } from "vitest";

import en from "@/i18n/locales/en.json";
import type { ScriptErrorCode } from "@/script/errors";

const errorCodes = {
  unexpectedCharacter: true,
  unexpectedToken: true,
  unexpectedEnd: true,
  unterminatedString: true,
  unterminatedTemplate: true,
  invalidDeclaration: true,
  anonymousControlNeedsSemicolon: true,
  declarationNotAllowed: true,
  unknownVariable: true,
  unknownFunction: true,
  unknownResourceTab: true,
  unknownResource: true,
  referenceAsText: true,
  markupAsKey: true,
  unknownStyleProperty: true,
  elementOnlyStyle: true,
  invalidStyleValue: true,
  fontSizeNotPositive: true,
  displayNotForType: true,
  invalidArgumentCount: true,
  tooFewArguments: true,
  typeMismatch: true,
  invalidArgumentType: true,
  expectedType: true,
  duplicateKey: true,
  unknownKey: true,
  optionsNeedFixedValue: true,
  unknownOption: true,
  duplicateOption: true,
  optionNeedsValue: true,
  notAnOption: true,
  optionsRequired: true,
  noOptions: true,
  invalidDisplay: true,
  maxBelowMin: true,
  stepNotPositive: true,
  segmentsNegative: true,
  sizeNotPositive: true,
  invalidFit: true,
  invalidVerticalAlign: true,
  optionNotForType: true,
  imageNotJoinable: true,
  divisionByZero: true,
  invalidNumber: true,
  invalidName: true,
  reservedName: true,
  duplicateDeclaration: true,
  cycle: true,
  dependencyError: true,
  tableNeedsLookup: true,
  unknownTableColumn: true,
  noTableRow: true,
  emptyTableCell: true,
  thresholdNeedsNumbers: true,
} satisfies Record<ScriptErrorCode, true>;

describe("script errors", () => {
  it("has an English message for every error code", () => {
    expect(Object.keys(en.script.errors).toSorted()).toEqual(Object.keys(errorCodes).toSorted());
  });
});
