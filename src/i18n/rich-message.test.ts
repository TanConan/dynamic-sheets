import { describe, expect, it } from "vitest";

import { isBlankMessage, richMessage, richMessageText } from "@/i18n/rich-message";
import { presentedPart, referenceValue } from "@/script/values";

const heart = referenceValue("icon", "heart");

describe("rich messages", () => {
  it("stays a plain string without rich params", () => {
    expect(richMessage("undoToast.actionUndone", { action: "Take 3 damage" })).toBe("Take 3 damage undone");
    expect(richMessage("button.runError", { function: "split", line: 2, message: "Division by zero" })).toBe("split, line 2: Division by zero");
  });

  it("splices rich params into the translated message", () => {
    expect(richMessage("undoToast.actionUndone", { action: [heart, " Heal 4"] })).toEqual([heart, " Heal 4 undone"]);
    const bold = presentedPart({ content: ["Heal"], style: { fontWeight: "bold" } });
    expect(richMessage("button.runError", { function: [heart], line: 2, message: [bold] })).toEqual([heart, ", line 2: ", bold]);
  });

  it("gives the plain text and tells blank messages", () => {
    expect(richMessageText([heart, " Heal"])).toBe("heart Heal");
    expect(isBlankMessage([" ", ""])).toBe(true);
    expect(isBlankMessage("  ")).toBe(true);
    expect(isBlankMessage([heart])).toBe(false);
  });
});
