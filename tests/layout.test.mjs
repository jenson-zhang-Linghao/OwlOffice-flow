import assert from "node:assert/strict";
import test from "node:test";
import { bounds, layoutOffsets, snapToShapes } from "../src/layout.ts";

const box = (x, y, width = 20, height = 20) => ({ x, y, width, height });

test("align all six ways against the selection bounds, including negative coordinates", () => {
  const first = box(-20, -30), second = box(20, 40, 40, 10);
  const items = [first, second];
  assert.deepEqual(bounds(items), box(-20, -30, 80, 80));
  for (const [mode, axis, positions] of [
    ["left", "x", [-20, -20]], ["center", "x", [10, 0]], ["right", "x", [40, 20]],
    ["top", "y", [-30, -30]], ["middle", "y", [0, 5]], ["bottom", "y", [30, 40]],
  ]) {
    const moves = layoutOffsets(items, "align-" + mode, true);
    assert.deepEqual(items.map(item => item[axis] + (moves.get(item)?.[axis] ?? 0)), positions);
  }
});

test("distribution keeps endpoints fixed and accounts for unequal widths", () => {
  const mid = box(28, 50, 40);
  const items = [box(120, -10, 60), mid, box(0, 0)];
  assert.deepEqual([...layoutOffsets(items, "distribute-x", true)], [[mid, { x: 22, y: 0 }]]);
  assert.deepEqual([...layoutOffsets(items, "distribute-x", false)], [[mid, { x: 32, y: 0 }]]);
  assert.equal(mid.x, 28);
});

test("vertical spacing rejects overlap and makes no edit to a pair", () => {
  const a = box(0, -10), b = box(40, 0), c = box(2, 10);
  assert.equal(layoutOffsets([a, b, c], "distribute-y", true), undefined);
  assert.equal(layoutOffsets([a, c], "distribute-y", true).size, 0);
  c.y = 60;
  assert.deepEqual([...layoutOffsets([c, b, a], "distribute-y", true)], [[b, { x: 0, y: 25 }]]);
});

test("guides take precedence over grid per axis with a screen-space threshold", () => {
  const group = bounds([box(-20, 0), box(20, 0)]);
  const others = [box(110, 80)];
  const raw = { x: 107, y: 33 }, grid = { x: 108, y: 36 };
  const result = snapToShapes(group, others, raw, grid, 1);
  assert.deepEqual(result.delta, { x: 110, y: 36 });
  assert.deepEqual(result.guides, [{ axis: "x", at: 120, start: 28, end: 108 }]);
  assert.deepEqual(snapToShapes(group, others, raw, grid, 2), { delta: grid, guides: [] });
});

test("moving along one axis never shifts the untouched axis to a nearby target", () => {
  const delta = { x: 0, y: 20 };
  assert.deepEqual(snapToShapes(box(0, 0), [box(2, 60)], delta, delta, 1), { delta, guides: [] });
});
