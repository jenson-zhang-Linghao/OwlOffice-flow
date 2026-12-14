import type { Point, Shape } from "./diagram";

type Box = Pick<Shape, "x" | "y" | "width" | "height">;
type Axis = keyof Point;
const size = { x: "width", y: "height" } as const;

export function bounds(boxes: Box[]): Box {
  const x = Math.min(...boxes.map(box => box.x));
  const y = Math.min(...boxes.map(box => box.y));
  return { x, y, width: Math.max(...boxes.map(box => box.x + box.width)) - x,
    height: Math.max(...boxes.map(box => box.y + box.height)) - y };
}

const alignment = {
  "align-left": ["x", 0], "align-center": ["x", .5], "align-right": ["x", 1],
  "align-top": ["y", 0], "align-middle": ["y", .5], "align-bottom": ["y", 1],
} as const;
export type LayoutAction = keyof typeof alignment | "distribute-x" | "distribute-y";

export function alignmentPosition(box: Box, area: Box, action: keyof typeof alignment) {
  const [axis, fraction] = alignment[action];
  return { axis, value: area[axis] + (area[size[axis]] - box[size[axis]]) * fraction };
}

export function layoutOffsets<T extends Box>(boxes: T[], action: LayoutAction, equalGaps: boolean) {
  const offsets = new Map<T, Point>();
  const offset = (item: T, axis: Axis, delta: number) => {
    if (Math.abs(delta) > 1e-8) offsets.set(item, { x: 0, y: 0, [axis]: delta });
  };
  if (boxes.length < 2) return offsets;
  if (action !== "distribute-x" && action !== "distribute-y") {
    const area = bounds(boxes);
    for (const box of boxes) {
      const { axis, value } = alignmentPosition(box, area, action);
      offset(box, axis, value - box[axis]);
    }
    return offsets;
  }
  if (boxes.length < 3) return offsets;
  const axis = action === "distribute-x" ? "x" : "y";
  const span = size[axis];
  const anchor = (box: T) => box[axis] + (equalGaps ? 0 : box[span] / 2);
  const sorted = [...boxes].sort((a, b) => anchor(a) - anchor(b));
  const first = sorted[0], last = sorted.at(-1)!;
  const occupied = equalGaps ? sorted.slice(0, -1).reduce((sum, item) => sum + item[span], 0) : 0;
  const step = (anchor(last) - anchor(first) - occupied) / (sorted.length - 1);
  if (step < -1e-8) return undefined;
  let cursor = anchor(first);
  for (let i = 1; i < sorted.length - 1; i++) {
    cursor += step + (equalGaps ? sorted[i - 1][span] : 0);
    offset(sorted[i], axis, cursor - anchor(sorted[i]));
  }
  return offsets;
}

export type Guide = { axis: Axis; at: number; start: number; end: number; gap?: number };
const endOf = (b: Box, axis: Axis) => b[axis] + b[size[axis]];

// Only the two nearest neighbours on either side can define a repeating gap.
// Require a shared row or column to avoid snapping to a distant branch.
function spacing(box: Box, others: Box[], raw: Point, axis: Axis, limit: number) {
  const cross = axis === "x" ? "y" : "x";
  const low = box[axis] + raw[axis], high = low + box[size[axis]];
  const min = box[cross] + raw[cross], max = min + box[size[cross]];
  let left: Box | undefined, prev: Box | undefined, right: Box | undefined, next: Box | undefined;
  for (const b of others) {
    if (b[cross] >= max || endOf(b, cross) <= min) continue;
    if (endOf(b, axis) <= low) {
      if (!left || endOf(b, axis) > endOf(left, axis)) { prev = left; left = b; }
      else if (!prev || endOf(b, axis) > endOf(prev, axis)) prev = b;
    } else if (b[axis] >= high) {
      if (!right || b[axis] < right[axis]) { next = right; right = b; }
      else if (!next || b[axis] < next[axis]) next = b;
    } else return;
  }
  let result: { shift: number; boxes: [Box, Box]; starts: number[]; gap: number } | undefined;
  const consider = (gap: number, offset: number, a: Box, b: Box, starts: number[]) => {
    if (gap <= 0 || Math.abs(offset) >= limit || (!raw[axis] && offset !== 0)) return;
    if (Math.max(min,a[cross],b[cross]) >= Math.min(max,endOf(a,cross),endOf(b,cross))) return;
    if ((left && low + offset < endOf(left,axis)) || (right && high + offset > right[axis])) return;
    limit = Math.abs(offset);
    result = { shift: raw[axis] + offset, boxes: [a,b], starts, gap };
  };
  if (left && right) {
    const start = endOf(left, axis);
    const gap = (right[axis] - start - box[size[axis]]) / 2;
    consider(gap, start + gap - low, left, right, [start, right[axis] - gap]);
  }
  if (left && prev) {
    const gap = left[axis] - endOf(prev, axis);
    consider(gap, endOf(left,axis) + gap - low, prev, left, [endOf(prev,axis), endOf(left,axis)]);
  }
  if (right && next) {
    const gap = next[axis] - endOf(right,axis);
    consider(gap, right[axis] - gap - high, right, next, [right[axis] - gap, endOf(right,axis)]);
  }
  return result;
}

// Match the raw pointer position before grid rounding. A group moves as one box.
export function snapToShapes(box: Box, others: Box[], raw: Point, grid: Point, zoom: number, equal = true, align = true) {
  const delta = { ...grid };
  const guides: Guide[] = [];
  for (const axis of ["x", "y"] as const) {
    const cross = axis === "x" ? "y" : "x";
    let best = 5 / zoom, nearest = Infinity;
    let match: { at: number; target: Box } | undefined;
    const fractions = [[0,0],[.5,.5],[1,1],[0,1],[1,0]];
    if (align) for (const target of others) {
      const separation = Math.abs(target[cross] + target[size[cross]]/2 - box[cross] - raw[cross] - box[size[cross]]/2);
      for (const [source, dest] of fractions) {
        const at = target[axis] + target[size[axis]] * dest;
        const shift = at - box[axis] - box[size[axis]] * source;
        const distance = Math.abs(shift - raw[axis]);
        if (distance > best || (distance === best && (!match || separation >= nearest)) || (!raw[axis] && shift !== 0)) continue;
        best = distance;
        nearest = separation;
        delta[axis] = shift;
        match = { at, target };
      }
    }
    const gap = equal && spacing(box, others, raw, axis, 5 / zoom);
    if (gap && Math.abs(gap.shift - raw[axis]) <= best) {
      if (gap.shift !== delta[axis]) match = undefined;
      delta[axis] = gap.shift;
      const at = Math.max(...gap.boxes.map(b => endOf(b, cross)));
      for (const start of gap.starts) guides.push({ axis, at, start, end: start + gap.gap, gap: gap.gap });
    }
    if (match) {
      const { target, at } = match;
      guides.push({ axis, at, start: target[cross], end: endOf(target,cross) });
    }
  }
  for (const guide of guides) {
    const cross = guide.axis === "x" ? "y" : "x";
    const start = box[cross] + delta[cross];
    if (guide.gap !== undefined) guide.at = Math.max(guide.at, start + box[size[cross]]) + 12 / zoom;
    else {
      guide.start = Math.min(guide.start, start) - 8 / zoom;
      guide.end = Math.max(guide.end, start + box[size[cross]]) + 8 / zoom;
    }
  }
  return { delta, guides };
}
