import { BORDER_SIDES, type BorderSide, type BorderStyle } from "@/script";

export const PX_PER_MM = 96 / 25.4;
export const PX_PER_PT = 96 / 72;

const MIN_DASH = 1.2 * PX_PER_MM;
const MIN_DASH_GAP = 0.8 * PX_PER_MM;
const MIN_DOT_GAP = 0.6 * PX_PER_MM;
const ARROW_LENGTH_FACTOR = 6;
const MIN_ARROW_LENGTH = 2.5 * PX_PER_MM;
const ARROW_HALF_WIDTH = 0.4;
const DOUBLE_PART = 1 / 3;

export interface Size {
  width: number;
  height: number;
}

export interface Vector {
  x: number;
  y: number;
}

export interface StrokeLayer {
  inset: number;
  width: number;
  dash?: string;
  round?: boolean;
}

export function strokeLayers(width: number, style: BorderStyle): StrokeLayer[] {
  switch (style) {
    case "solid":
      return [{ inset: width / 2, width }];
    case "dashed":
      return [{ inset: width / 2, width, dash: `${Math.max(3 * width, MIN_DASH)} ${Math.max(2 * width, MIN_DASH_GAP)}` }];
    case "dotted":
      return [{ inset: width / 2, width, dash: `0 ${Math.max(2 * width, MIN_DOT_GAP)}`, round: true }];
    case "double": {
      const part = width * DOUBLE_PART;
      return [
        { inset: part / 2, width: part },
        { inset: width - part / 2, width: part },
      ];
    }
  }
}

const SIDE_DIRECTIONS: readonly Vector[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];
const SIDE_END_CORNERS: readonly Vector[] = [
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: 0, y: 0 },
];

export type CornerRadii = readonly [topStart: number, topEnd: number, bottomEnd: number, bottomStart: number];

export function cornerRadii(radius: number, sides: readonly BorderSide[] = BORDER_SIDES): CornerRadii {
  const rounded = (first: BorderSide, second: BorderSide) => (sides.includes(first) && sides.includes(second) ? radius : 0);
  return [rounded("top", "start"), rounded("top", "end"), rounded("bottom", "end"), rounded("bottom", "start")];
}

export function rectPath(size: Size, inset: number, radius: number, sides: readonly BorderSide[] = BORDER_SIDES): string {
  const drawn = BORDER_SIDES.map((side) => sides.includes(side));
  return drawn.every(Boolean) ? closedRectPath(size, inset, cornerRadii(radius)) : openRectPath(size, inset, radius, drawn);
}

export function rectFillPath(size: Size, radius: number, sides: readonly BorderSide[] = BORDER_SIDES): string {
  return closedRectPath(size, 0, cornerRadii(radius, sides));
}

function rectFrame({ width, height }: Size, inset: number) {
  const w = Math.max(0, width - 2 * inset);
  const h = Math.max(0, height - 2 * inset);
  const cornerAt = (side: number): Vector => {
    const corner = SIDE_END_CORNERS[side] ?? { x: 0, y: 0 };
    return { x: inset + corner.x * w, y: inset + corner.y * h };
  };
  const fit = (radius: number) => Math.min(Math.max(0, radius - inset), w / 2, h / 2);
  return { cornerAt, fit };
}

function closedRectPath(size: Size, inset: number, radii: CornerRadii): string {
  const { cornerAt, fit } = rectFrame(size, inset);
  const endRadius = (side: number) => fit([radii[1], radii[2], radii[3], radii[0]][side] ?? 0);
  const startCorner = cornerAt(3);
  const firstRadius = endRadius(3);
  const parts = [`M${startCorner.x + firstRadius},${startCorner.y}`];
  for (let side = 0; side < 4; side++) {
    parts.push(cornerSegment(cornerAt(side), side, (side + 1) % 4, endRadius(side)));
  }
  return [...parts, "z"].join("");
}

function openRectPath(size: Size, inset: number, radius: number, drawn: readonly boolean[]): string {
  const { cornerAt, fit } = rectFrame(size, inset);
  const r = fit(radius);
  const runs: string[] = [];
  for (let first = 0; first < 4; first++) {
    if (!drawn[first] || drawn[(first + 3) % 4]) {
      continue;
    }
    const start = along(cornerAt((first + 3) % 4), first, -inset);
    const parts = [`M${start.x},${start.y}`];
    for (let side = first; drawn[side]; side = (side + 1) % 4) {
      const next = (side + 1) % 4;
      parts.push(drawn[next] ? cornerSegment(cornerAt(side), side, next, r) : lineTo(along(cornerAt(side), side, inset)));
    }
    runs.push(parts.join(""));
  }
  return runs.join("");
}

function cornerSegment(corner: Vector, side: number, next: number, radius: number) {
  if (radius <= 0) {
    return lineTo(corner);
  }
  const direction = SIDE_DIRECTIONS[side] ?? { x: 0, y: 0 };
  const turn = SIDE_DIRECTIONS[next] ?? { x: 0, y: 0 };
  return `${lineTo(along(corner, side, -radius))}a${radius},${radius} 0 0 1 ${(direction.x + turn.x) * radius},${(direction.y + turn.y) * radius}`;
}

function along(point: Vector, side: number, distance: number): Vector {
  const direction = SIDE_DIRECTIONS[side] ?? { x: 0, y: 0 };
  return { x: point.x + direction.x * distance, y: point.y + direction.y * distance };
}

function lineTo({ x, y }: Vector) {
  return `L${x},${y}`;
}

export function ellipsePath({ width, height }: Size, inset: number): string {
  const rx = Math.max(0, width / 2 - inset);
  const ry = Math.max(0, height / 2 - inset);
  const cy = height / 2;
  return `M${width / 2 - rx},${cy}a${rx},${ry} 0 1 0 ${2 * rx},0a${rx},${ry} 0 1 0 ${-2 * rx},0z`;
}

export function polylinePath(points: readonly Vector[], closed: boolean, radius: number): string {
  const [first] = points;
  if (first === undefined) {
    return "";
  }
  const corners = points.map((point, index) => {
    const previous = points[index - 1] ?? (closed ? points.at(-1) : undefined);
    const next = points[index + 1] ?? (closed ? points[0] : undefined);
    return previous === undefined || next === undefined || radius <= 0 ? undefined : roundedCorner(previous, point, next, radius);
  });
  const segment = (point: Vector, index: number) => {
    const corner = corners[index];
    return corner === undefined ? `L${point.x},${point.y}` : `L${corner.from.x},${corner.from.y}Q${point.x},${point.y} ${corner.to.x},${corner.to.y}`;
  };
  const rest = points.slice(1).map((point, index) => segment(point, index + 1));
  if (!closed) {
    return [`M${first.x},${first.y}`, ...rest].join("");
  }
  const start = corners[0]?.to ?? first;
  return [`M${start.x},${start.y}`, ...rest, corners[0] === undefined ? "" : segment(first, 0), "z"].join("");
}

function roundedCorner(previous: Vector, point: Vector, next: Vector, radius: number) {
  const before = distance(previous, point);
  const after = distance(point, next);
  if (before === 0 || after === 0) {
    return undefined;
  }
  const cut = Math.min(radius, before / 2, after / 2);
  return { from: towards(point, previous, cut / before), to: towards(point, next, cut / after) };
}

export interface Arrow {
  head: string;
  base: Vector;
}

export function arrowLength(strokeWidth: number) {
  return Math.max(ARROW_LENGTH_FACTOR * strokeWidth, MIN_ARROW_LENGTH);
}

export function arrowAt(tip: Vector, from: Vector, strokeWidth: number): Arrow | undefined {
  const length = distance(from, tip);
  if (length === 0) {
    return undefined;
  }
  const size = Math.min(arrowLength(strokeWidth), length);
  const direction = { x: (tip.x - from.x) / length, y: (tip.y - from.y) / length };
  const base = { x: tip.x - direction.x * size, y: tip.y - direction.y * size };
  const half = size * ARROW_HALF_WIDTH;
  const left = { x: base.x - direction.y * half, y: base.y + direction.x * half };
  const right = { x: base.x + direction.y * half, y: base.y - direction.x * half };
  return { head: `M${tip.x},${tip.y}L${left.x},${left.y}L${right.x},${right.y}z`, base };
}

function distance(a: Vector, b: Vector) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function towards(from: Vector, to: Vector, fraction: number): Vector {
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}
