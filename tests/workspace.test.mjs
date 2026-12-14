import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import JSZip from "jszip";

const hooks = registerHooks({ resolve(specifier, context, resolve) {
  if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
    return resolve(specifier + ".ts", context);
  }
  return resolve(specifier, context);
} });
const { createShape, newDiagram, shapeCategories, shapeTypes, defaultAnchors, absolutePort,
  frameOrder, outline, shapeDetails } = await import("../src/diagram.ts");
const { networkDiagram } = await import("../src/demos.ts");
const { compoundLayout, setCompoundText } = await import("../src/compound.ts");
const { insideLane } = await import("../src/rotation.ts");
const { findText, replaceHits } = await import("../src/find.ts");
const { writeVsdx } = await import("../src/vsdx.ts");
hooks.deregister();

const make = (kind, id, text) => createShape(kind, id, {x:200,y:200}, text);
const palette = id => shapeCategories.find(c => c.id === id).kinds;

test("UML, BPMN and network palettes provide real vector paths with eight distinct ports", () => {
  const kinds = shapeTypes.map(s => s.kind);
  assert.equal(new Set(kinds).size, kinds.length);
  for (const [id, count] of [["uml",13],["bpmn",18],["network",14]]) {
    const entries = palette(id);
    assert.equal(new Set(entries).size, count);
    for (const kind of entries) {
      const node = make(kind,1);
      const ports = defaultAnchors.map(side => absolutePort(node,side));
      assert.equal(new Set(ports.map(p => JSON.stringify(p))).size, 8, kind);
      const paths = [outline(kind,220,115), ...shapeDetails(kind,220,115)];
      assert.ok(paths.flat().length, kind);
      for (const {x,y} of [...ports, ...paths.flat()]) assert.ok(Number.isFinite(x+y), kind);
    }
  }
});

test("frame membership follows geometry, excludes the header and releases partially outside nodes", () => {
  const {shapes:[outer,inner,router,,,ap]} = networkDiagram();
  const contains = (frame, node) => insideLane(frame,compoundLayout(frame).body,node);
  assert.ok(contains(outer,inner) && contains(outer,router));
  assert.ok(contains(outer,ap) && contains(inner,ap));
  assert.equal(contains(inner,router),false);
  ap.y = inner.y + 3;
  assert.equal(contains(inner,ap),false);
  ap.y += 50;
  assert.ok(contains(inner,ap));
  ap.x = inner.x - 1;
  assert.equal(contains(inner,ap),false);
  assert.deepEqual([inner,outer].sort(frameOrder),[outer,inner]);
});

test("find uses literal, case-sensitive or case-insensitive text and can replace just one occurrence", () => {
  const node = make("process",1,"a.B a.b a.b axb");
  const page = {...newDiagram(), shapes:[node]};
  assert.equal(findText(page,"",false).length,0);
  assert.equal(findText(page,"a.b",true).length,2);
  const hits = findText(page,"a.b",false);
  assert.equal(hits.length,3);
  assert.equal(replaceHits([hits[1]],"$&"),1);
  assert.equal(node.text,"a.B $& a.b axb");
  assert.equal(replaceHits(findText(page,"a.b",false),"a.b"),1);
  assert.equal(replaceHits(findText(page,"a.b",false),""),2);
  assert.equal(node.text," $&  axb");
});

test("search covers compound fields and all connector labels, respecting hidden and locked layers", () => {
  const page = networkDiagram();
  page.layers = ["base","hidden","locked"].map((name,i) => ({name, visible:i !== 1, locked:i === 2}));
  const [outer,inner,router,wall,switchNode] = page.shapes;
  for (const node of [outer,inner,router,wall,switchNode]) node.text = "API";
  router.layerIds = [1];
  wall.layerIds = [2];
  switchNode.locked = true;
  const table = make("tablegrid",20), uml = make("umlclass",21), lane = make("swimlane",22);
  page.shapes.push(table,uml,lane);
  setCompoundText(table,"cell-1-1","API API");
  setCompoundText(uml,"cell-2-0","API()");
  setCompoundText(lane,"lane-0","API");
  page.connectors[0].text = "API";
  Object.assign(page.connectors[1],{text:"API",layerIds:[2]});
  Object.assign(page.connectors[2],{text:"API",startText:"API",endText:"API"});
  const hits = findText(page,"API",true);
  assert.equal(hits.length,12);
  assert.equal(hits.filter(hit => hit.field.locked).length,3);
  assert.equal(replaceHits(hits,"X"),9);
  assert.equal(table.compound.cells[1][1],"X X");
  assert.equal(lane.compound.lanes[0],"X");
  assert.equal(uml.compound.cells[2][0],"X()");
  assert.equal(inner.text,"X");
  assert.equal(page.connectors[2].endText,"X");
  for (const item of [router,wall,switchNode,...page.connectors.slice(0,2)]) assert.equal(item.text,"API");
});

test("VSDX preserves stencil names, class compartments and outer-before-inner drawing order", async () => {
  const page = networkDiagram();
  page.shapes.reverse();
  const shapes = [...new Set(["uml","bpmn","network"].flatMap(palette))].map((kind,i) => make(kind,i+1));
  const uml = shapes.find(node => node.kind === "umlclass");
  setCompoundText(uml,"cell-0-0","Invoice");
  setCompoundText(uml,"cell-1-0","- total: Money");
  const zip = await JSZip.loadAsync(await writeVsdx([page,{...newDiagram(),shapes}]));
  const first = await zip.file("visio/pages/page1.xml").async("string");
  assert.ok(first.includes("Flow.container.1") && first.indexOf("Flow.container.1") < first.indexOf("Flow.container.2"));
  const xml = await zip.file("visio/pages/page2.xml").async("string");
  for (const {kind} of shapes) assert.ok(xml.includes('NameU="Flow.'+kind+'.'), kind);
  for (const text of ["Invoice","- total: Money","+ save(): void"]) assert.ok(xml.includes(text));
  assert.doesNotMatch(xml,/NaN|Infinity/);
});
