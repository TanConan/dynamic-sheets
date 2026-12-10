export type CsvDelimiter = "," | ";" | "\t";

export interface ParsedCsv {
  rows: string[][];
  delimiter: CsvDelimiter;
}

export function detectDelimiter(text: string): CsvDelimiter {
  const counts: Record<CsvDelimiter, number> = { "\t": 0, ";": 0, ",": 0 };
  let quoted = false;
  for (const character of text) {
    if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && (character === "\n" || character === "\r")) {
      break;
    } else if (!quoted && (character === "\t" || character === ";" || character === ",")) {
      counts[character]++;
    }
  }
  if (counts["\t"] > 0) {
    return "\t";
  }
  return counts[";"] > counts[","] ? ";" : ",";
}

export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let index = 0;
  const endRow = () => {
    row.push(field);
    if (row.length > 1 || row[0] !== "") {
      rows.push(row);
    }
    row = [];
    field = "";
  };
  while (index < text.length) {
    const character = text.charAt(index);
    if (quoted) {
      if (character === '"' && text.charAt(index + 1) === '"') {
        field += '"';
        index += 2;
        continue;
      }
      if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      index++;
      continue;
    }
    if (character === '"' && field === "") {
      quoted = true;
    } else if (character === delimiter) {
      row.push(field);
      field = "";
    } else if (character === "\r" || character === "\n") {
      endRow();
      if (character === "\r" && text.charAt(index + 1) === "\n") {
        index++;
      }
    } else {
      field += character;
    }
    index++;
  }
  if (field !== "" || row.length > 0) {
    endRow();
  }
  return rows;
}

export function parseCsv(text: string): ParsedCsv {
  const delimiter = detectDelimiter(text);
  return { rows: parseDelimited(text.replace(/^﻿/, ""), delimiter), delimiter };
}
