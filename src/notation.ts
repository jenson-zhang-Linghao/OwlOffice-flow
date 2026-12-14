import { ellipse, arc, type StencilGeometry } from "./shape-paths";
import type { Point } from "./diagram";

// All outlines use local 0..1 coordinates. The same paths drive connection
// point hit tests, the stencil preview, SVG and editable Visio geometry.
function path(...values: number[]) {
  const points: Point[] = [];
  for (let i = 0; i < values.length; i += 2) points.push({ x:values[i], y:values[i+1] });
  return points;
}
const rect = (x: number, y: number, w: number, h: number) => path(x,y, x+w,y, x+w,y+h, x,y+h, x,y);
const closed = (p: Point[]) => [...p,p[0]];
const circle = (r = .5) => ellipse(.5,.5,r,r);
const diamond = path(.5,0,1,.5,.5,1,0,.5);
const task = [[.92,.16,-1],[.92,.84,0],[.08,.84,1],[.08,.16,2]]
  .flatMap(([x,y,n]) => arc(x,y,.08,.16,n*Math.PI/2,Math.PI/2,5));
const box = rect(0,0,1,1).slice(0,-1);
const plus = [path(.28,.5,.72,.5),path(.5,.28,.5,.72)];
const envelope = [rect(.2,.3,.6,.4),path(.2,.3,.5,.53,.8,.3)];
const clock = [closed(circle(.34)),path(.5,.23,.5,.5,.68,.6), ...[0,1,2,3].map(i => {
  const x = Math.cos(i*Math.PI/2), y = Math.sin(i*Math.PI/2);
  return path(.5+.28*x,.5+.28*y,.5+.34*x,.5+.34*y);
})];
function symbol(label: string, outline: Point[], width: number, height: number, details: Point[][] = [],
  initialText = "", fill = "#ffffff", stroke = "#516785") {
  const geometry: StencilGeometry = { outline, details };
  return { label, width, height, initialText, fill, stroke, ...geometry };
}
const event = (label: string, details: Point[][], stroke = "#336b9d") =>
  symbol(label, circle(), 60,60,details,"","#ffffff",stroke);
const gateway = (label: string, details: Point[][]) =>
  symbol(label,diamond,78,78,details,"","#fff8e1","#a9792d");
const activity = (label: string, details: Point[][]) =>
  symbol(label,task,154,80,details,label,"#eff6ff","#497ab5");

const uml = {
  umlusecase: symbol("用例",circle(),160,74,[],"用例"),
  umlstate: symbol("状态",task,144,72,[],"状态","#edf4ff"),
  umlcomponent: symbol("组件",box,170,90,[rect(.78,.08,.17,.25),rect(.74,.12,.08,.05),rect(.74,.23,.08,.05)],"组件"),
  umlpackage: symbol("包",path(0,0,.35,0,.43,.2,1,.2,1,1,0,1),168,104,[path(0,.2,.43,.2)],"包"),
  umlinode: symbol("部署节点",path(0,.16,.14,0,1,0,1,.84,.86,1,0,1),164,110,
    [path(0,.16,.86,.16,1,0),path(.86,.16,.86,1)],"部署节点"),
  umlinterface: symbol("接口",circle(),54,54),
  umlstart: symbol("初始状态",circle(),32,32,[],"","#34475c","#34475c"),
  umlend: { ...symbol("最终状态",circle(),42,42,[],"","#34475c","#34475c"),
    holes: [circle(.46), circle(.30).reverse()] },
  umlbar: symbol("同步条",box,150,12,[],"","#34475c","#34475c"),
};

const bpmn = {
  starttrigger: event("开始事件",[],"#248467"),
  intermediateevent: event("中间事件",[closed(circle(.42))]),
  endtrigger: event("结束事件",[],"#b34040"),
  messageevent: event("消息事件",envelope),
  timerevent: event("定时事件",[closed(circle(.44)),...clock]),
  signalevent: event("信号事件",[path(.5,.2,.8,.72,.2,.72,.5,.2)]),
  bpmntask: activity("任务",[]),
  usertask: activity("用户任务",[closed(ellipse(.12,.16,.034,.065)),path(.06,.33,.06,.28,.1,.225,.14,.225,.18,.28,.18,.33)]),
  sendtask: activity("发送任务",[rect(.05,.09,.15,.18),path(.05,.09,.125,.2,.2,.09)]),
  subprocesscollapsed: activity("折叠子流程",[rect(.45,.73,.1,.2),path(.46,.83,.54,.83),path(.5,.75,.5,.91)]),
  exclusivegateway: gateway("排他网关",[path(.32,.32,.68,.68),path(.68,.32,.32,.68)]),
  parallelgateway: gateway("并行网关",plus),
  inclusivegateway: gateway("包容网关",[closed(circle(.23))]),
  complexgateway: gateway("复杂网关",[...plus,path(.34,.34,.66,.66),path(.66,.34,.34,.66)]),
};

export const umlKinds = Object.keys(uml) as (keyof typeof uml)[];
export const bpmnKinds = Object.keys(bpmn) as (keyof typeof bpmn)[];
const symbols = { ...uml, ...bpmn };
export type NotationKind = keyof typeof symbols;
export function notation(kind: string) {
  return Object.hasOwn(symbols,kind) ? symbols[kind as NotationKind] : undefined;
}
export const notationTypes = [...umlKinds,...bpmnKinds].map(kind => {
  const {label,width,height,initialText,fill,stroke} = symbols[kind];
  return {kind,label,width,height,initialText,fill,stroke};
});
