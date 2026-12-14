import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import JSZip from "jszip";
import { snapToShapes } from "../src/layout.ts";
import { autoLayout, defaultLayout } from "../src/auto-layout.ts";

const hooks = registerHooks({ resolve(specifier, context, resolve) {
  if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
    return resolve(specifier + ".ts", context);
  }
  return resolve(specifier, context);
} });
const { absolutePort, createShape, defaultAnchors, newDiagram, shapeDetails, shapeTypes } = await import("../src/diagram.ts");
const { architectureTypes } = await import("../src/architecture.ts");
const { writeVsdx } = await import("../src/vsdx.ts");
const { architectureDiagram } = await import("../src/demos.ts");
hooks.deregister();

const box = (x,y,width = 20,height = 20) => ({ x,y,width,height });
const unit = (id,x,y) => ({ ...box(x,y), members:[{id}] });
const edge = (from,to) => ({ from:{id:from}, to:{id:to} });
const gaps = result => result.guides.filter(item => item.gap !== undefined).map(g => [g.axis,g.start,g.end,g.gap]);

test("middle spacing uses edge distances for mixed widths and wins over grid", () => {
  const moving = box(-100,0,40), others = [box(-20,1,30),box(130,3,80)];
  const result = snapToShapes(moving,others,{x:153,y:0},{x:156,y:0},1);
  assert.deepEqual(result.delta,{x:150,y:0});
  assert.deepEqual(gaps(result),[["x",10,50,40],["x",90,130,40]]);
  assert.equal(gaps(snapToShapes(moving,others,{x:153,y:0},{x:156,y:0},2)).length,0);
});

test("extend an existing row to the left or right and a column in either direction", () => {
  const moving = box(0,0);
  for (const horizontal of [true,false]) {
    const p = v => horizontal ? {x:v,y:0} : {x:0,y:v};
    const neighbours = [0,55].map(n => ({...box(0,0),...p(n)}));
    for (const target of [-55,110]) {
      const result = snapToShapes(moving,neighbours,p(target-3),p(target-6),1,true,false);
      assert.deepEqual(result.delta,p(target));
      assert.deepEqual(gaps(result).map(row => row[3]),[35,35]);
    }
  }
});

test("spacing avoids an intervening node, disjoint rows, and disabled guides", () => {
  const b = box(0,0), raw = {x:51,y:0}, grid = {x:48,y:0};
  for (const others of [[box(0,0),box(100,0),box(60,0)], [box(0,-14),box(100,14)]]) {
    assert.deepEqual(snapToShapes(b,others,raw,grid,1,true,false),{delta:grid,guides:[]});
  }
  assert.deepEqual(snapToShapes(b,[box(0,0),box(100,0)],raw,grid,1,false,false),{delta:grid,guides:[]});
  const aligned = snapToShapes(b,[box(32,0),box(32,120)],{x:11,y:0},grid,1);
  assert.equal(aligned.delta.x,12);
  assert.equal(aligned.guides[0].end,28);
});

test("branch ordering removes crossings in either direction and honors explicit gaps", () => {
  const items = [unit(1,0,0),unit(2,90,90),unit(3,0,0),unit(4,90,90)];
  const lines = [edge(1,4),edge(2,3),edge(2,3),edge(2,2),edge(4,0)];
  for (const horizontal of [true,false]) {
    const cross = horizontal ? "y" : "x", main = horizontal ? "x" : "y";
    const opts = {...defaultLayout,rankGap:100,branchGap:40};
    const placed = autoLayout(items,lines,horizontal,[],undefined,opts);
    const [a,b,c,d] = items.map(item => placed.get(item));
    assert.equal(d[cross],a[cross]);
    assert.equal(c[cross],b[cross]);
    assert.equal(b[cross] - a[cross],60);
    assert.equal(d[main] - a[main],120);
    const keep = autoLayout(items,lines,horizontal,[],undefined,{ ...opts,reduceCrossings:false });
    assert.ok(keep.get(items[2])[cross] < keep.get(items[3])[cross]);
  }
});

test("all architecture symbols have eight distinct ports, scale and export editable geometry",async () => {
  assert.equal(architectureTypes.length,12);
  const drawing = newDiagram();
  drawing.shapes = architectureTypes.map(({kind},i) => {
    assert.equal(shapeTypes.filter(t=>t.kind===kind).length,1);
    const node = createShape(kind,i+1,{x:100+i%4*180,y:100+Math.floor(i/4)*160});
    assert.equal(new Set(defaultAnchors.map(side=>JSON.stringify(absolutePort(node,side)))).size,8);
    for (const [w,h] of [[160,90],[50,140]]) {
      const paths = shapeDetails(kind,w,h);
      assert.ok(paths.length >= 2);
      assert.ok(paths.flat().every(p=>p.x>=0 && p.x<=w && p.y>=0 && p.y<=h*.601));
    }
    return node;
  });
  const zip = await JSZip.loadAsync(await writeVsdx([drawing,architectureDiagram()]));
  const xml = await zip.file("visio/pages/page1.xml").async("string");
  for (const {kind} of architectureTypes) assert.ok(xml.includes('NameU="Flow.'+kind+'.'));
  assert.equal(xml.match(/N="TopMargin" .*?F="Height\*0.6"/g)?.length,12);
  const demo = await zip.file("visio/pages/page2.xml").async("string");
  assert.equal(demo.match(/<Connect FromSheet=/g)?.length,16);
});
