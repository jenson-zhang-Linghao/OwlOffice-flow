import type { Point, Shape, Side } from "./diagram";

type Box = Pick<Shape, "x" | "y" | "width" | "height">;
type Rect = { left: number; top: number; right: number; bottom: number };

function expand(box: Box, gap: number): Rect {
  return { left: box.x - gap, top: box.y - gap, right: box.x + box.width + gap, bottom: box.y + box.height + gap };
}

function crosses(a: Point, b: Point, r: Rect) {
  return Math.min(a.x, b.x) < r.right && Math.max(a.x, b.x) > r.left &&
    Math.min(a.y, b.y) < r.bottom && Math.max(a.y, b.y) > r.top;
}

function blocked(path: Point[], r: Rect) {
  return path.some((point, i) => i > 0 && crosses(path[i - 1], point, r));
}

function exit(point: Point, side: Side, rect: Rect): Point {
  return side === "left" || side === "right" ? { x: rect[side], y: point.y } : { x: point.x, y: rect[side] };
}

type State = { x: number; y: number; vertical: boolean; cost: number; score: number; previous?: State };

// A* on a grid of obstacle boundaries. Keep the arrival axis in the state
// so a slightly longer route can win if it has fewer bends.
function search(start: Point, end: Point, initialVertical: boolean, finalVertical: boolean, obstacles: Rect[]) {
  const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const xs = sorted([start.x, end.x, ...obstacles.flatMap(r => [r.left, r.right])]);
  const ys = sorted([start.y, end.y, ...obstacles.flatMap(r => [r.top, r.bottom])]);
  const point = (s: State) => ({ x: xs[s.x], y: ys[s.y] });
  const key = (s: State) => (s.y * xs.length + s.x) * 2 + Number(s.vertical);
  const costs = new Float64Array(xs.length * ys.length * 2).fill(Infinity);
  const first = { x: xs.indexOf(start.x), y: ys.indexOf(start.y), vertical: initialVertical, cost: 0, score: 0 };
  const queue: State[] = [first];
  costs[key(first)] = 0;
  while (queue.length) {
    const current = queue.pop()!;
    if (current.cost > costs[key(current)]) continue;
    const a = point(current);
    if (a.x === end.x && a.y === end.y) {
      const result: Point[] = [];
      for (let step: State | undefined = current; step; step = step.previous) result.push(point(step));
      return result.reverse();
    }
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const x = current.x + dx, y = current.y + dy;
      if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue;
      const b = { x: xs[x], y: ys[y] };
      const vertical = dx === 0;
      const distance = Math.abs(end.x - b.x) + Math.abs(end.y - b.y);
      const cost = current.cost + Math.abs(a.x - b.x) + Math.abs(a.y - b.y) +
        (vertical === current.vertical ? 0 : 24) + (!distance && vertical !== finalVertical ? 24 : 0) +
        // Break ties by turning early to leave space for labels on other branches.
        (!current.previous && vertical === initialVertical ? .01 : 0);
      const next = { x, y, vertical, cost, score: cost + distance, previous: current };
      if (costs[key(next)] <= cost || obstacles.some(rect => crosses(a, b, rect))) continue;
      costs[key(next)] = cost;
      let low = 0, high = queue.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (queue[mid].score > next.score) low = mid + 1;
        else high = mid;
      }
      queue.splice(low, 0, next);
    }
  }
}

export function avoidObstacles(path: Point[], source: Box, target: Box, from: Side, to: Side, others: Box[]) {
  if (path.length < 2) return path;
  const start = path[0], end = path.at(-1)!;
  if (!others.some(box => blocked(path, expand(box, 0))) &&
      !blocked(path.slice(1), expand(source, 0)) && !blocked(path.slice(0, -1), expand(target, 0))) return path;

  // Grow the grid only when a proposed path crosses another obstacle.
  // Limit work during pointer drags and retry narrow corridors with less padding.
  for (const gap of [12, 3]) {
    const head = expand(source, gap), tail = expand(target, gap);
    const a = exit(start, from, head), b = exit(end, to, tail);
    const obstacles = others.map(box => expand(box, gap));
    if (obstacles.some(r => crosses(start, a, r) || crosses(b, end, r))) continue;
    const active = new Set([head, tail]);
    let candidate = path;
    for (let pass = 0; pass < 8; pass++) {
      for (const r of obstacles) if (!active.has(r) && blocked(candidate, r)) active.add(r);
      if (active.size > 34) break;
      const middle = search(a, b, a.x === start.x, b.x === end.x, [...active]);
      if (!middle) break;
      candidate = [start, ...middle, end];
      if (!obstacles.some(r => blocked(candidate, r))) return candidate;
    }
  }
  return path;
}
