interface CaretPoint {
  node: Node;
  offset: number;
}

function caretAt({ x, y }: { x: number; y: number }): CaretPoint | undefined {
  if ("caretPositionFromPoint" in document) {
    const position = document.caretPositionFromPoint(x, y);
    return position === null ? undefined : { node: position.offsetNode, offset: position.offset };
  }
  const range = (document as Document).caretRangeFromPoint(x, y);
  return range === null ? undefined : { node: range.startContainer, offset: range.startOffset };
}

function textOffsetOf(root: Node, node: Node, offset: number) {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

export function sourceOffsetAt(root: Element, point: { x: number; y: number }): number | undefined {
  const caret = caretAt(point);
  const element = caret === undefined ? null : caret.node instanceof Element ? caret.node : caret.node.parentElement;
  const segment = element?.closest<HTMLElement>("[data-source-start]");
  if (caret === undefined || segment === null || segment === undefined || !root.contains(segment)) {
    return undefined;
  }
  const start = Number(segment.dataset.sourceStart);
  const end = Number(segment.dataset.sourceEnd);
  return segment.dataset.sourceText === undefined ? end : Math.min(end, start + textOffsetOf(segment, caret.node, caret.offset));
}
