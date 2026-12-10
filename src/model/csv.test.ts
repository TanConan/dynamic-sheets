import { describe, expect, it } from "vitest";

import { detectDelimiter, parseCsv, parseDelimited } from "@/model/csv";

describe("CSV", () => {
  it("detects the delimiter from the first line", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectDelimiter("a;b;c\n1,5;2;3")).toBe(";");
    expect(detectDelimiter("a\tb, c\n1\t2")).toBe("\t");
    expect(detectDelimiter('"a;b",c\n')).toBe(",");
  });

  it("reads quoted fields with delimiters, quotes and line breaks", () => {
    expect(parseDelimited('name,note\r\n"Smith, J.","said ""hi""\nthen left"\n', ",")).toEqual([
      ["name", "note"],
      ["Smith, J.", 'said "hi"\nthen left'],
    ]);
  });

  it("keeps empty fields but skips empty lines", () => {
    expect(parseDelimited("a,,c\n\n1,2,\n", ",")).toEqual([
      ["a", "", "c"],
      ["1", "2", ""],
    ]);
  });

  it("drops a byte order mark", () => {
    expect(parseCsv("﻿level;bonus\n1;2")).toEqual({
      rows: [
        ["level", "bonus"],
        ["1", "2"],
      ],
      delimiter: ";",
    });
  });
});
