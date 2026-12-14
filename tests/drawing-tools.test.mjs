import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import JSZip from "jszip";
import { available, bridgeIndex, removeLayer, rotatedBox, visibleDrawing } from "../src/drawing-tools.ts";

const hooks = registerHooks({ resolve(specifier, context, resolve) {
  if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
    return resolve(specifier + ".ts", context);
  }
  return resolve(specifier, context);
} });
const { absolutePort, connectorPath, connectorStyle, createShape, outlinePort, sampleDiagram, worldAnchor } = await import("../src/diagram.ts");
const { writeVsdx } = await import("../src/vsdx.ts");
hooks.deregister();

const layers = () => [
  { name: "Base", visible: true, locked: false },
  { name: 'Review & "QA"', visible: false, locked: false },
  { name: "Locked", visible: true, locked: true },
];

test("hidden endpoints suppress attached lines and locked layers remain visible", () => {
  const page = sampleDiagram();
  page.layers = layers();
  page.shapes[0].layerIds = [1];
  page.shapes[1].layerIds = [1, 2];
  page.connectors.at(-1).layerIds = [1];
  const view = visibleDrawing(page);
  assert(!view.shapes.includes(page.shapes[0]));
  assert(view.shapes.includes(page.shapes[1]));
  assert(!available(page, page.shapes[1]));
  assert(!view.connectors.includes(page.connectors.at(-1)));
  assert(!view.connectors.some(line => [line.from.id, line.to.id].includes(page.shapes[0].id)));
  assert.equal(page.shapes.length, 6);
});

test("removing a layer preserves objects and renumbers multiple memberships", () => {
  const page = sampleDiagram();
  page.layers = layers();
  page.shapes[0].layerIds = [1];
  page.shapes[1].layerIds = [1, 2];
  page.connectors[0].layerIds = [2];
  removeLayer(page, 1);
  assert.deepEqual(page.shapes[0].layerIds, [0]);
  assert.deepEqual(page.shapes[1].layerIds, [1]);
  assert.deepEqual(page.connectors[0].layerIds, [1]);
  assert(!available(page, page.connectors[0]));
  assert.equal(visibleDrawing(page).shapes.length, 6);
});

test("shape rotation moves ports, local custom points and visual bounds together", () => {
  const node = { ...createShape("rectangle", 1, { x: 0, y: 0 }), x: 0, y: 0, width: 120, height: 60, rotation: 90 };
  assert.deepEqual(absolutePort(node, "right"), { x: 60, y: 90 });
  assert.equal(worldAnchor(node, "right"), "bottom");
  assert.equal(worldAnchor(node, "bottom", true), "right");
  const box = rotatedBox(node);
  assert(Math.abs(box.width - 60) < 1e-6 && Math.abs(box.height - 120) < 1e-6);
  node.rotation = -37;
  const port = { side: "top", x: .7, y: 0 };
  node.customPorts = [port];
  const position = absolutePort(node, port.side, 0);
  assert.deepEqual(outlinePort(node, position), port);
});

test("line jumps use draw order, suppress near-duplicates and keep rounded turns", () => {
  const bridges = bridgeIndex();
  const style = connectorStyle({});
  for (const x of [40, 42, 110, 180]) bridges([{ x, y: 0 }, { x, y: 100 }], style);
  const pts = [{ x: 180, y: 50 }, { x: 0, y: 50 }, { x: 0, y: 90 }];
  const copy = structuredClone(pts);
  const jumps = bridges(pts, { ...style, radius: 10 });
  assert.deepEqual(jumps.get(1), [{ x: 110, y: 50 }, { x: 42, y: 50 }]);
  const path = connectorPath(pts, 10, jumps);
  assert.equal(path.match(/A6 6/g).length, 2);
  assert.match(path, /Q0 50 0 60/);
  assert.deepEqual(pts, copy);
  assert.equal(bridges(pts, { ...style, jump: false }).size, 0);
});

test("VSDX includes native layer membership, shape angles and per-line jump preference", async () => {
  const page = sampleDiagram();
  page.layers = layers();
  page.shapes[0].rotation = 30;
  page.shapes[0].layerIds = [1, 2];
  page.connectors[0].layerIds = [1];
  page.connectors[0].style = { jump: false };
  const zip = await JSZip.loadAsync(await writeVsdx([page]));
  const pages = await zip.file("visio/pages/pages.xml").async("string");
  const xml = await zip.file("visio/pages/page1.xml").async("string");
  assert.match(pages, /Section N="Layer"/);
  assert.match(pages, /Review &amp; &quot;QA&quot;/);
  assert.match(pages, /Cell N="Lock" V="1"/);
  assert.match(xml, /Cell N="LayerMember" V="1;2"/);
  assert.match(xml, /Cell N="LayerMember" V="1"/);
  assert.match(xml, /Cell N="Angle" V="-0.5235987756"/);
  assert.match(xml, /&quot;jump&quot;:false/);
});
