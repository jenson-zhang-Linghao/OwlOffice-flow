import type { ConnectorStyle, Diagram, Point, Shape } from "./diagram";

export type Layer = { name: string; visible: boolean; locked: boolean };
type Member = { layerIds?: number[] };
export const members = (object: Member) => object.layerIds?.length ? object.layerIds : [0];
export const visible = (page: Diagram, item: Member) =>
  !page.layers || members(item).some(i => page.layers?.[i]?.visible);
export const available = (page: Diagram, item: Member) =>
  visible(page, item) && !members(item).some(i => page.layers?.[i]?.locked);

export function visibleDrawing(page: Diagram): Diagram {
  if (!page.layers) return page;
  const shapes = page.shapes.filter(shape => visible(page, shape));
  const ids = new Set(shapes.map(item => item.id));
  const connectors = page.connectors.filter(line => visible(page, line) &&
    (line.from.point || ids.has(line.from.id)) && (line.to.point || ids.has(line.to.id)));
  return { ...page, shapes, connectors };
}

// Layer indices are local to a Visio page. Removing a layer never deletes its objects.
export function removeLayer(page: Diagram, index: number) {
  if (!index || !page.layers?.[index]) return;
  page.layers.splice(index, 1);
  for (const object of [...page.shapes, ...page.connectors]) {
    const ids = members(object).filter(i => i !== index).map(i => i > index ? i - 1 : i);
    object.layerIds = ids.length ? ids : [0];
  }
}

export function rotate(point: Point, degrees = 0, cx = 0, cy = 0) {
  if (!degrees) return point;
  const a = degrees * Math.PI / 180;
  // Keep quarter turns exactly axis aligned for orthogonal route comparisons.
  const c = degrees % 90 === 0 ? Math.round(Math.cos(a)) : Math.cos(a);
  const s = degrees % 90 === 0 ? Math.round(Math.sin(a)) : Math.sin(a);
  const x = point.x - cx, y = point.y - cy;
  return { x: cx + x*c - y*s, y: cy + x*s + y*c };
}

export function rotateOnShape(shape: Shape, point: Point, inverse = false) {
  const cx = shape.x + shape.width/2, cy = shape.y + shape.height/2;
  const mirror = (p: Point) => shape.flipX || shape.flipY
    ? { x: shape.flipX ? 2*cx - p.x : p.x, y: shape.flipY ? 2*cy - p.y : p.y } : p;
  const angle = shape.rotation ?? 0;
  return inverse ? mirror(rotate(point, -angle, cx, cy)) : rotate(mirror(point), angle, cx, cy);
}

export function rotatedBox(shape: Shape) {
  if (!shape.rotation) return shape;
  const { x, y, width: w, height: h } = shape;
  const { x: c, y: s } = rotate({ x: 1, y: 0 }, shape.rotation);
  const width = w*Math.abs(c) + h*Math.abs(s), height = w*Math.abs(s) + h*Math.abs(c);
  return { ...shape, x: x + (w-width)/2, y: y + (h-height)/2, width, height };
}

type Segment = { at: number; low: number; high: number };
export type Bridges = Map<number, Point[]>;

// Index only previously drawn segments. A bridge belongs to the upper line and
// never becomes a waypoint, so dragging a segment or reordering lines is reversible.
export function bridgeIndex() {
  const horizontal: Segment[] = [], vertical: Segment[] = [];
  return (points: Point[], style: Pick<ConnectorStyle, "visible" | "body" | "route" | "jump" | "radius">) => {
    const result: Bridges = new Map();
    if (!style.visible || style.body !== "line" || style.route !== "orthogonal") return result;
    const pending: [Segment[], Segment][] = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i];
      const row = a.y === b.y;
      if (!row && a.x !== b.x) continue;
      const start = row ? a.x : a.y, end = row ? b.x : b.y;
      const at = row ? a.y : a.x;
      const margin = Math.max(9, style.radius + 6);
      const low = Math.min(start, end) + margin, high = Math.max(start, end) - margin;
      if (low >= high) continue;
      pending.push([row ? horizontal : vertical, { at, low, high }]);
      if (!style.jump) continue;
      const hits = (row ? vertical : horizontal).filter(o => o.at > low && o.at < high && at > o.low && at < o.high)
        .map(o => o.at).sort((x,y) => start < end ? x-y : y-x);
      let previous = Infinity;
      for (const n of hits) {
        if (Math.abs(n - previous) < 13) continue;
        if (!result.has(i)) result.set(i, []);
        result.get(i)!.push(row ? { x: n, y: at } : { x: at, y: n });
        previous = n;
      }
    }
    for (const [segments, entry] of pending) segments.push(entry);
    return result;
  };
}
