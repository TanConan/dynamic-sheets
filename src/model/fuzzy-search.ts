import { go } from "fuzzysort";

import type { Span } from "@/script/ast";

export interface SearchMatch<Item> {
  item: Item;
  highlights: Span[];
}

const EXACT_TAG_SCORE = 1;
const TAG_PREFIX_SCORE = 0.5;

export function fuzzySearch<Item>(
  items: readonly Item[],
  query: string,
  text: (item: Item) => string,
  tags?: (item: Item) => readonly string[],
): SearchMatch<Item>[] {
  const search = query.trim();
  if (search === "") {
    return items.map((item) => ({ item, highlights: [] }));
  }
  const scored = new Map<Item, { score: number; highlights: Span[] }>();
  for (const result of go(search, items, { key: text, limit: 0, threshold: 0 })) {
    scored.set(result.obj, { score: result.score, highlights: indexSpans(result.indexes) });
  }
  if (tags !== undefined) {
    const needle = search.toLowerCase();
    for (const item of items) {
      const itemTags = tags(item).map((tag) => tag.toLowerCase());
      const tagScore = itemTags.includes(needle) ? EXACT_TAG_SCORE : itemTags.some((tag) => tag.startsWith(needle)) ? TAG_PREFIX_SCORE : 0;
      const current = scored.get(item);
      if (tagScore > (current?.score ?? 0)) {
        scored.set(item, { score: tagScore, highlights: current?.highlights ?? [] });
      }
    }
  }
  return [...scored].sort(([, a], [, b]) => b.score - a.score).map(([item, { highlights }]) => ({ item, highlights }));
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
