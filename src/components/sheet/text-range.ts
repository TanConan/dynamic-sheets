export function rangeForOffsets(root: Node, start: number, end: number): Range | undefined {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0;
  let hasStart = false;

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (!hasStart && start <= offset + length) {
      range.setStart(node, start - offset);
      hasStart = true;
    }
    if (hasStart && end <= offset + length) {
      range.setEnd(node, end - offset);
      return range;
    }
    offset += length;
  }

  return undefined;
}

export function textOffsetOf(root: Node, node: Node, offset: number): number | undefined {
  if (!root.contains(node)) {
    return undefined;
  }
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

export function selectionOffsetIn(root: Node): number | undefined {
  const selection = getSelection();
  if (selection === null || selection.rangeCount === 0) {
    return undefined;
  }
  const range = selection.getRangeAt(0);
  return textOffsetOf(root, range.startContainer, range.startOffset);
}

export function pointOffsetIn(root: Node, point: { x: number; y: number }): number | undefined {
  const position = document.caretPositionFromPoint(point.x, point.y);
  return position === null ? undefined : textOffsetOf(root, position.offsetNode, position.offset);
}
