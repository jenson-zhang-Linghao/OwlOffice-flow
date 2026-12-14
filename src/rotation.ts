import type { Diagram, Point, Shape } from "./diagram";
import { available, rotate, rotatedBox, rotateOnShape } from "./drawing-tools";
import { resizeGroup, type Grip } from "./groups";
import { bounds } from "./layout";

export type RotationFrame = ReturnType<typeof bounds> & { angle: number };
export const centerOf = (box: ReturnType<typeof bounds>) =>
  ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

function position(shape: Shape, center: Point) {
  return { x: center.x - shape.width / 2, y: center.y - shape.height / 2 };
}

// Reuse the same member's axes, even if the selection is reordered or saved.
// This keeps the center fixed when rotating an asymmetric selection repeatedly.
export function rotationFrame(nodes: Shape[]): RotationFrame {
  const reference = nodes.reduce((a, b) => a.id < b.id ? a : b);
  const angle = reference.rotation ?? 0;
  if (nodes.length === 1) return { ...bounds(nodes), angle };
  const local = bounds(nodes.map(node => {
    const at = rotate(centerOf(node), -angle);
    return rotatedBox({ ...node, ...position(node, at), rotation: (node.rotation ?? 0) - angle });
  }));
  const center = rotate(centerOf(local), angle);
  return { ...local, x: center.x - local.width/2, y: center.y - local.height/2, angle };
}

export function laneBox(lane: Shape, item: Shape) {
  const at = rotateOnShape(lane, centerOf(item), true);
  return rotatedBox({ ...item, ...position(item, at), rotation: (item.rotation ?? 0) - (lane.rotation ?? 0) });
}

export function insideLane(lane: Shape, body: Point, item: Shape) {
  const box = laneBox(lane, item);
  const epsilon = 1e-5;
  return box.x >= lane.x + body.x - epsilon && box.y >= lane.y + body.y - epsilon &&
    box.x + box.width <= lane.x + lane.width + epsilon && box.y + box.height <= lane.y + lane.height + epsilon;
}

export function dragDegrees(frame: RotationFrame, start: Point, current: Point, snap: boolean) {
  const center = centerOf(frame);
  const angle = (p: Point) => Math.atan2(p.y - center.y, p.x - center.x) * 180 / Math.PI;
  const delta = (angle(current) - angle(start) + 540) % 360 - 180;
  const step = snap ? 15 : 1;
  return Math.round((frame.angle + delta) / step) * step - frame.angle;
}

export function rotateSelection(page: Diagram, before: Diagram, ids: Set<number>, pivot: Point, degrees: number) {
  const transform = (point: Point) => rotate(point, degrees, pivot.x, pivot.y);
  const originals = new Map(before.shapes.map(node => [node.id, node]));
  const changed = new Set<number>();
  for (const node of page.shapes) {
    const original = originals.get(node.id);
    if (!original || !ids.has(node.id) || original.locked || !available(before, original)) continue;
    changed.add(node.id);
    const rotation = ((original.rotation ?? 0) + degrees) % 360;
    if (rotation) node.rotation = rotation;
    else delete node.rotation;
    const center = centerOf(original);
    const next = transform(center);
    node.x = original.x + (next.x - center.x);
    node.y = original.y + (next.y - center.y);
  }
  const routes = new Map(before.connectors.map(line => [line.id, line.waypoints]));
  for (const line of page.connectors) {
    const points = routes.get(line.id);
    if (points && changed.has(line.from.id) && changed.has(line.to.id) && available(before, line)) {
      line.waypoints = points.map(transform);
    }
  }
}

// Resize in the selection's local axes. All pointer moves refer to the same
// snapshot, so a corner opposite the one being dragged stays in place.
export function resizeInFrame(page: Diagram, before: Diagram, ids: Set<number>, frame: RotationFrame,
  width: number, height: number, grip: Grip, proportional: boolean) {
  const editable = page.layers ? { ...page, connectors: page.connectors.filter(line => available(page, line)) } : page;
  const mixed = before.shapes.some(node => ids.has(node.id) && (node.rotation ?? 0) !== frame.angle);
  if (!frame.angle) return resizeGroup(editable, before, ids, frame, width, height, grip, proportional || mixed);
  const center = centerOf(frame);
  const local = (p: Point) => rotate(p, -frame.angle, center.x, center.y);
  const world = (p: Point) => rotate(p, frame.angle, center.x, center.y);
  const source = { ...before,
    shapes: before.shapes.filter(node => ids.has(node.id)).map(node => ({ ...node, ...position(node, local(centerOf(node))) })),
    connectors: before.connectors.filter(line => ids.has(line.from.id) && ids.has(line.to.id))
      .map(line => ({ ...line, waypoints: line.waypoints?.map(local) })),
  };
  resizeGroup(editable, source, ids, frame, width, height, grip, proportional || mixed);
  for (const node of page.shapes) {
    if (ids.has(node.id)) Object.assign(node, position(node, world(centerOf(node))));
  }
  for (const line of editable.connectors) {
    if (line.waypoints && ids.has(line.from.id) && ids.has(line.to.id)) line.waypoints = line.waypoints.map(world);
  }
}
