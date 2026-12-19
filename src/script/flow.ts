import type { Span } from "@/script/ast";
import { counterLabel, isCounterMarker } from "@/script/list-markers";
import type { ValueStyle } from "@/script/style";
import type { Value } from "@/script/values";

export interface FlowText {
  readonly kind: "text";
  readonly text: string;
  readonly source?: Span;
}

export interface FlowLeaf<Meta> {
  readonly kind: "leaf";
  readonly meta: Meta;
  readonly block?: true;
}

export interface FlowSpan<Meta> {
  readonly kind: "span";
  readonly meta: Meta;
  readonly style?: ValueStyle;
  readonly children: readonly FlowNode<Meta>[];
}

export type FlowNode<Meta> = FlowText | FlowLeaf<Meta> | FlowSpan<Meta>;

export type ListMarker = { readonly kind: "text"; readonly text: string } | { readonly kind: "icon"; readonly key: string };

export interface FlowLine<Meta> {
  readonly kind: "line";
  readonly content: readonly FlowNode<Meta>[];
}

export interface FlowBlock<Meta> {
  readonly kind: "block";
  readonly meta: Meta;
  readonly style: ValueStyle;
  readonly children: readonly FlowItem<Meta>[];
}

export interface FlowListItem<Meta> extends FlowBlock<Meta> {
  readonly marker: ListMarker;
}

export interface FlowList<Meta> {
  readonly kind: "list";
  readonly ordered: boolean;
  readonly items: readonly FlowListItem<Meta>[];
}

export interface FlowEmbed<Meta> {
  readonly kind: "embed";
  readonly meta: Meta;
  readonly style: ValueStyle;
}

export type FlowItem<Meta> = FlowLine<Meta> | FlowBlock<Meta> | FlowList<Meta> | FlowEmbed<Meta>;

const INHERITED_TEXT_PROPERTIES = ["color", "background", "fontSize", "fontWeight", "fontStyle", "underline", "strikethrough"] as const;

interface HoistedBlock<Meta> {
  readonly kind: "block";
  readonly meta: Meta;
  readonly style: ValueStyle;
  readonly children: readonly FlowNode<Meta>[];
}

type Hoisted<Meta> = FlowNode<Meta> | HoistedBlock<Meta> | FlowEmbed<Meta>;

export function isBlockStyle(style: ValueStyle | undefined): style is ValueStyle {
  return style?.block === true;
}

export function layoutFlow<Meta>(nodes: readonly FlowNode<Meta>[]): FlowItem<Meta>[] {
  const items: (FlowLine<Meta> | FlowBlock<Meta> | FlowEmbed<Meta>)[] = [];
  let line: FlowNode<Meta>[] = [];
  let afterBlock = false;
  const flushLine = () => {
    if (line.length > 0) {
      items.push({ kind: "line", content: line });
    }
    line = [];
  };
  for (const node of nodes.flatMap((child) => hoistBlocks(child))) {
    if (node.kind === "block" || node.kind === "embed") {
      flushLine();
      items.push(node.kind === "embed" ? node : { kind: "block", meta: node.meta, style: node.style, children: layoutFlow(node.children) });
      afterBlock = true;
      continue;
    }
    const kept = afterBlock ? withoutLeadingNewline(node) : { node, settled: false };
    if (afterBlock && (kept.settled || hasContent(node))) {
      afterBlock = false;
    }
    if (kept.node !== undefined && hasContent(kept.node)) {
      line.push(kept.node);
    }
  }
  flushLine();
  return groupLists(items);
}

function hoistBlocks<Meta>(node: FlowNode<Meta>): Hoisted<Meta>[] {
  if (node.kind === "leaf" && node.block === true) {
    return [{ kind: "embed", meta: node.meta, style: {} }];
  }
  if (node.kind !== "span") {
    return [node];
  }
  if (isBlockStyle(node.style)) {
    return [{ kind: "block", meta: node.meta, style: node.style, children: node.children }];
  }
  const hoisted = node.children.flatMap((child) => hoistBlocks(child));
  if (hoisted.every((child) => child.kind !== "block" && child.kind !== "embed")) {
    return [node];
  }
  const pieces: Hoisted<Meta>[] = [];
  let run: FlowNode<Meta>[] = [];
  const flushRun = () => {
    if (run.length > 0) {
      pieces.push({ ...node, children: run });
    }
    run = [];
  };
  for (const child of hoisted) {
    if (child.kind === "block" || child.kind === "embed") {
      flushRun();
      pieces.push({ ...child, style: { ...inheritedTextStyle(node.style), ...child.style } });
    } else {
      run.push(child);
    }
  }
  flushRun();
  return pieces;
}

function inheritedTextStyle(style: ValueStyle | undefined): ValueStyle {
  if (style === undefined) {
    return {};
  }
  return Object.fromEntries(INHERITED_TEXT_PROPERTIES.flatMap((name) => (style[name] === undefined ? [] : [[name, style[name]]]))) as ValueStyle;
}

function withoutLeadingNewline<Meta>(node: FlowNode<Meta>): { node: FlowNode<Meta> | undefined; settled: boolean } {
  switch (node.kind) {
    case "text": {
      if (node.text === "") {
        return { node: undefined, settled: false };
      }
      if (!node.text.startsWith("\n")) {
        return { node, settled: true };
      }
      const text = node.text.slice(1);
      const source = node.source === undefined ? {} : { source: { start: node.source.start + 1, end: node.source.end } };
      return { node: text === "" ? undefined : { ...node, text, ...source }, settled: true };
    }
    case "leaf":
      return { node, settled: true };
    case "span": {
      const children: FlowNode<Meta>[] = [];
      let settled = false;
      for (const child of node.children) {
        if (settled) {
          children.push(child);
          continue;
        }
        const kept = withoutLeadingNewline(child);
        settled = kept.settled;
        if (kept.node !== undefined) {
          children.push(kept.node);
        }
      }
      return { node: { ...node, children }, settled };
    }
  }
}

function hasContent<Meta>(node: FlowNode<Meta>): boolean {
  switch (node.kind) {
    case "text":
      return node.text !== "";
    case "leaf":
      return true;
    case "span":
      return node.children.some(hasContent);
  }
}

export function sampleMarkerOf(style: ValueStyle): ListMarker | undefined {
  const marker = listMarkerOf(style);
  return marker?.kind === "text" && isCounterMarker(marker.text) ? { kind: "text", text: counterLabel(marker.text, style.markerStart ?? 1) } : marker;
}

function listMarkerOf(style: ValueStyle): ListMarker | undefined {
  const { marker } = style;
  if (typeof marker === "string") {
    return marker === "" ? undefined : { kind: "text", text: marker };
  }
  return isIconValue(marker) ? { kind: "icon", key: marker.key } : undefined;
}

function indentOf(style: ValueStyle) {
  return style.indent ?? 0;
}

function groupLists<Meta>(items: readonly (FlowLine<Meta> | FlowBlock<Meta> | FlowEmbed<Meta>)[]): FlowItem<Meta>[] {
  const grouped: FlowItem<Meta>[] = [];
  const counts = new Map<number, { marker: string; count: number }>();
  const restartFrom = (level: number) => {
    for (const counted of counts.keys()) {
      if (counted >= level) {
        counts.delete(counted);
      }
    }
  };
  for (const item of items) {
    const marker = item.kind === "block" ? listMarkerOf(item.style) : undefined;
    if (item.kind !== "block" || marker === undefined) {
      restartFrom(item.kind === "block" ? indentOf(item.style) : 0);
      grouped.push(item);
      continue;
    }
    const level = indentOf(item.style);
    restartFrom(level + 1);
    const listItem = { ...item, marker: counted(marker, level, item.style, counts) };
    const last = grouped.at(-1);
    if (last?.kind === "list") {
      grouped[grouped.length - 1] = { ...last, ordered: last.ordered || isCounted(marker), items: [...last.items, listItem] };
    } else {
      grouped.push({ kind: "list", ordered: isCounted(marker), items: [listItem] });
    }
  }
  return grouped;
}

function isCounted(marker: ListMarker) {
  return marker.kind === "text" && isCounterMarker(marker.text);
}

function counted(marker: ListMarker, level: number, style: ValueStyle, counts: Map<number, { marker: string; count: number }>): ListMarker {
  if (marker.kind !== "text" || !isCounterMarker(marker.text)) {
    counts.delete(level);
    return marker;
  }
  const previous = counts.get(level);
  const count = previous !== undefined && previous.marker === marker.text ? previous.count + 1 : (style.markerStart ?? 1);
  counts.set(level, { marker: marker.text, count });
  return { kind: "text", text: counterLabel(marker.text, count) };
}

function isIconValue(value: Value | undefined): value is { tab: "icon"; key: string } {
  return typeof value === "object" && "tab" in value && value.tab === "icon";
}

export function flowText<Meta>(items: readonly FlowItem<Meta>[], leafText: (meta: Meta) => string, iconText: (key: string) => string): string {
  const nodesText = (nodes: readonly FlowNode<Meta>[]): string =>
    nodes.map((node) => (node.kind === "text" ? node.text : node.kind === "leaf" ? leafText(node.meta) : nodesText(node.children))).join("");
  const itemsText = (entries: readonly FlowItem<Meta>[]): string =>
    entries
      .map((item) => {
        switch (item.kind) {
          case "line":
            return nodesText(item.content).replace(/\n$/, "");
          case "block":
            return itemsText(item.children);
          case "list":
            return item.items
              .map((listItem) => `${listItem.marker.kind === "text" ? listItem.marker.text : iconText(listItem.marker.key)} ${itemsText(listItem.children)}`)
              .join("\n");
          case "embed":
            return leafText(item.meta);
        }
      })
      .join("\n");
  return itemsText(items);
}
