import type { Anchor, Point } from "./diagram";

export type Coordinate = readonly [number, number];

export interface StencilGeometry {
  outline?: Point[];
  details?: Point[][];
  holes?: Point[][];
  ports?: Record<Anchor, Coordinate>;
  center?: Coordinate;
}

export type QuarterTurn = 1 | 2 | 3;

export function turnPoint({ x, y }: Point, width: number, height: number, turn: QuarterTurn): Point {
  if (turn === 1) return { x: width - y, y: x };
  if (turn === 2) return { x: width - x, y: height - y };
  return { x: y, y: height - x };
}

export const ellipse = (cx: number, cy: number, rx: number, ry: number): Point[] =>
  Array.from({ length: 40 }, (_, i) => {
    const angle = i / 40 * Math.PI * 2;
    return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
  });

export function arc(cx: number, cy: number, rx: number, ry: number, start: number, span: number, steps = 12) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = start + span * i / steps;
    return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
  });
}

export function scaleOutline(w: number, h: number, coordinates: readonly Coordinate[]) {
  return coordinates.map(([x, y]) => ({ x: x * w, y: y * h }));
}

export function cubicPoint(from: Point, control1: Point, control2: Point, to: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u ** 3 * from.x + 3 * u ** 2 * t * control1.x + 3 * u * t ** 2 * control2.x + t ** 3 * to.x,
    y: u ** 3 * from.y + 3 * u ** 2 * t * control1.y + 3 * u * t ** 2 * control2.y + t ** 3 * to.y,
  };
}

export function appendCurve(points: Point[], w: number, h: number, control1: Coordinate, control2: Coordinate, end: Coordinate) {
  const from = points[points.length - 1];
  const [first, second, to] = scaleOutline(w, h, [control1, control2, end]);
  for (let step = 1; step <= 12; step++) points.push(cubicPoint(from, first, second, to, step / 12));
}
