import { describe, expect, it } from "vitest";

import { expressionMarks, functionBodyMarks } from "@/script/code-marks";
import { parseFunctionBody } from "@/script/function-body";
import { checkFunctions, type FunctionContext, type FunctionParameter, type ParsedFunction } from "@/script/function-check";
import { functionBodyOccurrences, renameInFunctionBody } from "@/script/function-references";
import { runFunction, type FunctionWorld } from "@/script/function-runner";
import { NO_RESOURCES } from "@/script/test-scope";
import { failure, raise, scriptError, success } from "@/script/errors";
import { typeOf, type Value } from "@/script/values";

const TAKE_DAMAGE = `// never below zero
target -= amount
if (target <= 0) {
  target = 0
  @unconscious = true
}`;

function parsed(name: string, params: FunctionParameter[], body: string): ParsedFunction {
  return { name, params, body: parseFunctionBody(body) };
}

function contextOf(functions: readonly ParsedFunction[], variables: Record<string, Value> = {}, fixed: readonly string[] = []): FunctionContext {
  return {
    ...NO_RESOURCES,
    functions: new Map(functions.map((parsedFunction) => [parsedFunction.name, parsedFunction])),
    isSheetVariable: (name) => name in variables,
    isAssignable: (name) => name in variables && !fixed.includes(name),
  };
}

function errorsOf(functions: readonly ParsedFunction[], variables: Record<string, Value> = {}, fixed: readonly string[] = []) {
  return Object.fromEntries(
    [...checkFunctions(functions, contextOf(functions, variables, fixed))].map(([name, errors]) => [name, errors.map((error) => error.code)]),
  );
}

function worldOf(values: Record<string, Value>, random = () => 0): FunctionWorld & { values: Record<string, Value> } {
  return {
    ...NO_RESOURCES,
    values,
    random,
    read: (name) => (name in values ? success(values[name] as Value) : failure(scriptError("unknownVariable", { name }))),
    write: (name, value, span) => {
      const current = values[name];
      if (current !== undefined && typeOf(current) !== typeOf(value)) {
        raise("expectedType", { expected: typeOf(current), actual: typeOf(value) }, span);
      }
      values[name] = value;
    },
  };
}

describe("parsing function bodies", () => {
  it("builds blocks from one statement per line and skips comments", () => {
    const body = parseFunctionBody(TAKE_DAMAGE);
    expect(body.errors).toEqual([]);
    expect(body.statements.map((statement) => [statement.kind, statement.line])).toEqual([
      ["assign", 2],
      ["if", 3],
    ]);
    const [, branch] = body.statements;
    expect(branch?.kind === "if" && branch.branches[0]?.body.map((statement) => statement.kind)).toEqual(["assign", "assign"]);
  });

  it("chains else if and else", () => {
    const body = parseFunctionBody('if (a) {\n  let x = 1\n} else if (b) {\n  let x = 2\n} else {\n  let x = "3" // three\n}');
    expect(body.errors).toEqual([]);
    const [statement] = body.statements;
    expect(statement?.kind === "if" && [statement.branches.length, statement.otherwise?.length]).toEqual([2, 1]);
  });

  it("reports syntax errors per line and unbalanced blocks", () => {
    expect(parseFunctionBody("let = 3\n@x = 1").errors.map((error) => error.code)).toEqual(["unexpectedToken"]);
    expect(parseFunctionBody("if (a) {\n@x = 1").errors.map((error) => error.code)).toEqual(["unclosedBlock"]);
    expect(parseFunctionBody("}").errors.map((error) => error.code)).toEqual(["unexpectedClosing"]);
    expect(parseFunctionBody("x + 1").errors.map((error) => error.code)).toEqual(["invalidStatement"]);
    expect(parseFunctionBody("let a = 1; let b = 2").errors.map((error) => error.code)).toEqual(["unexpectedToken"]);
  });

  it("keeps // inside strings", () => {
    const body = parseFunctionBody('@link = "https://example.com" // comment');
    expect(body.errors).toEqual([]);
    const [statement] = body.statements;
    expect(statement?.kind === "assign" && statement.value.kind === "literal" && statement.value.value).toBe("https://example.com");
  });

  it("highlights keywords, sheet variables, strings, numbers, comments and errors", () => {
    const source = 'let a = @hp + 2 // x\n@name = "Bob"';
    const marks = functionBodyMarks(source, [scriptError("unknownLocal", { name: "a" }, { start: 4, end: 5 })]);
    expect(marks.map(({ span, mark }) => [source.slice(span.start, span.end), mark])).toEqual([
      ["let", "keyword"],
      ["@hp", "sheet"],
      ["2", "number"],
      ["// x", "comment"],
      ["@name", "sheet"],
      ['"Bob"', "string"],
      ["a", "error"],
    ]);
  });

  it("highlights expression fields, also wrapped in a template tag", () => {
    const marks = (source: string) => expressionMarks(source).map(({ span, mark }) => [source.slice(span.start, span.end), mark]);
    expect(marks('hp > 3 && name == "Bob"')).toEqual([
      ["3", "number"],
      ['"Bob"', "string"],
    ]);
    expect(marks("${ready || true}")).toEqual([["true", "keyword"]]);
  });
});

describe("checking functions", () => {
  it("accepts a valid function", () => {
    expect(
      errorsOf(
        [
          parsed(
            "take_damage",
            [
              { name: "target", ref: true },
              { name: "amount", ref: false },
            ],
            TAKE_DAMAGE,
          ),
        ],
        { unconscious: false },
      ),
    ).toEqual({
      take_damage: [],
    });
  });

  it("finds unknown names, assignments that are not allowed and shadowing", () => {
    const body = "@missing = 1\nunknown = 2\namount = 3\n@computed = 4\nlet amount = 5\nlet x = y\nlet if = 1";
    expect(errorsOf([parsed("f", [{ name: "amount", ref: false }], body)], { computed: 1 }, ["computed"])).toEqual({
      f: ["unknownVariable", "unknownLocal", "valueParameterAssigned", "notAssignable", "shadowedName", "unknownLocal", "reservedName"],
    });
  });

  it("allows the same local in sibling blocks", () => {
    expect(errorsOf([parsed("f", [], "if (true) {\n  let x = 1\n} else {\n  let x = 2\n}\nlet x = 3")])).toEqual({ f: [] });
  });

  it("checks calls: unknown functions, argument counts and reference arguments", () => {
    const decrease = parsed("decrease", [{ name: "target", ref: true }], "target -= 1");
    const caller = parsed("caller", [{ name: "amount", ref: false }], "decrease(@hp)\ndecrease(amount)\ndecrease(@hp, 1)\nmissing()\ndecrease(3)");
    expect(errorsOf([decrease, caller], { hp: 3 })).toEqual({
      decrease: [],
      caller: ["notAReference", "invalidArgumentCount", "unknownFunction", "notAReference"],
    });
  });

  it("detects direct and indirect recursion", () => {
    const errors = errorsOf([parsed("a", [], "b()"), parsed("b", [], "a()"), parsed("c", [], "c()"), parsed("d", [], "a()")]);
    expect(errors).toEqual({ a: ["recursion"], b: ["recursion"], c: ["recursion"], d: [] });
  });

  it("allows random only through the evaluator, and user functions only as statements", () => {
    expect(errorsOf([parsed("f", [], "@roll = random(1, 20)\n@x = f()")], { roll: 1, x: 1 })).toEqual({ f: ["unknownFunction"] });
  });
});

describe("running functions", () => {
  const takeDamage = parsed(
    "take_damage",
    [
      { name: "target", ref: true },
      { name: "amount", ref: false },
    ],
    TAKE_DAMAGE,
  );
  const functions = new Map([[takeDamage.name, takeDamage]]);

  it("writes through reference parameters and sheet variables", () => {
    const world = worldOf({ health: 2, unconscious: false });
    expect(
      runFunction(
        functions,
        "take_damage",
        [
          { kind: "ref", name: "health" },
          { kind: "value", value: 3 },
        ],
        world,
      ),
    ).toEqual({ ok: true });
    expect(world.values).toEqual({ health: 0, unconscious: true });
  });

  it("reports the function and line of an error", () => {
    const world = worldOf({ health: 2, unconscious: false });
    const result = runFunction(
      functions,
      "take_damage",
      [
        { kind: "ref", name: "health" },
        { kind: "value", value: "much" },
      ],
      world,
    );
    expect(result).toMatchObject({ ok: false, functionName: "take_damage", line: 2, error: { code: "typeMismatch" } });
  });

  it("runs nested calls and blocks in order", () => {
    const heal = parsed("heal", [{ name: "target", ref: true }], "let amount = random(1, 6)\ntarget += amount");
    const rest = parsed("rest", [], 'heal(@health)\nif (@health > 5) {\n  @mood = "fine"\n} else {\n  @mood = "hurt"\n}');
    const world = worldOf({ health: 3, mood: "" }, () => 0.99);
    expect(runFunction(new Map([heal, rest].map((entry) => [entry.name, entry])), "rest", [], world)).toEqual({ ok: true });
    expect(world.values).toEqual({ health: 9, mood: "fine" });
  });

  it("reports errors of a called function with its own name and line", () => {
    const divide = parsed("divide", [{ name: "target", ref: true }], "\ntarget /= 0");
    const outer = parsed("outer", [], "divide(@hp)");
    const result = runFunction(new Map([divide, outer].map((entry) => [entry.name, entry])), "outer", [], worldOf({ hp: 4 }));
    expect(result).toMatchObject({ ok: false, functionName: "divide", line: 2, error: { code: "divisionByZero" } });
  });
});

describe("renaming in function bodies", () => {
  it("renames sheet variables but not parameters or locals of the same name", () => {
    expect(renameInFunctionBody("let hp = @hp + 1\n@hp = hp", { kind: "variable", from: "hp", to: "health" })).toBe("let hp = @health + 1\n@health = hp");
  });

  it("renames parameters, functions and resources", () => {
    expect(renameInFunctionBody("target -= amount // amount", { kind: "parameters", names: new Map([["amount", "damage"]]) })).toBe(
      "target -= damage // amount",
    );
    expect(renameInFunctionBody("heal(@hp)\nhealer(@hp)", { kind: "functions", names: new Map([["heal", "cure"]]) })).toBe("cure(@hp)\nhealer(@hp)");
    expect(renameInFunctionBody("@color = #color.red", { kind: "references", tab: "color", names: new Map([["red", "crimson"]]) })).toBe(
      "@color = #color.crimson",
    );
  });

  it("reorders and drops call arguments", () => {
    expect(renameInFunctionBody('hit(@hp, 3, "fire")', { kind: "call-arguments", function: "hit", order: [2, 0] })).toBe('hit("fire", @hp)');
  });

  it("lists sheet variables, resources and calls as occurrences", () => {
    const occurrences = functionBodyOccurrences(parseFunctionBody("let x = @a + #color.red\n@b = x\nheal(@a)"));
    expect(occurrences.map((occurrence) => occurrence.target)).toEqual(["a", "#color.red", "b", "#function.heal", "a"]);
  });
});
