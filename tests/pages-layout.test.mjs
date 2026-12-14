import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import JSZip from "jszip";
import { autoLayout } from "../src/auto-layout.ts";
import { resizeGroup } from "../src/groups.ts";

const unit = (id, x = 0, y = 0) => ({ x, y, width: 70, height: 40, members: [{ id }] });
const edge = (a, b) => ({ from: { id: a }, to: { id: b } });

test("auto layout keeps branches together, preserves a cycle and separates the join", () => {
  const items = [1, 2, 3, 4].map(id => unit(id));
  const lines = [edge(1, 2), edge(1, 3), edge(2, 4), edge(3, 4), edge(4, 1)];
  for (const horizontal of [true, false]) {
    const positions = autoLayout(items, lines, horizontal, []);
    const [root, a, b, join] = items.map(node => positions.get(node));
    const main = horizontal ? "x" : "y", cross = horizontal ? "y" : "x";
    assert.equal(a[main], b[main]);
    assert(a[main] > root[main] && join[main] > a[main]);
    assert(Math.abs(a[cross] - b[cross]) >= 70);
  }
  assert.equal(lines.length, 5);
});

test("fixed shapes are excluded from placement and narrow lanes retain their layout", () => {
  const a = unit(1), b = unit(2);
  const moves = autoLayout([a,b], [edge(1,2)], true, [unit(3)]);
  assert(moves.get(a).y >= 40);
  const small = { x: 20, y: 30, width: 150, height: 70 };
  assert.equal(autoLayout([a,b], [], true, [], small).size, 0);
});

test("west and north resize about the opposite corner and preserve internal bends", () => {
  const first = { ...unit(1), id: 1 }, second = { ...unit(2, 130, 60), id: 2 };
  const source = { shapes: [first, second], connectors: [{ id: 3, ...edge(1,2), waypoints: [{ x: 90, y: 40 }] }] };
  const next = structuredClone(source);
  resizeGroup(next, source, new Set([1,2]), { x: 0, y: 0, width: 200, height: 100 }, 400, 110, "nw", true);
  assert.equal(next.shapes[0].x, -200);
  assert.equal(next.shapes[0].y, -100);
  assert.equal(next.shapes[1].x + next.shapes[1].width, 200);
  assert.deepEqual(next.connectors[0].waypoints, [{ x: -20, y: -20 }]);
});

test("VSDX has related page parts, native groups, unique IDs and escaped page names", async () => {
  // Match Vite's extensionless source imports in the Node 24 test runner.
  const hooks = registerHooks({ resolve(specifier, context, resolve) {
    if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
      return resolve(specifier + ".ts", context);
    }
    return resolve(specifier, context);
  } });
  try {
    const { writeVsdx } = await import("../src/vsdx.ts");
    const { newDiagram, sampleDiagram } = await import("../src/diagram.ts");
    const a = sampleDiagram(), b = newDiagram();
    a.shapes[0].groupId = a.shapes[1].groupId = 1;
    b.title = 'A & "B"';
    const zip = await JSZip.loadAsync(await writeVsdx([a,b]));
    const text = path => zip.file("visio/pages/" + path).async("string");
    assert.match(await text("pages.xml"), /Name="A &amp; &quot;B&quot;"/);
    assert.match(await text("_rels/pages.xml.rels"), /Id="rId2".*Target="page2.xml"/);
    assert.match(await text("page2.xml"), /<Shapes><\/Shapes>/);
    const first = await text("page1.xml");
    assert.match(first, /Type="Group"[^>]*NameU="Flow.Group\./);
    assert.match(first, /LOCTOPAR\(/);
    const ids = [...first.matchAll(/<Shape ID="(\d+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    assert.equal(ids.length, a.shapes.length + a.connectors.length + 1);
  } finally {
    hooks.deregister();
  }
});
