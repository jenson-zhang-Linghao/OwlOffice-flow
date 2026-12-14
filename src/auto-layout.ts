import type { Connector, Point, Shape } from "./diagram";

export type LayoutBox = Point & { width: number; height: number };
export type Unit = LayoutBox & { members: Shape[] };

// Assign the longest forward rank. When a cycle has no remaining source,
// open it at the first reachable vertex and leave the return edge intact.
function ranks(items: Unit[], lines: Connector[]) {
  const owner = new Map<number, Unit>();
  const children = new Map<Unit, Set<Unit>>();
  const incoming = new Map<Unit, number>();
  const depth = new Map<Unit, number>();
  for (const item of items) {
    for (const member of item.members) owner.set(member.id, item);
    children.set(item, new Set());
    incoming.set(item, 0);
  }
  for (const line of lines) {
    const from = owner.get(line.from.id), to = owner.get(line.to.id);
    if (!from || !to || from === to || children.get(from)!.has(to)) continue;
    children.get(from)!.add(to);
    incoming.set(to, incoming.get(to)! + 1);
  }
  const queue = items.filter(item => !incoming.get(item));
  if (queue.length === items.length) return items.map(item => [item]);
  const levels: Unit[][] = [];
  let cursor = 0;
  while (incoming.size) {
    if (cursor === queue.length) {
      const remaining = [...incoming.keys()];
      queue.push(remaining.find(item => depth.has(item)) ?? remaining[0]);
    }
    const item = queue[cursor++];
    incoming.delete(item);
    const layer = depth.get(item) ?? 0;
    (levels[layer] ??= []).push(item);
    for (const child of children.get(item)!) {
      if (!incoming.has(child)) continue;
      depth.set(child, Math.max(depth.get(child) ?? 0, layer + 1));
      const count = incoming.get(child)! - 1;
      incoming.set(child, count);
      if (!count) queue.push(child);
    }
  }
  return levels;
}

export const defaultLayout = { rankGap: 72, branchGap: 52, reduceCrossings: true };

// Alternately order each level by its neighbours above and below. Keep the
// original order on ties and accept a sweep only if it removes crossings.
function orderBranches(levels: Unit[][], lines: Connector[]) {
  if (levels.length < 2 || levels.every(row => row.length === 1)) return levels;
  const owner = new Map<number, Unit>(), level = new Map<Unit, number>();
  levels.forEach((row, i) => row.forEach(node => {
    level.set(node, i);
    node.members.forEach(member => owner.set(member.id, node));
  }));
  const before = new Map<Unit, Set<Unit>>(), after = new Map<Unit, Set<Unit>>();
  for (const line of lines) {
    const from = owner.get(line.from.id), to = owner.get(line.to.id);
    if (!from || !to || level.get(to)! !== level.get(from)! + 1) continue;
    if (!before.has(to)) before.set(to, new Set());
    if (!after.has(from)) after.set(from, new Set());
    before.get(to)!.add(from);
    after.get(from)!.add(to);
  }
  const rows = levels.map(row => row.slice());
  const position = new Map<Unit, number>();
  const indexRow = (row: Unit[]) => row.forEach((node, i) => position.set(node, i));
  rows.forEach(indexRow);
  // Count edge inversions between adjacent levels. Edges sharing either
  // endpoint do not cross, so insert each source's targets as one batch.
  function crossings() {
    let count = 0;
    for (let i = 1; i < rows.length; i++) {
      const counts = new Int32Array(rows[i].length + 1);
      let seen = 0;
      for (const source of rows[i-1]) {
        const targets = after.get(source);
        if (!targets) continue;
        for (const target of targets) {
          count += seen;
          for (let j = position.get(target)! + 1; j > 0; j -= j & -j) count -= counts[j];
        }
        for (const target of targets) {
          seen++;
          for (let j = position.get(target)! + 1; j < counts.length; j += j & -j) counts[j]++;
        }
      }
    }
    return count;
  }
  let best = levels, score = crossings();
  for (let pass = 0; pass < 4 && score; pass++) {
    const reverse = pass % 2 === 1;
    for (const row of reverse ? rows.slice().reverse() : rows) {
      if (row.length === 1) continue;
      const means = new Map<Unit, number>();
      for (const node of row) {
        const adjacent = (reverse ? after : before).get(node);
        if (!adjacent) continue;
        let sum = 0;
        for (const other of adjacent) sum += position.get(other)!;
        means.set(node, sum / adjacent.size);
      }
      const ordered = row.filter(node => means.has(node)).sort((a,b) => means.get(a)! - means.get(b)!);
      let next = 0;
      row.forEach((node,i) => { if (means.has(node)) row[i] = ordered[next++]; });
      indexRow(row);
    }
    const current = crossings();
    if (current < score) {
      score = current;
      best = rows.map(row => row.slice());
    }
  }
  return best;
}

export function autoLayout(items: Unit[], lines: Connector[], horizontal: boolean, fixed: LayoutBox[], region?: LayoutBox,
  options = defaultLayout) {
  const result = new Map<Unit, Point>();
  if (items.length < 2) return result;
  const main = horizontal ? "x" : "y", cross = horizontal ? "y" : "x";
  const length = horizontal ? "width" : "height", span = horizontal ? "height" : "width";
  const { rankGap, branchGap, reduceCrossings } = options;
  const ordered = ranks(items, lines).map(level => level.sort((a,b) => a[cross] - b[cross]));
  const levels = reduceCrossings ? orderBranches(ordered, lines) : ordered;
  const sizes = levels.map(level => Math.max(...level.map(item => item[length])));
  const breadths = levels.map(level => level.reduce((sum, item) => sum + item[span], 0) + branchGap * (level.length - 1));
  const extent = sizes.reduce((sum, n) => sum + n, 0) + rankGap * (levels.length - 1);
  const breadth = Math.max(...breadths);
  if (region && (breadth > region[span] || extent > region[length])) return result;
  const origin = (axis: keyof Point, size: "width" | "height", total: number) =>
    region ? region[axis] + (region[size] - total) / 2 : Math.min(...items.map(item => item[axis]));
  let along = origin(main, length, extent);
  const start = origin(cross, span, breadth);
  const obstacles = [...fixed].sort((a,b) => a[cross] - b[cross]);
  for (const [i, level] of levels.entries()) {
    let across = start + (breadth - breadths[i]) / 2;
    for (const item of level) {
      const at = along + (sizes[i] - item[length]) / 2;
      for (const other of obstacles) {
        if (at + item[length] + 12 <= other[main] || other[main] + other[length] + 12 <= at) continue;
        if (across < other[cross] + other[span] + 12 && across + item[span] + 12 > other[cross]) {
          across = other[cross] + other[span] + 24;
        }
      }
      if (region && across + item[span] > region[cross] + region[span]) return new Map<Unit, Point>();
      result.set(item, horizontal ? { x: at, y: across } : { x: across, y: at });
      across += item[span] + branchGap;
    }
    along += sizes[i] + rankGap;
  }
  return result;
}
