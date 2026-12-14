import assert from "node:assert/strict";
import test from "node:test";
import { avoidObstacles } from "../src/routing.ts";
import { assignGroups, expandSelection, resizeAxis, resizeGroup, singleGroup } from "../src/groups.ts";
import { nextPosition } from "../src/quick-create.ts";

const box = (x, y, width = 40, height = 40) => ({ x, y, width, height });

function verifyPath(path, expected, obstacles) {
  assert.deepEqual(path[0], expected[0]);
  assert.deepEqual(path.at(-1), expected.at(-1));
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    assert(a.x === b.x || a.y === b.y);
    for (const rect of obstacles) {
      assert(Math.max(a.x, b.x) <= rect.x || Math.min(a.x, b.x) >= rect.x + rect.width ||
        Math.max(a.y, b.y) <= rect.y || Math.min(a.y, b.y) >= rect.y + rect.height);
    }
  }
}

test("automatic routing leaves a clear path untouched", () => {
  const path = [{ x: 40, y: 20 }, { x: 400, y: 20 }];
  assert.equal(avoidObstacles(path, box(0, 0), box(400, 0), "right", "left", [box(80, 50)]), path);
});

test("automatic routing checks new detours against secondary obstacles", () => {
  const path = [{ x: 40, y: 20 }, { x: 400, y: 20 }];
  const obstacles = [box(90, 0), box(180, -70, 60, 75), box(180, 35, 70, 60), box(300, -20)];
  const result = avoidObstacles(path, box(0, 0), box(400, 0), "right", "left", obstacles);
  verifyPath(result, path, obstacles);
  assert(result[1].x > 40 && result.at(-2).x < 400);
});

test("vertical route fits through a tight exit and preserves negative coordinates", () => {
  const path = [{ x: -10, y: -150 }, { x: -10, y: 40 }];
  const obstacles = [box(-35, -140, 50, 80)];
  const result = avoidObstacles(path, box(-30, -190), box(-30, 40), "bottom", "top", obstacles);
  verifyPath(result, path, obstacles);
});

test("quick insertion skips occupied positions in both directions", () => {
  const source = box(0, 0), draft = box(0, 0, 60, 20);
  assert.deepEqual(nextPosition(source, "right", draft, [box(200, 5), box(110, 0)]), { x: 304, y: 10 });
  assert.deepEqual(nextPosition(source, "top", draft, [box(0, -100)]), { x: -10, y: -184 });
  assert.deepEqual(nextPosition(source, "left", draft, []), { x: -124, y: 10 });
  assert.deepEqual(nextPosition(source, "bottom", draft, []), { x: -10, y: 104 });
});

test("group selection expands once and copies receive independent group IDs", () => {
  const nodes = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assignGroups(nodes, nodes.slice(0, 2), true);
  const copies = nodes.map(node => ({ ...node, id: node.id + 3 }));
  assignGroups(nodes, copies);
  const all = [...nodes, ...copies];
  assert(singleGroup(copies.slice(0, 2)));
  assert(!singleGroup(copies));
  assert.deepEqual(expandSelection(all, [2, 3]), new Set([1, 2, 3]));
  assert.deepEqual(expandSelection(all, [4]), new Set([4, 5]));
});

test("resize handles cover the selected border at every working zoom", () => {
  for (const zoom of [.25, .5, 1, 1.5, 2]) {
    const {pad, hit} = resizeAxis(160, zoom);
    assert.equal(pad * zoom, 5);
    assert.equal(hit * zoom, 20);
    assert.ok(hit / 2 > pad);
  }
});

test("tiny selections keep a draggable center and separate adjacent resize targets", () => {
  for (const zoom of [.005, .01, .1, .5, 1, 2]) {
    for (const length of [1, 12, 24, 52, 158]) {
      const {pad, hit} = resizeAxis(length, zoom);
      const spacing = length / 2 + pad;
      assert.ok(hit <= spacing + 1e-8);
      assert.ok((spacing - hit / 2) * zoom >= 6 - 1e-8);
      assert.ok(hit * zoom >= 12 - 1e-8);
    }
  }
});

test("resize is based on the original group and only scales internal waypoints", () => {
  const shapes = [0, 60, 120].map((x, id) => ({ id, ...box(x, 0) }));
  const connectors = [1, 2].map(id => ({ id, from: { id: 0 }, to: { id }, waypoints: [{ x: 50, y: 5 }] }));
  const original = { shapes, connectors }, current = structuredClone(original);
  const ids = new Set([0, 1]);
  for (const width of [120, 200]) resizeGroup(current, original, ids, box(0, 0, 100, 40), width, 60);
  assert.equal(current.shapes[1].x, 120);
  assert.deepEqual(current.shapes[2], shapes[2]);
  assert.deepEqual(current.connectors[0].waypoints, [{ x: 100, y: 7.5 }]);
  assert.deepEqual(current.connectors[1], connectors[1]);
});
