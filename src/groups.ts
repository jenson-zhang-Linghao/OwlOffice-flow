import type { Diagram, Point, Shape } from "./diagram";

export function expandSelection(shapes: Shape[], ids: Iterable<number>) {
  const selected = new Set(ids);
  if (!selected.size) return selected;
  const groups = new Set<number>();
  for (const shape of shapes) {
    if (shape.groupId && selected.has(shape.id)) groups.add(shape.groupId);
  }
  if (groups.size) for (const shape of shapes) {
    if (shape.groupId && groups.has(shape.groupId)) selected.add(shape.id);
  }
  return selected;
}

export function singleGroup(shapes: Shape[]) {
  return shapes.length > 1 && !!shapes[0].groupId && shapes.every(item => item.groupId === shapes[0].groupId);
}

// groupId is the current selection boundary, followed by nested groups from outside in.
export function groupPath(shape: Shape) {
  return shape.groupId ? [shape.groupId, ...(shape.innerGroups ?? [])] : [];
}

export function setGroupPath(shape: Shape, path: number[]) {
  if (path.length) shape.groupId = path[0];
  else delete shape.groupId;
  if (path.length > 1) shape.innerGroups = path.slice(1);
  else delete shape.innerGroups;
}

// A paste remaps every level together. Wrapping a selection preserves the previous groups.
export function assignGroups(existing: Shape[], members: Shape[], merge = false) {
  const used = new Set(existing.flatMap(groupPath));
  const mapping = new Map<number, number>();
  let next = 1;
  const allocate = () => {
    while (used.has(next)) next++;
    return next++;
  };
  const outer = merge ? allocate() : undefined;
  for (const shape of members) {
    const path = groupPath(shape);
    setGroupPath(shape, outer ? [outer, ...path] : path.map(id => {
      if (!mapping.has(id)) mapping.set(id, allocate());
      return mapping.get(id)!;
    }));
  }
}

export const grips = ["se", "s", "sw", "w", "nw", "n", "ne", "e"] as const;
export type Grip = typeof grips[number];

// In screen pixels, keep adjacent handles separate and leave room to drag
// the center of a very small node. Convert the result back to SVG units.
export function resizeAxis(length: number, zoom: number) {
  const half = length * zoom / 2;
  const offset = Math.max(5, 12 - half);
  return { pad: offset / zoom, hit: Math.min(20, half + offset) / zoom };
}

export function resizeGroup(diagram: Diagram, original: Diagram, ids: Set<number>,
  box: Point & { width: number; height: number }, width: number, height: number, grip: Grip = "se", uniform = false) {
  const members = original.shapes.filter(shape => ids.has(shape.id));
  const minX = Math.max(...members.map(shape => Math.min(1, 30 / shape.width)));
  const minY = Math.max(...members.map(shape => Math.min(1, 24 / shape.height)));
  let sx = Math.max(width / box.width, minX);
  let sy = Math.max(height / box.height, minY);
  if (uniform && grip.length === 2) {
    const factor = Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy;
    sx = sy = Math.max(minX, minY, factor);
  }
  const fixedX = box.x + (grip.includes("w") ? box.width : 0);
  const fixedY = box.y + (grip.includes("n") ? box.height : 0);
  const transform = (point: Point) => ({
    x: fixedX + (point.x - fixedX) * sx, y: fixedY + (point.y - fixedY) * sy,
  });
  // Dragging is measured from a fixed snapshot, never from the last pointer event.
  const before = new Map(members.map(item => [item.id, item]));
  for (const shape of diagram.shapes) {
    const source = before.get(shape.id);
    if (source) Object.assign(shape, transform(source), { width: source.width * sx, height: source.height * sy });
  }
  const routes = new Map(original.connectors.map(line => [line.id, line.waypoints]));
  for (const line of diagram.connectors) {
    const points = routes.get(line.id);
    if (points && ids.has(line.from.id) && ids.has(line.to.id)) line.waypoints = points.map(transform);
  }
}
