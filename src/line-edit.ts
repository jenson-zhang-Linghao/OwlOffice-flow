import { connectorStyle, connectorPoints, drawsBelowConnectors, outlinePort, type Connector, type Point, type Shape, type Side } from "./diagram";
import { rotatedBox } from "./drawing-tools";

export function nearestSegment(points: Point[], at: Point) {
  let best = { index: -1, point: at, distance: Infinity };
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i+1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length2 = dx*dx + dy*dy;
    if (!length2) continue;
    const fraction = Math.min(1, Math.max(0, ((at.x-a.x)*dx + (at.y-a.y)*dy) / length2));
    const point = { x: a.x + dx*fraction, y: a.y + dy*fraction };
    const distance = Math.hypot(at.x - point.x, at.y - point.y);
    if (distance < best.distance) best = { index: i, point, distance };
  }
  return best;
}

export function addBend(line: Connector, points: Point[], at: Point) {
  const { index, point } = nearestSegment(points, at);
  if (index < 0 || points.some(p => Math.hypot(p.x-point.x, p.y-point.y) < .01)) return;
  const mode = connectorStyle(line).route;
  if (mode === "curve") return;
  if (mode === "straight") line.style = { ...line.style, route: "polyline" };
  const bends = points.slice(1, -1);
  bends.splice(index, 0, point);
  line.waypoints = bends;
}

export function removeBend(line: Connector, points: Point[], index: number) {
  if (index <= 0 || index >= points.length - 1) return;
  const bends = points.slice(1, -1).map(p => ({ ...p }));
  bends.splice(index-1, 1);
  if (connectorStyle(line).route === "orthogonal") {
    // Collapse a turn and its return leg together. A single removed corner
    // would be restored by orthogonal routing to avoid a diagonal.
    const a = points[index-1], b = points[index], c = points[index+1];
    if (a.x !== c.x && a.y !== c.y) {
      if (index === 1) bends.shift();
      else if (index === points.length - 2) bends.pop();
      else bends.splice(index-2, 2, a.x === b.x ? { x: c.x, y: a.y } : { x: a.x, y: c.y });
    }
  }
  if (bends.length) line.waypoints = bends;
  else delete line.waypoints;
}

type Box = Pick<Shape, "x" | "y" | "width" | "height">;

// Try the drop point first. In a short gap place the inserted step beside the
// connector, without moving existing shapes or modifying a locked neighbour.
function openPosition(node: Shape, at: Point, horizontal: boolean, boxes: Box[]) {
  const fits = (x: number, y: number) => boxes.every(b =>
    x + node.width + 12 <= b.x || x >= b.x + b.width + 12 ||
    y + node.height + 12 <= b.y || y >= b.y + b.height + 12);
  const x = at.x - node.width / 2, y = at.y - node.height / 2;
  if (fits(x,y)) return { x,y, shifted: false };
  for (let step = 1; step <= 80; step++) {
    for (const sign of [1,-1]) {
      const offset = sign * step * 12;
      const px = x + (horizontal ? 0 : offset), py = y + (horizontal ? offset : 0);
      if (fits(px,py)) return { x:px, y:py, shifted:true };
    }
  }
}

export function splitLine(line: Connector, nodes: Map<number, Shape>, at: Point, node: Shape, nextId: number) {
  const points = connectorPoints(line, nodes);
  const { index, point } = nearestSegment(points, at);
  if (index < 0) return;
  const a = points[index], b = points[index+1];
  const horizontal = Math.abs(b.x-a.x) >= Math.abs(b.y-a.y);
  const boxes: Box[] = Array.from(nodes.values()).filter(item => !drawsBelowConnectors(item)).map(rotatedBox);
  for (const end of [line.from, line.to]) {
    if (end.point) boxes.push({ ...end.point, width: 0, height: 0 });
  }
  const length = Math.hypot(b.x-a.x, b.y-a.y);
  const span = horizontal ? node.width : node.height;
  const center = length < span + 24 ? { x: (a.x+b.x)/2, y: (a.y+b.y)/2 } : point;
  const pos = openPosition(node, center, horizontal, boxes);
  if (!pos) return;
  node.x = pos.x;
  node.y = pos.y;
  node.layerIds = line.layerIds?.slice();
  const forward = horizontal ? b.x > a.x : b.y > a.y;
  const start: Side = horizontal ? "left" : "top", end: Side = horizontal ? "right" : "bottom";
  const first = structuredClone(line), second = structuredClone(line);
  first.to = { id: node.id, side: forward ? start : end };
  second.from = { id: node.id, side: forward ? end : start };
  // For a short gap, use two ports on the facing edge. Opposite ports
  // would send the line around the back of the adjacent nodes.
  if (pos.shifted && length < span + 24) {
    const side: Side = horizontal ? pos.y > center.y ? "top" : "bottom" : pos.x > center.x ? "left" : "right";
    const offset = Math.min(length / 5, span / 5) * (forward ? 1 : -1);
    const portAt = (delta: number) => {
      const point = horizontal
        ? { x: center.x + delta, y: pos.y + (side === "top" ? 0 : node.height) }
        : { x: pos.x + (side === "left" ? 0 : node.width), y: center.y + delta };
      return { ...outlinePort(node, point), side };
    };
    const incoming = portAt(-offset), outgoing = portAt(offset);
    if (incoming.x !== outgoing.x || incoming.y !== outgoing.y) {
      const ports = node.customPorts ??= [];
      first.to = { id: node.id, side, port: ports.push(incoming) - 1 };
      second.from = { id: node.id, side, port: ports.push(outgoing) - 1 };
    }
  }
  second.id = nextId;
  delete first.endText;
  delete second.startText;
  delete second.importedLabel;
  second.text = "";
  if (first.labelOffsets) delete first.labelOffsets.end;
  if (second.labelOffsets) {
    delete second.labelOffsets.start;
    delete second.labelOffsets.middle;
  }
  delete first.waypoints;
  delete second.waypoints;
  if (line.waypoints?.length && ["orthogonal","polyline"].includes(connectorStyle(line).route)) {
    const outside = (p: Point) => p.x < pos.x || p.y < pos.y || p.x > pos.x + node.width || p.y > pos.y + node.height;
    const before = points.slice(1, index+1).filter(outside);
    const after = points.slice(index+1, -1).filter(outside);
    if (before.length) first.waypoints = before;
    if (after.length) second.waypoints = after;
  }
  return { first, second, shifted: pos.shifted };
}
