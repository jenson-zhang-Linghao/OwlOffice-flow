import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import JSZip from "jszip";
import { rotateOnShape } from "../src/drawing-tools.ts";

const hooks = registerHooks({ resolve(specifier, context, resolve) {
  if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
    return resolve(specifier + ".ts", context);
  }
  return resolve(specifier, context);
} });
const { absolutePort, createShape, defaultAnchors, outlinePort, sampleDiagram, worldAnchor } = await import("../src/diagram.ts");
const { assignGroups, expandSelection, groupPath, setGroupPath } = await import("../src/groups.ts");
const { writeVsdx } = await import("../src/vsdx.ts");
hooks.deregister();

const xmlOf = async drawing => {
  const zip = await JSZip.loadAsync(await writeVsdx([drawing]));
  return zip.file("visio/pages/page1.xml").async("string");
};

test("regrouping and ungrouping preserve each selection boundary across three levels", () => {
  const { shapes } = sampleDiagram();
  for (let size = 2; size <= 4; size++) assignGroups(shapes, shapes.slice(0, size), true);
  assert.equal(groupPath(shapes[0]).length, 3);
  for (let size = 4; size >= 2; size--) {
    const selected = expandSelection(shapes, [shapes[0].id]);
    assert.deepEqual(selected, new Set(shapes.slice(0, size).map(s => s.id)));
    for (const shape of shapes.slice(0, size)) setGroupPath(shape, groupPath(shape).slice(1));
  }
  assert.ok(shapes.every(s => !s.groupId && !s.innerGroups));
});

test("copy remaps even non-visible inner group IDs without collisions", () => {
  const { shapes } = sampleDiagram();
  const members = shapes.slice(0, 4);
  members.forEach((item,i) => setGroupPath(item, [12, i < 2 ? 1 : 2]));
  const copies = structuredClone(members);
  assignGroups(shapes, copies);
  const old = new Set(members.flatMap(groupPath));
  assert.ok(copies.flatMap(groupPath).every(id => !old.has(id)));
  assert.deepEqual(groupPath(copies[0]),groupPath(copies[1]));
  assert.notDeepEqual(groupPath(copies[1]),groupPath(copies[2]));
  assert.equal(copies[1].groupId,copies[2].groupId);
});

test("mirrored and rotated shapes map all eight anchors and custom ports both ways", () => {
  const node = createShape("rectangle",1,{ x:180, y:110 });
  node.customPorts = [{ x:.25, y:0, side:"top" }];
  for (const flipX of [true,false]) for (const flipY of [true,false]) for (const rotation of [-90,0,45,135]) {
    Object.assign(node,{flipX,flipY,rotation});
    for (const side of defaultAnchors) {
      assert.equal(worldAnchor(node,worldAnchor(node,side),true),side);
    }
    const world = absolutePort(node, "top", 0);
    const local = rotateOnShape(node, world, true);
    assert.ok(Math.abs(local.x - node.x - .25*node.width) < .0001);
    assert.ok(Math.abs(local.y - node.y) < .0001);
    assert.deepEqual(outlinePort(node,world),{x:.25, y:0, side:"top"});
  }
  Object.assign(node,{flipX:true,flipY:false,rotation:90});
  assert.equal(worldAnchor(node,"right"),"top");
  assert.deepEqual(absolutePort(node,"right"),{x:180, y:110-node.width/2});
});

test("VSDX writes nested native groups, local pins, mirror flags and member connections", async () => {
  const doc = sampleDiagram();
  assignGroups(doc.shapes, doc.shapes.slice(0,2),true);
  assignGroups(doc.shapes, doc.shapes.slice(0,3),true);
  doc.shapes[0].flipX = true;
  doc.shapes[1].flipY = true;
  const before = structuredClone(doc);
  const xml = await xmlOf(doc);
  assert.equal(xml.match(/Type="Group"/g).length, 2);
  assert.match(xml, /Type="Group"[^>]*NameU="Flow.Group\.[^"]+".*?<Shapes><Shape ID="\d+" Type="Group"/);
  assert.match(xml, /N="FlipX" V="1"/);
  assert.match(xml, /N="FlipY" V="1"/);
  assert.match(xml, /LOCTOPAR\(/);
  const ids = [...xml.matchAll(/<Shape ID="(\d+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  assert.deepEqual(doc,before);
});

test("straight connector rounding, label background and asymmetric text pins survive export",async () => {
  const doc = sampleDiagram();
  const line = doc.connectors[0];
  line.style = {route:"straight", radius:5.76};
  line.labelBackground = {color:"#FCFFEE", transparency:.4};
  const shape = doc.shapes[0];
  shape.imported = {
    fillPattern:1, fillBackground:"#123456", resizeMode:0, linePattern:1, lineWeight:1, rounding:0,
    text:{x:0, y:0, width:1, height:1, localPin:{x:.3,y:.4}, horizontal:"center", vertical:"middle",
      margins:{top:0,right:0,bottom:0,left:0}, spacing:1.2, lines:[]},
  };
  const xml = await xmlOf(doc);
  assert.match(xml, /N="Rounding" V="0.06"/);
  assert.match(xml, /N="TextBkgnd" V="#FCFFEE"/);
  assert.match(xml, /N="TextBkgndTrans" V="0.4"/);
  assert.match(xml, /N="FillBkgnd" V="#123456"/);
  assert.match(xml, /N="ResizeMode" V="0"/);
  assert.match(xml, /F="TxtWidth\*0.3"/);
  assert.match(xml, /F="TxtHeight\*0.4"/);
});
