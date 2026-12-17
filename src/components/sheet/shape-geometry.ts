import type { BorderStyle } from "@/script";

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

export function rectPath({ width, height }: Size, inset: number, radius: number): string {
  const w = Math.max(0, width - 2 * inset);
  const h = Math.max(0, height - 2 * inset);
  const r = Math.min(Math.max(0, radius - inset), w / 2, h / 2);
  if (r === 0) {
    return `M${inset},${inset}h${w}v${h}h${-w}z`;
  }
  return [
    `M${inset + r},${inset}`,
    `h${w - 2 * r}`,
    `a${r},${r} 0 0 1 ${r},${r}`,
    `v${h - 2 * r}`,
    `a${r},${r} 0 0 1 ${-r},${r}`,
    `h${-(w - 2 * r)}`,
    `a${r},${r} 0 0 1 ${-r},${-r}`,
    `v${-(h - 2 * r)}`,
    `a${r},${r} 0 0 1 ${r},${-r}`,
    "z",
  ].join("");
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
