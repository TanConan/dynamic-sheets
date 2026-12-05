import { go } from "fuzzysort";

import type { Span } from "@/script/ast";

export interface SearchMatch<Item> {
  item: Item;
  highlights: Span[];
}

export function fuzzySearch<Item>(items: readonly Item[], query: string, text: (item: Item) => string): SearchMatch<Item>[] {
  const search = query.trim();
  if (search === "") {
    return items.map((item) => ({ item, highlights: [] }));
  }
  return go(search, items, { key: text, limit: 0, threshold: 0 }).map((result) => ({ item: result.obj, highlights: indexSpans(result.indexes) }));
}

export function indexSpans(indexes: readonly number[]): Span[] {
  const spans: Span[] = [];
  for (const index of indexes.toSorted((a, b) => a - b)) {
    const last = spans.at(-1);
    if (last !== undefined && last.end === index) {
      last.end = index + 1;
    } else {
      spans.push({ start: index, end: index + 1 });
    }
  }
  return spans;
}
