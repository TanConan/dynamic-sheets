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
  declarationNotAllowed: true,
  unknownVariable: true,
  unknownFunction: true,
  invalidArgumentCount: true,
  tooFewArguments: true,
  typeMismatch: true,
  invalidArgumentType: true,
  expectedNumber: true,
  expectedBoolean: true,
  optionsNeedFixedValue: true,
  checkboxWithoutOptions: true,
  unknownOption: true,
  duplicateOption: true,
  optionNeedsValue: true,
  notAnOption: true,
  maxBelowMin: true,
  stepNotPositive: true,
  divisionByZero: true,
  invalidNumber: true,
  invalidName: true,
  reservedName: true,
  duplicateDeclaration: true,
  cycle: true,
  dependencyError: true,
} satisfies Record<ScriptErrorCode, true>;

describe("script errors", () => {
  it("has an English message for every error code", () => {
    expect(Object.keys(en.script.errors).toSorted()).toEqual(Object.keys(errorCodes).toSorted());
  });
});
