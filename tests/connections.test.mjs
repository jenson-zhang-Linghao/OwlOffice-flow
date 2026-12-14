import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import JSZip from "jszip";
import { visibleDrawing } from "../src/drawing-tools.ts";

const hooks = registerHooks({ resolve(specifier, context, resolve) {
  if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
    return resolve(specifier + ".ts", context);
  }
  return resolve(specifier, context);
} });
const { connectorLabel, connectorPoints, createShape, drawingBounds, freeEnd, resolveEnds, shiftConnectorBend } = await import("../src/diagram.ts");
const { addBend, removeBend, splitLine } = await import("../src/line-edit.ts");
const { writeVsdx } = await import("../src/vsdx.ts");
hooks.deregister();

const pt = (x, y) => ({ x, y });
const free = (a, b, route = "straight") => ({
  id: 1, from: freeEnd(a), to: freeEnd(b), stroke: "#224466", text: "", style: { route },
});
const page = (shapes, connectors) => ({ title: "Test", width: 820, height: 640, shapes, connectors });
const nodes = (...shapes) => new Map(shapes.map(s => [s.id, s]));
const orthogonal = path => path.every((p, i) => !i || path[i-1].x === p.x || path[i-1].y === p.y);

test("floating anchors track the other node or a manual bend without overwriting fixed ports", () => {
  const a = createShape("process", 1, pt(200,200));
  const b = createShape("process", 2, pt(560,200));
  const map = nodes(a,b);
  const line = { from:{id:1, side:"top", floating:true}, to:{id:2, side:"left"} };
  assert.equal(resolveEnds(line, map).from.side, "right");
  b.x = a.x;
  b.y += 300;
  assert.equal(resolveEnds(line, map).from.side, "bottom");
  assert.equal(resolveEnds(line, map).to.side, "left");
  assert.equal(line.from.side, "top");
  line.waypoints = [pt(40,200)];
  assert.equal(resolveEnds(line, map).from.side, "left");
  a.rotation = 90;
  assert.equal(resolveEnds(line, map).from.side, "bottom");
});

test("a same-shape loop stays outside the shape for every pair of cardinal ports", () => {
  const a = createShape("process", 1, pt(100,120));
  const map = nodes(a);
  const ports = ["top","right","bottom","left"];
  for (const start of ports) for (const end of ports) {
    const line = { from:{id:1, side:start}, to:{id:1, side:end} };
    const path = connectorPoints(line, map);
    assert.ok(orthogonal(path));
    assert.ok(path.length >= 4);
    for (const [i,p] of path.slice(1).entries()) {
      const x = (p.x + path[i].x)/2, y = (p.y + path[i].y)/2;
      assert.ok(x <= a.x || x >= a.x + a.width || y <= a.y || y >= a.y + a.height);
    }
  }
});

test("an added bend is editable even when collinear and can be removed", () => {
  const map = nodes();
  const line = free(pt(0,0),pt(300,0));
  addBend(line, connectorPoints(line,map), pt(120,2));
  assert.equal(line.style.route,"polyline");
  assert.deepEqual(connectorPoints(line,map), [pt(0,0),pt(120,0),pt(300,0)]);
  removeBend(line,connectorPoints(line,map),1);
  assert.equal(line.waypoints,undefined);
  line.style.route = "orthogonal";
  addBend(line, connectorPoints(line,map), pt(100,0));
  line.waypoints = shiftConnectorBend(connectorPoints(line,map), 1, pt(100,80));
  const path = connectorPoints(line,map);
  assert.ok(orthogonal(path));
  assert.ok(path.some(p => p.y === 80));
  removeBend(line,path,2);
  const reduced = connectorPoints(line,map);
  assert.ok(reduced.length < path.length);
  assert.ok(orthogonal(reduced));
});

test("splitting preserves the original route on both sides, layer, styling and each label once", () => {
  const line = free(pt(0,0),pt(560,240),"orthogonal");
  line.waypoints = [pt(120,0),pt(120,120),pt(440,120),pt(440,240)];
  Object.assign(line,{ startText:"A", text:"B", endText:"C", layerIds:[1], labelOffsets:{middle:pt(5,4),end:pt(-8,2)} });
  const copy = structuredClone(line);
  const node = createShape("process",2,pt(0,0));
  const { first,second,shifted } = splitLine(line,nodes(),pt(280,121),node,3);
  assert.ok(!shifted);
  assert.deepEqual(line,copy);
  assert.deepEqual(first.waypoints,line.waypoints.slice(0,2));
  assert.deepEqual(second.waypoints,line.waypoints.slice(2));
  assert.deepEqual(first.to,{id:2,side:"left"});
  assert.deepEqual(second.from,{id:2,side:"right"});
  assert.deepEqual([first.startText,first.text,first.endText,second.startText,second.text,second.endText],["A","B",undefined,undefined,"","C"]);
  assert.deepEqual(first.labelOffsets,{middle:pt(5,4)});
  assert.deepEqual(second.labelOffsets,{end:pt(-8,2)});
  assert.deepEqual(node.layerIds,[1]);
  assert.deepEqual(second.style,line.style);
  const blocked = createShape("process",4,pt(280,120));
  const insert = createShape("process",5,pt(0,0));
  assert.ok(splitLine(line,nodes(blocked),pt(280,120),insert,6).shifted);
  assert.ok(Math.abs(insert.y - blocked.y) >= insert.height);
});

test("free connectors contribute to bounds and layers, label offsets are independent", () => {
  const line = free(pt(-180,-80),pt(180,0));
  line.text = "Middle";
  const drawing = page([], [line]);
  drawing.layers = [{name:"Base",visible:true,locked:false}];
  assert.equal(visibleDrawing(drawing).connectors.length,1);
  const points = connectorPoints(line,nodes());
  const base = connectorLabel(line,points);
  line.labelOffsets = { middle:pt(-40,220) };
  assert.deepEqual(connectorLabel(line,points),{ x:base.x-40,y:base.y+220,angle:base.angle });
  assert.ok(drawingBounds(drawing).height > 260);
  drawing.layers[0].visible = false;
  assert.equal(visibleDrawing(drawing).connectors.length,0);
});

test("VSDX writes glue only for attached ends, plus canvas, label, and floating metadata", async () => {
  const a = createShape("process",2,pt(440,160));
  const line = free(pt(-280,-20),pt(80,90));
  line.labelOffsets = { start:pt(8,-11) };
  const half = { ...line, id:3, to:{id:2, side:"top", floating:true} };
  const loop = { ...line, id:4, style:{route:"orthogonal"}, from:{id:2,side:"left"}, to:{id:2,side:"top"} };
  const doc = page([a],[line,half,loop]);
  const copy = structuredClone(doc);
  const zip = await JSZip.loadAsync(await writeVsdx([doc]));
  const xml = await zip.file("visio/pages/page1.xml").async("string");
  assert.deepEqual(doc,copy);
  assert.match(await zip.file("visio/pages/pages.xml").async("string"),/FlowCanvas/);
  assert.doesNotMatch(xml,/Sheet\.0!|ToSheet="0"|FromSheet="1"/);
  assert.equal(xml.match(/<Connect FromSheet=/g).length,3);
  assert.match(xml, /FromSheet="3" FromCell="EndX"/);
  assert.match(xml, /FlowFloating"><Cell N="Value" V="2"/);
  assert.match(xml, /FlowLabelOffsets/);
});

test("inserting into a short gap creates two distinct ports on the facing edge", () => {
  const a = createShape("process", 1, pt(200,100));
  const b = createShape("process", 2, pt(200,202));
  const node = createShape("process", 4, pt(200,160));
  const line = {id:3, from:{id:1,side:"bottom"}, to:{id:2,side:"top"}, text:"", stroke:"#112233"};
  const {first, second, shifted} = splitLine(line,nodes(a,b),pt(200,160),node,5);
  assert.ok(shifted);
  assert.equal(first.to.side,second.from.side);
  assert.notEqual(first.to.port,second.from.port);
  const map = nodes(a,b,node);
  const head = connectorPoints(first,map), tail = connectorPoints(second,map);
  assert.ok(orthogonal(head) && orthogonal(tail));
  assert.ok(head.at(-1).y < tail[0].y);
  assert.ok([...head,...tail].every(p => p.y >= head[0].y && p.y <= tail.at(-1).y));
});
