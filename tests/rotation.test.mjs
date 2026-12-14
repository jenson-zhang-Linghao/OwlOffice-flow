import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
const hooks = registerHooks({ resolve(specifier, context, resolve) {
  if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
    return resolve(specifier + ".ts", context);
  }
  return resolve(specifier, context);
} });
const { centerOf, dragDegrees, insideLane, resizeInFrame, rotateSelection, rotationFrame } = await import("../src/rotation.ts");
const { rotate } = await import("../src/drawing-tools.ts");
const { absolutePort, connectorPoints, createShape, sampleDiagram } = await import("../src/diagram.ts");
hooks.deregister();

function close(a, b) {
  assert(Math.hypot(a.x - b.x, a.y - b.y) < 1e-6, JSON.stringify({ a, b }));
}
const turn = (page, delta) => {
  const before = structuredClone(page);
  rotateSelection(page, before, new Set(page.shapes.map(node => node.id)), centerOf(rotationFrame(before.shapes)), delta);
};

test("asymmetric groups preserve their pivot and relative angles across repeated rotations", () => {
  const page = sampleDiagram();
  page.shapes[2].rotation = 30;
  const original = structuredClone(page);
  const pivot = centerOf(rotationFrame(page.shapes));
  for (const delta of [47, -133, 51, 35]) {
    turn(page, delta);
    page.shapes.reverse();
    close(centerOf(rotationFrame(page.shapes)), pivot);
  }
  page.shapes.forEach((item, i) => {
    close(item, original.shapes[i]);
    assert.equal(item.rotation, original.shapes[i].rotation);
  });
});

test("rotate from snapshot, skipping locked shapes, hidden layers and external bends", () => {
  const source = sampleDiagram();
  source.layers = [{ visible: true }, { visible: false }];
  source.shapes[2].locked = true;
  source.shapes[3].layerIds = [1];
  for (const line of source.connectors) line.waypoints = [{ x: 350, y: 120 }];
  const page = structuredClone(source);
  const ids = new Set([1,2,3,4]);
  const pivot = { x: 330, y: 120 };
  for (const degrees of [5, 45, 90]) rotateSelection(page, source, ids, pivot, degrees);
  assert.equal(page.shapes[0].rotation, 90);
  close(page.connectors[0].waypoints[0], { x: 330, y: 140 });
  assert.deepEqual(page.shapes.slice(2), source.shapes.slice(2));
  assert.deepEqual(page.connectors.slice(1), source.connectors.slice(1));
});

test("manual orthogonal lines remain editable and connected after arbitrary rotation", () => {
  const page = sampleDiagram();
  const line = page.connectors[0];
  line.waypoints = [{x: 330, y: 111}, {x: 400, y: 111}, {x: 400, y: 132}, {x: 330, y: 132}];
  const original = structuredClone(line);
  for (const degrees of [30, 15, 37, 8, -90]) {
    turn(page, degrees);
    const shapes = new Map(page.shapes.map(item => [item.id, item]));
    const points = connectorPoints(line, shapes);
    close(points[0], absolutePort(shapes.get(line.from.id), line.from.side));
    close(points.at(-1), absolutePort(shapes.get(line.to.id), line.to.side));
    assert(points.every((p, i) => !i || p.x === points[i-1].x || p.y === points[i-1].y));
    assert.equal(line.waypoints.length, 4);
  }
  line.waypoints.forEach((p, i) => close(p, original.waypoints[i]));
});

test("rotated lane containment uses the lane axes and excludes its title and outlying shapes", () => {
  const lane = createShape("swimlane", 1, { x: 80, y: 40 });
  const inside = createShape("process", 2, { x: 150, y: 60 });
  const outside = { ...inside, id: 3, y: lane.y };
  const page = { shapes: [lane, inside, outside], connectors: [] };
  const pivot = centerOf(lane);
  for (const degrees of [30, 90, -120]) {
    rotateSelection(page, structuredClone(page), new Set([1,2,3]), pivot, degrees);
    const body = { x: 100, y: 40 };
    assert(insideLane(lane, body, inside));
    assert(!insideLane(lane, body, outside));
  }
});

test("rotated group resize keeps its opposite corner fixed and respects proportions", () => {
  const page = sampleDiagram();
  page.shapes = page.shapes.slice(0,2);
  turn(page, 37);
  const before = structuredClone(page);
  const frame = rotationFrame(before.shapes);
  const corner = frame => {
    const c = centerOf(frame);
    return rotate({ x: frame.x, y: frame.y }, frame.angle, c.x, c.y);
  };
  for (const factor of [1.2, 1.6]) {
    resizeInFrame(page, before, new Set([1,2]), frame, frame.width * factor, frame.height, "se", true);
    const next = rotationFrame(page.shapes);
    close(corner(frame), corner(next));
    assert(Math.abs(next.height - frame.height * factor) < 1e-6);
  }
});

test("dragging across the signed angle boundary selects the short arc and Shift snaps absolute angles", () => {
  const frame = { x: -10, y: -10, width: 20, height: 20, angle: 11 };
  const p = d => rotate({ x: 30, y: 0 }, d);
  assert.equal(dragDegrees(frame, p(179), p(-175), false), 6);
  assert.equal(dragDegrees(frame, p(179), p(-175), true), 4);
});
