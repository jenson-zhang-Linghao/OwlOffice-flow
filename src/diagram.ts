import { bpmnKinds, notation, notationTypes, umlKinds, type NotationKind } from "./notation";
import { architecturePaths, architectureTypes, networkTypes, isArchitecture, type ArchitectureKind } from "./architecture";
import { rotatedBox, rotateOnShape, type Layer, type Bridges } from "./drawing-tools";
import { avoidObstacles } from "./routing";
import { t } from "./i18n";
import { arrowStencil, arrowStencilTypes, type ArrowStencilKind } from "./arrow-stencils";
import { basicStencil, basicStencilTypes, type BasicStencilKind } from "./basic-stencils";
import { compoundLayout, compoundShapes, defaultCompound, isCompound, isFrame, type CompoundData, type CompoundKind } from "./compound";
import { importedShapePaths, type ImportedShapeFormat } from "./imported-shape";
import type { ShapeFont, TextAlignment } from "./shape-text";
import { appendCurve, arc, cubicPoint, ellipse, scaleOutline, turnPoint, type Coordinate, type QuarterTurn } from "./shape-paths";

export type Point = { x: number; y: number };
export type Side = "top" | "right" | "bottom" | "left";
type Corner = "top-left" | "top-right" | "bottom-right" | "bottom-left";
export type Anchor = Side | Corner;
export type ShapeKind =
  | "terminal" | "process" | "decision" | "data" | "document" | "subprocess"
  | "ellipse" | "rectangle" | "rounded" | "square" | "circle" | "triangle" | "hexagon" | "trapezoid"
  | "text" | "note" | "callout" | "cylinder" | "cube"
  | "heading" | "righttriangle" | "cloud" | "table" | "chevron" | "wave" | "clippedcard"
  | "shortcallout" | "actor" | "orgate" | "andgate" | "storeddata" | "roundedsquare" | "window"
  | "annotation" | "annotationline" | "collate" | "delay" | "directaccess" | "display"
  | "extract" | "internalstorage" | "looplimit" | "manualinput" | "manualoperation" | "merge"
  | "multidocument" | "offpage" | "onpage" | "summing" | "papertape" | "parallel"
  | "preparation" | "sequentialstorage" | "sort" | "orjunction" | "flowarrow"
  | "custom" | NotationKind | ArchitectureKind | BasicStencilKind | ArrowStencilKind | CompoundKind;

export interface Shape {
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  layerIds?: number[];
  id: number;
  kind: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fill: string;
  stroke: string;
  textColor: string;
  fontSize: number;
  bold: boolean;
  fontFamily?: ShapeFont;
  italic?: boolean;
  underline?: boolean;
  headerBold?: false;
  textAlign?: TextAlignment;
  fillHidden?: true;
  strokeHidden?: true;
  locked?: boolean;
  groupId?: number;
  innerGroups?: number[];
  link?: string;
  fields?: { name: string; value: string }[];
  customPorts?: (Point & { side: Side })[];
  turn?: QuarterTurn;
  compound?: CompoundData;
  imported?: ImportedShapeFormat;
}

export interface Endpoint {
  // Shape IDs are positive. Zero denotes a free endpoint in page coordinates.
  id: number;
  point?: Point;
  floating?: boolean;
  side: Anchor;
  port?: number;
}

export type LabelKey = "start" | "middle" | "end";
export interface Connector {
  labelBackground?: { color: string; transparency: number };
  labelOffsets?: Partial<Record<LabelKey, Point>>;
  layerIds?: number[];
  id: number;
  from: Endpoint;
  to: Endpoint;
  text: string;
  stroke: string;
  startText?: string;
  endText?: string;
  waypoints?: Point[];
  style?: Partial<ConnectorStyle>;
  importedLabel?: { along: number; offset: number; angle: number; width: number; height: number };
}

export const linePatterns = ["solid", "dash", "dot", "sparse-dot"] as const;
export const lineRoutes = ["orthogonal", "straight", "curve", "polyline"] as const;
export const arrowKinds = ["none", "triangle", "open", "circle", "diamond"] as const;
export const labelPlacements = ["auto", "center", "start", "end"] as const;

export interface ConnectorStyle {
  visible: boolean;
  avoid: boolean;
  jump: boolean;
  width: number;
  pattern: typeof linePatterns[number];
  route: typeof lineRoutes[number];
  startArrow: typeof arrowKinds[number];
  endArrow: typeof arrowKinds[number];
  body: "line" | "outline";
  symbol: "none" | "mail";
  radius: number;
  shadow: boolean;
  sketch: boolean;
  flow: boolean;
  labelSize: number;
  labelColor: string;
  labelBold: boolean;
  labelItalic: boolean;
  labelPlacement: typeof labelPlacements[number];
  labelFollowsLine: boolean;
}

const connectorDefaults: ConnectorStyle = {
  visible: true, avoid: true, jump: true, width: 1.55, pattern: "solid", route: "orthogonal", startArrow: "none", endArrow: "triangle",
  body: "line", symbol: "none", radius: 0, shadow: false, sketch: false, flow: false,
  labelSize: 12, labelColor: "#4c5d71", labelBold: false, labelItalic: false, labelPlacement: "auto", labelFollowsLine: false,
};

export function connectorStyle(line: Connector): ConnectorStyle {
  return { ...connectorDefaults, ...line.style };
}

export function readConnectorStyle(data: unknown): Partial<ConnectorStyle> {
  if (!data || typeof data !== "object") return {};
  const input = data as Record<string, unknown>;
  const range = (min: number, max: number) => (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : undefined;
  const choice = (values: readonly string[]) => (value: unknown) =>
    typeof value === "string" && values.includes(value) ? value : undefined;
  const bool = (value: unknown) => typeof value === "boolean" ? value : undefined;
  const color = (value: unknown) => typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
  const readers = {
    visible: bool, avoid: bool, jump: bool, width: range(.5, 12), pattern: choice(linePatterns), route: choice(lineRoutes),
    startArrow: choice(arrowKinds), endArrow: choice(arrowKinds), body: choice(["line", "outline"]),
    symbol: choice(["none", "mail"]), radius: range(0, 30),
    shadow: bool, sketch: bool, flow: bool,
    labelSize: range(8, 48), labelColor: color, labelBold: bool, labelItalic: bool,
    labelPlacement: choice(labelPlacements), labelFollowsLine: bool,
  } satisfies Record<keyof ConnectorStyle, (value: unknown) => unknown>;
  return Object.fromEntries(Object.entries(readers).flatMap(([key, read]) => {
    const value = read(input[key]);
    return value === undefined ? [] : [[key, value]];
  }));
}

export interface Diagram {
  layers?: Layer[];
  title: string;
  width: number;
  height: number;
  shapes: Shape[];
  connectors: Connector[];
}

interface ShapeType {
  kind: ShapeKind;
  label: string;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  initialText?: string;
}

export const flowShapes: ShapeType[] = [
  { kind: "terminal", label: "开始 / 结束", width: 138, height: 44, fill: "#dcf3e9", stroke: "#61a892" },
  { kind: "process", label: "处理", width: 158, height: 52, fill: "#eaf0fa", stroke: "#839fca" },
  { kind: "decision", label: "判断", width: 160, height: 92, fill: "#fff3d8", stroke: "#d1a354" },
  { kind: "data", label: "输入 / 输出", width: 158, height: 52, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "document", label: "文档", width: 158, height: 62, fill: "#f3edfa", stroke: "#a48ac4" },
  { kind: "subprocess", label: "预定义过程", width: 158, height: 52, fill: "#eeebfa", stroke: "#a195cc" },
  { kind: "annotation", label: "注释", width: 126, height: 66, fill: "#ffffff", stroke: "#647489", initialText: "" },
  { kind: "annotationline", label: "带引线注释", width: 148, height: 66, fill: "#ffffff", stroke: "#647489", initialText: "" },
  { kind: "collate", label: "整理", width: 96, height: 77, fill: "#fff3d8", stroke: "#d1a354", initialText: "" },
  { kind: "delay", label: "延迟", width: 132, height: 62, fill: "#e9f5f1", stroke: "#76a999" },
  { kind: "directaccess", label: "直接访问存储", width: 144, height: 60, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "display", label: "显示", width: 136, height: 62, fill: "#edf2fa", stroke: "#839fca" },
  { kind: "extract", label: "提取", width: 108, height: 72, fill: "#fff3d8", stroke: "#d1a354", initialText: "" },
  { kind: "internalstorage", label: "内部存储", width: 126, height: 79, fill: "#eeebfa", stroke: "#a195cc" },
  { kind: "looplimit", label: "循环上限", width: 134, height: 64, fill: "#fff3d8", stroke: "#d1a354" },
  { kind: "manualinput", label: "手动输入", width: 138, height: 65, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "manualoperation", label: "手动操作", width: 140, height: 66, fill: "#eaf0fa", stroke: "#839fca" },
  { kind: "merge", label: "合并", width: 108, height: 72, fill: "#fff3d8", stroke: "#d1a354", initialText: "" },
  { kind: "multidocument", label: "多文档", width: 142, height: 82, fill: "#f3edfa", stroke: "#a48ac4" },
  { kind: "offpage", label: "跨页连接符", width: 91, height: 89, fill: "#dcf3e9", stroke: "#61a892", initialText: "" },
  { kind: "onpage", label: "页内连接符", width: 48, height: 48, fill: "#dcf3e9", stroke: "#61a892", initialText: "" },
  { kind: "summing", label: "汇总接点", width: 68, height: 68, fill: "#e8f2fb", stroke: "#7badd0", initialText: "" },
  { kind: "papertape", label: "纸带", width: 144, height: 62, fill: "#edf2fa", stroke: "#839fca" },
  { kind: "parallel", label: "并行流程", width: 132, height: 44, fill: "#ffffff", stroke: "#647489", initialText: "" },
  { kind: "preparation", label: "准备", width: 130, height: 64, fill: "#e9f5f1", stroke: "#76a999" },
  { kind: "sequentialstorage", label: "顺序存储", width: 100, height: 78, fill: "#e8f2fb", stroke: "#7badd0", initialText: "" },
  { kind: "sort", label: "排序", width: 107, height: 78, fill: "#fff3d8", stroke: "#d1a354", initialText: "" },
  { kind: "orjunction", label: "或接点", width: 68, height: 68, fill: "#e8f2fb", stroke: "#7badd0", initialText: "" },
  { kind: "flowarrow", label: "流程箭头", width: 119, height: 69, fill: "#edf2fa", stroke: "#839fca", initialText: "" },
];

const basicShapes: ShapeType[] = [
  { kind: "rectangle", label: "矩形", width: 148, height: 58, fill: "#f3f5f7", stroke: "#8594a2" },
  { kind: "rounded", label: "圆角矩形", width: 148, height: 58, fill: "#edf2fa", stroke: "#839fca" },
  { kind: "roundedsquare", label: "圆角方形", width: 86, height: 86, fill: "#edf2fa", stroke: "#839fca" },
  { kind: "ellipse", label: "椭圆", width: 144, height: 68, fill: "#e9f5f1", stroke: "#76a999" },
  { kind: "square", label: "正方形", width: 84, height: 84, fill: "#f3f5f7", stroke: "#8594a2" },
  { kind: "circle", label: "圆形", width: 84, height: 84, fill: "#e9f5f1", stroke: "#76a999" },
  { kind: "triangle", label: "三角形", width: 112, height: 86, fill: "#fff3d8", stroke: "#d1a354" },
  { kind: "righttriangle", label: "向右三角形", width: 112, height: 86, fill: "#fff3d8", stroke: "#d1a354" },
  { kind: "hexagon", label: "六边形", width: 138, height: 70, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "trapezoid", label: "梯形", width: 138, height: 65, fill: "#fff3d8", stroke: "#d1a354" },
  { kind: "chevron", label: "燕尾箭头", width: 140, height: 65, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "wave", label: "波浪形", width: 142, height: 75, fill: "#edf2fa", stroke: "#839fca" },
];

const miscellaneousShapes: ShapeType[] = [
  { kind: "text", label: "文本框", width: 150, height: 42, fill: "#ffffff", stroke: "#ffffff" },
  { kind: "heading", label: "标题与正文", width: 184, height: 94, fill: "#ffffff", stroke: "#ffffff", initialText: "标题\n正文" },
  { kind: "note", label: "便签", width: 110, height: 86, fill: "#fff3d8", stroke: "#d1a354" },
  { kind: "callout", label: "对话框", width: 146, height: 72, fill: "#f3edfa", stroke: "#a48ac4" },
  { kind: "shortcallout", label: "短尾对话框", width: 144, height: 67, fill: "#f3edfa", stroke: "#a48ac4" },
  { kind: "clippedcard", label: "切角卡片", width: 102, height: 82, fill: "#fff3d8", stroke: "#d1a354" },
  { kind: "cloud", label: "云形", width: 146, height: 86, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "actor", label: "角色", width: 72, height: 96, fill: "#ffffff", stroke: "#50657a", initialText: "" },
];

const advancedShapes: ShapeType[] = [
  { kind: "cylinder", label: "数据库", width: 100, height: 90, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "cube", label: "立体框", width: 128, height: 84, fill: "#eeebfa", stroke: "#a195cc" },
  { kind: "table", label: "表格框", width: 153, height: 99, fill: "#f3f5f7", stroke: "#8594a2", initialText: "表头" },
  { kind: "window", label: "窗口框", width: 150, height: 102, fill: "#edf2fa", stroke: "#839fca", initialText: "窗口" },
  { kind: "orgate", label: "或门", width: 118, height: 76, fill: "#e8f2fb", stroke: "#7badd0" },
  { kind: "andgate", label: "与门", width: 118, height: 76, fill: "#e9f5f1", stroke: "#76a999" },
  { kind: "storeddata", label: "存储数据", width: 136, height: 70, fill: "#eeebfa", stroke: "#a195cc" },
];

export const shapeTypes: ShapeType[] = [...flowShapes, ...basicShapes, ...basicStencilTypes, ...arrowStencilTypes,
  ...compoundShapes, ...architectureTypes, ...networkTypes, ...notationTypes, ...miscellaneousShapes, ...advancedShapes,
  { kind: "custom", label: "导入图形", width: 144, height: 80, fill: "#ffffff", stroke: "#8594a2", initialText: "" }];

export const shapeCategories = [
  { id: "general", label: "通用", kinds: [
    "rectangle", "rounded", "text", "heading", "ellipse",
    "square", "circle", "subprocess", "decision", "data",
    "hexagon", "righttriangle", "cylinder", "cloud", "document",
    "table", "cube", "chevron", "trapezoid", "wave",
    "note", "clippedcard", "shortcallout", "callout", "actor",
    "orgate", "andgate", "storeddata", "roundedsquare", "window",
    "terminal", "process",
  ] },
  { id: "flowchart", label: "流程图", kinds: [
    "annotation", "annotationline", "clippedcard", "collate", "data",
    "cylinder", "decision", "delay", "directaccess", "display",
    "document", "extract", "internalstorage", "looplimit", "manualinput",
    "manualoperation", "merge", "multidocument", "offpage", "onpage",
    "summing", "papertape", "parallel", "subprocess", "preparation",
    "process", "sequentialstorage", "sort", "ellipse", "circle",
    "storeddata", "orjunction", "terminal", "flowarrow",
    "hexagon", "trapezoid",
  ] },
  { id: "arrows", label: "箭头", kinds: [
    "flowarrow", "leftarrow", "uparrow", "downarrow", "chevron",
    "notchedarrow", "ribbonarrow", "pentagonarrow", "narrowarrow", "doublearrow",
    "narrowdoublearrow", "sweptarrow", "thinarrow", "barbedarrow", "blocktailarrow",
    "elbowarrow", "roundelbowarrow", "forkarrow", "roundforkarrow", "stepdoublearrow",
    "widecrossarrow", "blockforkarrow", "crossarrow", "threearrow", "taperedarrow",
    "fishtailarrow", "stripedarrow", "swoosharrow", "turnbackarrow", "pointerarrow",
    "hatchedpointer",
  ] },
  { id: "architecture", label: "系统架构", kinds: architectureTypes.map(shape => shape.kind) },
  { id: "uml", label: "UML", kinds: ["umlclass","actor",...umlKinds,"decision","note"] },
  { id: "bpmn", label: "BPMN", kinds: [...bpmnKinds,"note","cylinder","swimlane","verticalswimlane"] },
  { id: "network", label: "网络拓扑", kinds: [...networkTypes.map(shape => shape.kind),"desktopclient","mobileclient","server","firewall","cloud","loadbalancer"] },
  { id: "compound", label: "复合", kinds: compoundShapes.filter(shape => shape.kind !== "umlclass").map(shape => shape.kind) },
  { id: "basic", label: "基本", kinds: [
    "rectangle", "verticalsides", "leftside", "uppercorner", "lowercorner",
    "regularoctagon", "openoctagon", "hatchdiag", "hatchreverse", "hatchvertical",
    "hatchhorizontal", "hatchgrid", "hatchcross", "starfour", "starsix",
    "stareight", "ribbonbanner", "thoughtbubble", "scallopedbox", "cone",
    "shallowcone", "note", "ring", "teardrop", "lightning",
    "semicircle", "heart", "regularhexagon", "isocube", "burstbubble",
    "crescent", "prohibition", "octagon", "orthogonaltriangle", "triangle",
    "obtusetriangle", "ovalbubble", "pentagon", "lens", "pyramid",
    "diagonalsnip", "diagonalround", "cornerround", "threeround", "plaque",
    "frame", "roundedframe", "plaqueframe", "framecorner", "diagonalstripe",
    "callout", "roundedbubble", "stackedrect", "smiley", "starfive",
    "sun", "checkmark", "wave", "button", "shadedbutton",
    "rounded", "roundedsquare", "ellipse", "square", "circle", "righttriangle", "hexagon", "trapezoid", "chevron",
  ] },
  { id: "miscellaneous", label: "杂项", kinds: miscellaneousShapes.map(shape => shape.kind) },
  { id: "advanced", label: "高级", kinds: advancedShapes.map(shape => shape.kind) },
] satisfies { id: string; label: string; kinds: ShapeKind[] }[];

export const sides: Side[] = ["top", "right", "bottom", "left"];
export const defaultAnchors: Anchor[] = [...sides, "top-left", "top-right", "bottom-right", "bottom-left"];
export const gridStep = 12;

export const colors = [
  { fill: "#eaf0fa", stroke: "#839fca", label: "浅蓝" },
  { fill: "#dcf3e9", stroke: "#61a892", label: "浅绿" },
  { fill: "#fff3d8", stroke: "#d1a354", label: "浅黄" },
  { fill: "#f3edfa", stroke: "#a48ac4", label: "浅紫" },
  { fill: "#fcece8", stroke: "#d09587", label: "浅红" },
  { fill: "#ffffff", stroke: "#8594a2", label: "白色" },
];

export function nextId(diagram: Diagram) {
  return Math.max(0, ...diagram.shapes.map(shape => shape.id), ...diagram.connectors.map(line => line.id)) + 1;
}

export function createShape(kind: ShapeKind, id: number, center: Point, text?: string): Shape {
  const type = shapeTypes.find(shape => shape.kind === kind)!;
  return {
    id, kind, x: center.x - type.width / 2, y: center.y - type.height / 2,
    width: type.width, height: type.height, text: text ?? t(type.initialText ?? type.label),
    fill: type.fill, stroke: type.stroke, textColor: "#243449", fontSize: 15, bold: false,
    ...(isCompound(kind) && { compound: defaultCompound(kind) }),
  };
}

export function newDiagram(): Diagram {
  return { title: t("未命名流程图"), width: 768, height: 600, shapes: [], connectors: [] };
}

export function sampleDiagram(): Diagram {
  const shapes = [
    createShape("terminal", 1, { x: 330, y: 76 }, t("开始")),
    createShape("process", 2, { x: 330, y: 169 }, t("提交报销申请")),
    createShape("decision", 3, { x: 330, y: 285 }, t("审批通过？")),
    createShape("subprocess", 4, { x: 583, y: 285 }, t("补充报销材料")),
    createShape("process", 5, { x: 330, y: 410 }, t("财务审核与付款")),
    createShape("terminal", 6, { x: 330, y: 511 }, t("结束")),
  ];

  const edge = (id: number, from: number, start: Side, to: number, end: Side, text = ""): Connector => ({
    id, from: { id: from, side: start }, to: { id: to, side: end }, text, stroke: "#647489",
  });

  return {
    ...newDiagram(), title: t("报销审批流程"), shapes,
    connectors: [
      edge(7, 1, "bottom", 2, "top"),
      edge(8, 2, "bottom", 3, "top"),
      edge(9, 3, "right", 4, "left", t("否")),
      edge(10, 4, "top", 2, "right"),
      edge(11, 3, "bottom", 5, "top", t("是")),
      edge(12, 5, "bottom", 6, "top"),
    ],
  };
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function shapeStencil(kind: ShapeKind) {
  return basicStencil(kind) ?? arrowStencil(kind) ?? notation(kind);
}

export function isArrowShape(kind: ShapeKind) {
  return kind === "flowarrow" || kind === "chevron" || Boolean(arrowStencil(kind));
}

export function outlineWeight(kind: ShapeKind) {
  return kind === "endtrigger" ? 4 : 1.35;
}

export function shapeOutlineVisible(kind: ShapeKind) {
  const stencil = shapeStencil(kind);
  if (stencil) return Boolean(stencil.outline);
  return shapeStrokeVisible(kind) && kind !== "actor" && kind !== "annotation" &&
    kind !== "annotationline" && kind !== "parallel";
}

export function shapeStrokeVisible(kind: ShapeKind) {
  return kind !== "text" && kind !== "heading";
}

export function supportsShapeFill(shape: Shape) {
  const format = shape.imported;
  return format ? format.fillPattern !== 0 && (!format.geometry || format.geometry.some(section => !section.noFill))
    : shapeOutlineVisible(shape.kind);
}

export function supportsShapeStroke(shape: Shape) {
  const format = shape.imported;
  return format ? format.linePattern !== 0 && (!format.geometry || format.geometry.some(section => !section.noLine))
    : shapeStrokeVisible(shape.kind);
}

export function fillsShape(shape: Shape) {
  return !shape.fillHidden && supportsShapeFill(shape);
}

export function strokesShape(shape: Shape) {
  return !shape.strokeHidden && supportsShapeStroke(shape);
}

// Keep nested frames above their parents even when the outer frame was drawn last.
export function frameOrder(a: Shape, b: Shape) {
  if (isFrame(a.kind) && isFrame(b.kind)) return b.width * b.height - a.width * a.height;
  return Number(isFrame(a.kind)) - Number(isFrame(b.kind));
}

export function drawsBelowConnectors(shape: Shape) {
  return isFrame(shape.kind) || Boolean(shape.imported?.background);
}

export function annotationTextInset(kind: ShapeKind) {
  if (kind === "annotation") return .30;
  if (kind === "annotationline") return .39;
  return 0;
}

export function shapeHeadingSize(fontSize: number) {
  return fontSize * 1.28;
}

export function shapeHeaderHeight(kind: ShapeKind) {
  return kind === "table" ? .28 : .23;
}

const scaleStencilPath = (path: Point[], w: number, h: number) => path.map(({ x, y }) => ({ x: x * w, y: y * h }));

export function shapeHoles(kind: ShapeKind, w: number, h: number) {
  return shapeStencil(kind)?.holes?.map(path => scaleStencilPath(path, w, h)) ?? [];
}

function unturnedSize(w: number, h: number, turn: QuarterTurn): [number, number] {
  return turn === 2 ? [w, h] : [h, w];
}

export function outline(kind: ShapeKind, w: number, h: number, turn?: QuarterTurn): Point[] {
  if (turn) return outline(kind, ...unturnedSize(w, h, turn)).map(point => turnPoint(point, w, h, turn));
  const stencil = shapeStencil(kind);
  if (stencil?.outline) return scaleStencilPath(stencil.outline, w, h);
  switch (kind) {
    case "decision":
    case "sort":
      return [{ x: w / 2, y: 0 }, { x: w, y: h / 2 }, { x: w / 2, y: h }, { x: 0, y: h / 2 }];
    case "data":
      return [{ x: w * .14, y: 0 }, { x: w, y: 0 }, { x: w * .86, y: h }, { x: 0, y: h }];
    case "ellipse":
    case "circle":
    case "onpage":
    case "summing":
    case "orjunction":
      return ellipse(w / 2, h / 2, w / 2, h / 2);
    case "sequentialstorage":
      return ellipse(.42 * w, h / 2, .42 * w, h / 2);
    case "rounded":
    case "roundedsquare": {
      const rx = w * (kind === "rounded" ? .1 : .075);
      const ry = h * (kind === "rounded" ? .2 : .075);
      return [
        ...arc(w - rx, ry, rx, ry, -Math.PI / 2, Math.PI / 2),
        ...arc(w - rx, h - ry, rx, ry, 0, Math.PI / 2),
        ...arc(rx, h - ry, rx, ry, Math.PI / 2, Math.PI / 2),
        ...arc(rx, ry, rx, ry, Math.PI, Math.PI / 2),
      ];
    }
    case "terminal": {
      const radius = Math.min(w, h) / 2;
      const semicircle = (center: number, start: number) => Array.from({ length: 21 }, (_, i) => {
        const angle = start + i / 20 * Math.PI;
        return { x: center + Math.cos(angle) * radius, y: h / 2 + Math.sin(angle) * h / 2 };
      });
      return [...semicircle(w - radius, -Math.PI / 2), ...semicircle(radius, Math.PI / 2)];
    }
    case "document": {
      const wave = Array.from({ length: 17 }, (_, i) => {
        const fraction = 1 - i / 16;
        return { x: fraction * w, y: h * (.90 - Math.sin(fraction * 2 * Math.PI) * .10) };
      });
      return [{ x: 0, y: 0 }, { x: w, y: 0 }, ...wave];
    }
    case "multidocument": {
      const front = outline("document", .84 * w, .80 * h).slice(2);
      return [
        ...scaleOutline(w, h, [[.16, 0], [1, 0], [1, .80], [.84, .80]]),
        ...front.map(point => ({ x: point.x, y: point.y + .20 * h })),
        ...scaleOutline(w, h, [[0, .20], [.16, .20]]),
      ];
    }
    case "triangle":
    case "extract":
      return [{ x: w / 2, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
    case "merge":
      return scaleOutline(w, h, [[0, 0], [1, 0], [.5, 1]]);
    case "righttriangle":
      return scaleOutline(w, h, [[0, 0], [1, .5], [0, 1]]);
    case "cloud": {
      const points = scaleOutline(w, h, [[.20, .77]]);
      appendCurve(points, w, h, [.02, .81], [0, .52], [.14, .46]);
      appendCurve(points, w, h, [.06, .29], [.22, .18], [.34, .25]);
      appendCurve(points, w, h, [.39, .02], [.63, .03], [.70, .24]);
      appendCurve(points, w, h, [.80, .15], [.99, .25], [.91, .43]);
      appendCurve(points, w, h, [1.04, .49], [1.02, .71], [.84, .74]);
      appendCurve(points, w, h, [.85, .91], [.64, .97], [.52, .86]);
      appendCurve(points, w, h, [.41, 1], [.19, .94], [.20, .77]);
      return points;
    }
    case "hexagon":
    case "preparation":
      return [
        { x: w * .23, y: 0 }, { x: w * .77, y: 0 }, { x: w, y: h / 2 },
        { x: w * .77, y: h }, { x: w * .23, y: h }, { x: 0, y: h / 2 },
      ];
    case "trapezoid":
      return [{ x: w * .2, y: 0 }, { x: w * .8, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
    case "manualoperation":
      return scaleOutline(w, h, [[0, 0], [1, 0], [.79, 1], [.21, 1]]);
    case "manualinput":
      return scaleOutline(w, h, [[0, .30], [1, 0], [1, 1], [0, 1]]);
    case "looplimit":
      return scaleOutline(w, h, [[.20, 0], [.80, 0], [1, .30], [1, 1], [0, 1], [0, .30]]);
    case "offpage":
      return scaleOutline(w, h, [[0, 0], [1, 0], [1, .60], [.5, 1], [0, .60]]);
    case "collate":
      return scaleOutline(w, h, [[0, 0], [1, 0], [0, 1], [1, 1]]);
    case "flowarrow":
      return scaleOutline(w, h, [[0, .28], [.62, .28], [.62, 0], [1, .5], [.62, 1], [.62, .72], [0, .72]]);
    case "chevron":
      return scaleOutline(w, h, [[0, 0], [.77, 0], [1, .5], [.77, 1], [0, 1], [.23, .5]]);
    case "wave":
    case "papertape": {
      const top = Array.from({ length: 25 }, (_, index) => {
        const t = index / 24;
        return { x: t * w, y: (.23 + Math.sin(t * Math.PI * 2) * .17) * h };
      });
      return [...top, ...top.slice().reverse().map(({ x, y }) => ({ x, y: y + h * .54 }))];
    }
    case "note":
      return [{ x: 0, y: 0 }, { x: w * .75, y: 0 }, { x: w, y: h * .25 }, { x: w, y: h }, { x: 0, y: h }];
    case "clippedcard":
      return scaleOutline(w, h, [[.23, 0], [1, 0], [1, 1], [0, 1], [0, .24]]);
    case "shortcallout":
      return scaleOutline(w, h, [[0, 0], [1, 0], [1, .76], [.7, .76], [.55, 1], [.55, .76], [0, .76]]);
    case "callout":
      return [
        { x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h * .75 }, { x: w * .45, y: h * .75 },
        { x: w * .24, y: h }, { x: w * .28, y: h * .75 }, { x: 0, y: h * .75 },
      ];
    case "cylinder":
      return [
        ...arc(w / 2, h * .17, w / 2, h * .17, Math.PI, Math.PI),
        ...arc(w / 2, h * .83, w / 2, h * .17, 0, Math.PI),
      ];
    case "directaccess":
      return [...arc(w * .86, h / 2, w * .14, h / 2, -Math.PI / 2, Math.PI),
        ...arc(w * .14, h / 2, w * .14, h / 2, Math.PI / 2, Math.PI)];
    case "display":
      return [
        { x: 0, y: h / 2 }, { x: w * .40, y: 0 },
        ...arc(w * .68, h / 2, w * .32, h / 2, -Math.PI / 2, Math.PI),
        { x: w * .40, y: h },
      ];
    case "cube":
      return [
        { x: 0, y: h * .25 }, { x: w * .17, y: 0 }, { x: w, y: 0 },
        { x: w, y: h * .75 }, { x: w * .83, y: h }, { x: 0, y: h },
      ];
    case "orgate": {
      const points = scaleOutline(w, h, [[0, 0]]);
      appendCurve(points, w, h, [.48, 0], [.77, .07], [1, .5]);
      appendCurve(points, w, h, [.77, .93], [.48, 1], [0, 1]);
      appendCurve(points, w, h, [.30, .73], [.30, .27], [0, 0]);
      return points;
    }
    case "andgate":
    case "delay":
      return [{ x: 0, y: 0 }, ...arc(w / 2, h / 2, w / 2, h / 2, -Math.PI / 2, Math.PI), { x: 0, y: h }];
    case "storeddata": {
      const points = scaleOutline(w, h, [[.22, 0], [1, 0]]);
      appendCurve(points, w, h, [.75, .28], [.75, .72], [1, 1]);
      points.push({ x: .22 * w, y: h });
      appendCurve(points, w, h, [-.07, .73], [-.07, .27], [.22, 0]);
      return points;
    }
    default:
      return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  }
}

export function shapeDetails(kind: ShapeKind, w: number, h: number, turn?: QuarterTurn): Point[][] {
  if (turn) return shapeDetails(kind, ...unturnedSize(w, h, turn))
    .map(path => path.map(point => turnPoint(point, w, h, turn)));
  const stencil = shapeStencil(kind);
  if (stencil) return stencil.details?.map(path => scaleStencilPath(path, w, h)) ?? [];
  if (isArchitecture(kind)) return architecturePaths(kind, w, h);
  if (isCompound(kind)) return compoundLayout({ kind, width: w, height: h, text: "" }).lines;
  switch (kind) {
    case "subprocess":
      return [.115, .885].map(fraction => [{ x: w * fraction, y: 0 }, { x: w * fraction, y: h }]);
    case "note":
      return [[{ x: w * .75, y: 0 }, { x: w * .75, y: h * .25 }, { x: w, y: h * .25 }]];
    case "cylinder":
      return [arc(w / 2, h * .17, w / 2, h * .17, 0, Math.PI)];
    case "directaccess":
      return [arc(w * .86, h / 2, w * .14, h / 2, Math.PI / 2, Math.PI)];
    case "multidocument":
      return [
        scaleOutline(w, h, [[.08, .20], [.08, .10], [.92, .10], [.92, .80]]),
        scaleOutline(w, h, [[0, .20], [.84, .20], [.84, .92]]),
      ];
    case "cube":
      return [
        [{ x: 0, y: h * .25 }, { x: w * .83, y: h * .25 }, { x: w, y: 0 }],
        [{ x: w * .83, y: h * .25 }, { x: w * .83, y: h }],
      ];
    case "table":
      return [scaleOutline(w, h, [[0, shapeHeaderHeight(kind)], [1, shapeHeaderHeight(kind)]]),
        scaleOutline(w, h, [[.24, 0], [.24, 1]])];
    case "internalstorage":
      return [scaleOutline(w, h, [[0, .24], [1, .24]]), scaleOutline(w, h, [[.20, 0], [.20, 1]])];
    case "window":
      return [scaleOutline(w, h, [[0, shapeHeaderHeight(kind)], [1, shapeHeaderHeight(kind)]])];
    case "annotation":
      return [scaleOutline(w, h, [[.48, 0], [.25, 0], [.25, 1], [.48, 1]])];
    case "annotationline":
      return [scaleOutline(w, h, [[.55, 0], [.34, 0], [.34, 1], [.55, 1]]),
        scaleOutline(w, h, [[0, .5], [.34, .5]])];
    case "parallel":
      return [
        scaleOutline(w, h, [[0, .20], [1, .20]]),
        scaleOutline(w, h, [[0, .80], [1, .80]]),
        ...[.26, .50, .74].map(x => scaleOutline(w, h, [[x, .41], [x + .055, .5], [x, .59], [x - .055, .5], [x, .41]])),
      ];
    case "summing":
      return [scaleOutline(w, h, [[.5, 0], [.5, 1]]), scaleOutline(w, h, [[0, .5], [1, .5]])];
    case "orjunction": {
      const lo = (1 - Math.SQRT1_2) / 2;
      const hi = 1 - lo;
      return [scaleOutline(w, h, [[lo, lo], [hi, hi]]), scaleOutline(w, h, [[lo, hi], [hi, lo]])];
    }
    case "sequentialstorage":
      return [scaleOutline(w, h, [[.42, 1], [1, 1]])];
    case "sort":
      return [scaleOutline(w, h, [[0, .5], [1, .5]])];
    case "actor": {
      const head = ellipse(w / 2, .17 * h, .15 * w, .12 * h);
      return [
        [...head, head[0]],
        scaleOutline(w, h, [[.5, .29], [.5, .64]]),
        scaleOutline(w, h, [[.20, .40], [.80, .40]]),
        scaleOutline(w, h, [[.19, .85], [.5, .64], [.81, .85]]),
      ];
    }
    default:
      return [];
  }
}

function edgePorts(kind: ShapeKind, w: number, h: number): Record<Side, Point> {
  const inset = kind === "data" ? .07 : kind === "triangle" ? .25 : kind === "trapezoid" ? .1 : 0;
  const bottom = kind === "document" ? .90 : kind === "callout" ? .75 : 1;
  return {
    top: { x: w / 2, y: 0 },
    right: { x: w * (1 - inset), y: h / 2 },
    bottom: { x: w / 2, y: h * bottom },
    left: { x: w * inset, y: h / 2 },
  };
}

export function anchorDirection(anchor: Anchor): Point {
  const x = anchor.includes("left") ? -1 : anchor.includes("right") ? 1 : 0;
  const y = anchor.startsWith("top") ? -1 : anchor.startsWith("bottom") ? 1 : 0;
  return { x, y };
}

const contourAnchoredShapes = new Set<ShapeKind>([
  "righttriangle", "cloud", "chevron", "wave", "shortcallout", "orgate", "storeddata", "merge", "extract",
  "manualoperation", "manualinput", "looplimit", "offpage", "flowarrow", "papertape", "sequentialstorage",
  "display", "multidocument",
]);

const symbolPorts: Partial<Record<ShapeKind, Record<Anchor, Coordinate>>> = {
  collate: {
    top: [.5, 0], right: [.75, .75], bottom: [.5, 1], left: [.25, .25],
    "top-left": [0, 0], "top-right": [1, 0], "bottom-right": [1, 1], "bottom-left": [0, 1],
  },
  annotation: {
    top: [.365, 0], right: [.25, .65], bottom: [.365, 1], left: [.25, .35],
    "top-left": [.25, 0], "top-right": [.48, 0], "bottom-right": [.48, 1], "bottom-left": [.25, 1],
  },
  annotationline: {
    top: [.455, 0], right: [.34, .5], bottom: [.455, 1], left: [0, .5],
    "top-left": [.34, 0], "top-right": [.55, 0], "bottom-right": [.55, 1], "bottom-left": [.34, 1],
  },
  parallel: {
    top: [.5, .20], right: [.795, .5], bottom: [.5, .80], left: [.205, .5],
    "top-left": [0, .20], "top-right": [1, .20], "bottom-right": [1, .80], "bottom-left": [0, .80],
  },
};

function defaultPort(kind: ShapeKind, w: number, h: number, side: Anchor): Point {
  const stencil = shapeStencil(kind);
  const port = stencil?.ports?.[side] ?? symbolPorts[kind]?.[side];
  if (port) {
    const [x, y] = port;
    return { x: x * w, y: y * h };
  }
  const edges = edgePorts(kind, w, h);
  if (!stencil && !contourAnchoredShapes.has(kind) && side in edges) return edges[side as Side];

  // Intersect a ray from the shape center with its actual outline.
  const [centerX, centerY] = stencil?.center ?? [.5, .5];
  const center = { x: w * centerX, y: h * centerY };
  const direction = anchorDirection(side);
  const dx = w / 2 * direction.x;
  const dy = h / 2 * direction.y;
  const vertices = outline(kind, w, h);
  let nearest = stencil ? 2 : 1;
  for (const [index, a] of vertices.entries()) {
    const b = vertices[(index + 1) % vertices.length];
    const sx = b.x - a.x;
    const sy = b.y - a.y;
    const cross = dx * sy - dy * sx;
    if (Math.abs(cross) < 1e-9) continue;
    const ax = a.x - center.x;
    const ay = a.y - center.y;
    const distance = (ax * sy - ay * sx) / cross;
    const segment = (ax * dy - ay * dx) / cross;
    if (distance >= 0 && segment >= -1e-9 && segment <= 1 + 1e-9) nearest = Math.min(nearest, distance);
  }
  return { x: center.x + dx * nearest, y: center.y + dy * nearest };
}

const clockwiseAnchors: Anchor[] = ["top", "top-right", "right", "bottom-right", "bottom", "bottom-left", "left", "top-left"];

function turnAnchor(anchor: Anchor, turns: number) {
  return clockwiseAnchors[(clockwiseAnchors.indexOf(anchor) + turns * 2 + 8) % 8];
}

export function rotateArrow(shape: Shape, diagram: Diagram) {
  if (!isArrowShape(shape.kind) || shape.locked) return;
  const { width, height } = shape;
  const next = ((shape.turn ?? 0) + 1) % 4;
  if (next) shape.turn = next as QuarterTurn;
  else delete shape.turn;
  Object.assign(shape, { width: height, height: width,
    x: shape.x + (width - height) / 2, y: shape.y + (height - width) / 2,
  });
  if (shape.customPorts) shape.customPorts = shape.customPorts.map(port => ({
    x: Number((1 - port.y).toFixed(5)), y: port.x, side: sides[(sides.indexOf(port.side) + 1) % sides.length],
  }));
  for (const line of diagram.connectors) {
    for (const endpoint of [line.from, line.to]) {
      if (endpoint.id === shape.id) endpoint.side = turnAnchor(endpoint.side, 1);
    }
  }
}

export function absolutePort(shape: Shape, side: Anchor, index?: number): Point {
  const custom = index === undefined ? undefined : shape.customPorts?.[index];
  if (custom) return rotateOnShape(shape, { x: shape.x + custom.x * shape.width, y: shape.y + custom.y * shape.height });
  const { kind, width, height, turn } = shape;
  const point = turn ? turnPoint(defaultPort(kind, ...unturnedSize(width, height, turn), turnAnchor(side, -turn)), width, height, turn)
    : defaultPort(kind, width, height, side);
  const paths = kind === "custom" ? importedShapePaths(shape)?.flatMap(section => section.paths) : undefined;
  const anchor = paths?.length ? nearestPathPoint(point, paths) : point;
  return rotateOnShape(shape, { x: shape.x + anchor.x, y: shape.y + anchor.y });
}

function nearestPathPoint(position: Point, paths: Point[][]) {
  let closest = paths[0]?.[0] ?? position;
  let distance = Infinity;
  for (const path of paths) {
    for (let index = 1; index < path.length; index++) {
      const a = path[index - 1];
      const b = path[index];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) continue;
      const t = clamp(((position.x - a.x) * dx + (position.y - a.y) * dy) / lengthSquared, 0, 1);
      const projected = { x: a.x + t * dx, y: a.y + t * dy };
      const nextDistance = Math.hypot(projected.x - position.x, projected.y - position.y);
      if (nextDistance < distance) {
        closest = projected;
        distance = nextDistance;
      }
    }
  }
  return closest;
}

export function outlinePort(shape: Shape, point: Point) {
  point = rotateOnShape(shape, point, true);
  const position = { x: point.x - shape.x, y: point.y - shape.y };
  const { kind, width, height, turn } = shape;
  const vertices = outline(kind, width, height, turn);
  const open = !shapeOutlineVisible(kind) && (shapeStencil(kind) || symbolPorts[kind]);
  const paths = importedShapePaths(shape)?.flatMap(section => section.paths) ??
    (open ? shapeDetails(kind, width, height, turn) : [[...vertices, vertices[0]]]);
  const closest = nearestPathPoint(position, paths);
  return {
    x: Number((closest.x / shape.width).toFixed(5)),
    y: Number((closest.y / shape.height).toFixed(5)),
    side: closestSide({ ...shape, rotation: 0, flipX: false, flipY: false }, { x: shape.x + closest.x, y: shape.y + closest.y }),
  };
}

export function shapeLabel(shape: Shape) {
  return shape.text.replace(/%([^%\n]+)%/g, (token, name: string) =>
    shape.fields?.find(field => field.name === name)?.value ?? token);
}

export function webLink(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return undefined;
  }
}

export function closestSide(shape: Shape, point: Point): Side {
  return sides.reduce((best, side) => {
    const distance = ({ x, y }: Point) => Math.hypot(x - point.x, y - point.y);
    return distance(absolutePort(shape, side)) < distance(absolutePort(shape, best)) ? side : best;
  }, "top");
}

function extend(point: Point, side: Side, length: number): Point {
  const delta = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }[side];
  return { x: point.x + delta[0] * length, y: point.y + delta[1] * length };
}

function horizontal(side: Side) {
  return side === "left" || side === "right";
}

function exitSide(anchor: Anchor, point: Point, other: Point): Side {
  if (!anchor.includes("-")) return anchor as Side;
  const { x, y } = anchorDirection(anchor);
  if ((other.x - point.x) * x > (other.y - point.y) * y) return x > 0 ? "right" : "left";
  return y > 0 ? "bottom" : "top";
}

// A rotation can take manual waypoints off the grid. Project each original
// segment onto its nearest axis for display without overwriting the saved bends.
function orthogonalBends(points: readonly Point[]) {
  if (points.every((p, i) => !i || p.x === points[i-1].x || p.y === points[i-1].y)) return points;
  const bends = points.map(p => ({ ...p }));
  let previous: "x" | "y" | undefined;
  let start = 0;
  const align = (axis: "x" | "y", end: number) => {
    const value = (points[start][axis] + points[end][axis]) / 2;
    for (let j = start; j <= end; j++) bends[j][axis] = value;
    start = end;
  };
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i];
    const dx = Math.abs(a.x-b.x), dy = Math.abs(a.y-b.y);
    const axis: "x" | "y" = Math.abs(dx-dy) < 1e-7 && previous
      ? previous === "x" ? "y" : "x" : dx > dy ? "y" : "x";
    if (previous && previous !== axis) align(previous, i - 1);
    previous = axis;
  }
  if (previous) align(previous, points.length - 1);
  return bends;
}

export function route(from: Point, source: Anchor, to: Point, target?: Anchor, waypoints?: readonly Point[]): Point[] {
  if (waypoints?.length) {
    waypoints = orthogonalBends(waypoints);
    const first = waypoints[0];
    const last = waypoints[waypoints.length - 1];
    const head = horizontal(exitSide(source, from, first)) ? { x: first.x, y: from.y } : { x: from.x, y: first.y };
    const tail = target && !horizontal(exitSide(target, to, last)) ? { x: to.x, y: last.y } : { x: last.x, y: to.y };
    // Keep explicitly inserted collinear handles until the user drags them.
    return distinctPoints([from, head, ...waypoints, tail, to]);
  }
  const start = exitSide(source, from, to);
  const end = target ? exitSide(target, to, from) : undefined;
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const step = Math.min(18, distance / 4);
  const a = extend(from, start, step);
  const b = end ? extend(to, end, step) : to;
  let turns: Point[];
  if (end && horizontal(start) === horizontal(end)) {
    if (horizontal(start)) {
      const x = start === end ? (start === "right" ? Math.max(a.x, b.x) : Math.min(a.x, b.x)) : (a.x + b.x) / 2;
      turns = [{ x, y: a.y }, { x, y: b.y }];
    } else {
      const y = start === end ? (start === "bottom" ? Math.max(a.y, b.y) : Math.min(a.y, b.y)) : (a.y + b.y) / 2;
      turns = [{ x: a.x, y }, { x: b.x, y }];
    }
  } else {
    turns = [horizontal(start) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }];
  }
  return simplify([from, a, ...turns, b, to]);
}

export function shiftConnectorSegment(points: readonly Point[], index: number, coordinate: number): Point[] {
  const start = points[index];
  const end = points[index + 1];
  const horizontal = start.y === end.y;
  const axis = horizontal ? "y" : "x";
  if (start[axis] === coordinate) return points.slice(1, -1);

  const direction = horizontal ? Math.sign(end.x - start.x) : Math.sign(end.y - start.y);
  const length = horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y);
  const run = Math.min(18, length / 3) * direction;
  const along = horizontal ? "x" : "y";
  // Leave a short leg at a bound endpoint before shifting the selected segment.
  const entry = index === 0 ? { ...start, [along]: start[along] + run } : start;
  const exit = index === points.length - 2 ? { ...end, [along]: end[along] - run } : end;
  const before = index === 0 ? [start, entry] : points.slice(0, index);
  const after = index === points.length - 2 ? [exit, end] : points.slice(index + 2);
  return simplify([...before, { ...entry, [axis]: coordinate }, { ...exit, [axis]: coordinate }, ...after]).slice(1, -1);
}

function bendLead(outer: readonly Point[], neighbor: Point, corner: Point, next: Point): Point[] {
  const along = neighbor.y === corner.y ? "x" : "y";
  const across = along === "x" ? "y" : "x";
  const aligned = { ...neighbor, [across]: next[across] };
  if (outer.length) {
    const previous = outer[outer.length - 1];
    // The bridge also covers a path that doubles back along the same axis.
    const bridge = previous.y === neighbor.y ? { x: aligned.x, y: previous.y } : { x: previous.x, y: aligned.y };
    return [...outer, bridge, aligned];
  }
  if (aligned[across] === neighbor[across]) return [neighbor];
  const difference = corner[along] - neighbor[along];
  const run = Math.sign(difference) * Math.min(18, Math.abs(difference) / 3);
  const stub = { ...neighbor, [along]: neighbor[along] + run };
  return [neighbor, stub, { ...stub, [across]: next[across] }];
}

export function shiftConnectorBend(points: readonly Point[], index: number, next: Point): Point[] {
  const corner = points[index];
  const before = bendLead(points.slice(0, index - 1), points[index - 1], corner, next);
  const after = bendLead(points.slice(index + 2).reverse(), points[index + 1], corner, next).reverse();
  return simplify([...before, next, ...after]).slice(1, -1);
}

function distinctPoints(points: Point[]) {
  return points.filter((p, i) => !i || p.x !== points[i-1].x || p.y !== points[i-1].y);
}

function simplify(points: Point[]) {
  const result: Point[] = [];
  for (const point of points) {
    const last = result.at(-1);
    const previous = result.at(-2);
    if (last && last.x === point.x && last.y === point.y) continue;
    if (last && previous) {
      const a = { x: last.x - previous.x, y: last.y - previous.y };
      const b = { x: point.x - last.x, y: point.y - last.y };
      if (a.x * b.y === a.y * b.x && a.x * b.x + a.y * b.y >= 0) result.pop();
    }
    result.push(point);
  }
  return result;
}

export function worldAnchor(shape: Shape, side: Anchor, inverse = false) {
  const steps = Math.round((shape.rotation ?? 0) / 45);
  // Invert in reverse order: local reflection, then rotation in canvas space.
  let index = clockwiseAnchors.indexOf(side) - (inverse ? steps : 0);
  if (shape.flipX) index = -index;
  if (shape.flipY) index = 4 - index;
  return clockwiseAnchors[((index + (inverse ? 0 : steps)) % 8 + 8) % 8];
}

export function freeEnd(point: Point): Endpoint {
  return { id: 0, side: "right", point: { x: point.x, y: point.y } };
}

type RouteInput = Pick<Connector, "from" | "to" | "style" | "waypoints">;

function directionTo(a: Point, b: Point): Side {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.abs(dx) > Math.abs(dy) ? dx > 0 ? "right" : "left" : dy > 0 ? "bottom" : "top";
}

// Derive the effective sides without changing the user's choice of floating vs fixed.
export function resolveEnds(line: RouteInput, shapes: ReadonlyMap<number, Shape>) {
  const a = shapes.get(line.from.id), b = shapes.get(line.to.id);
  const reference = (end: Endpoint, node?: Shape) => node ? end.floating
    ? { x: node.x + node.width/2, y: node.y + node.height/2 }
    : absolutePort(node, end.side, end.port) : end.point;
  const start = reference(line.from, a), finish = reference(line.to, b);
  if (!start || !finish) return;
  function resolved(end: Endpoint, node: Shape | undefined, toward: Point, other: Endpoint, fallback: Side): Endpoint {
    if (!node) return { ...end, side: directionTo(end.point!, toward) };
    if (!end.floating) return end;
    let side = closestSide(node, toward);
    if (a === b) {
      side = fallback;
      if (!other.floating && side === other.side) side = sides[(sides.indexOf(side) + 1) % 4];
    }
    return { id: end.id, side };
  }
  const bends = line.style?.route === "straight" || line.style?.route === "curve" ? undefined : line.waypoints;
  return {
    from: resolved(line.from, a, bends?.[0] ?? finish, line.to, "right"),
    to: resolved(line.to, b, bends?.at(-1) ?? start, line.from, "top"),
  };
}

// Route a loop on the outside of the node, including opposite-side connections.
function loopPath(shape: Shape, start: Point, end: Point, source: Anchor, target: Anchor) {
  const box = rotatedBox(shape);
  const x = box.x - 32, y = box.y - 32, right = box.x + box.width + 32, bottom = box.y + box.height + 32;
  const corners = [{x, y}, {x:right, y}, {x:right, y:bottom}, {x, y:bottom}];
  const exit = (p: Point, side: Side) => horizontal(side) ? { x: side === "left" ? x : right, y:p.y }
    : { x:p.x, y:side === "top" ? y : bottom };
  const s = exitSide(source, start, end), t = exitSide(target, end, start);
  const i = sides.indexOf(s), j = sides.indexOf(t);
  const steps = (j-i+4)%4;
  const turns = steps === 3 ? [corners[i]] : Array.from({ length: steps }, (_, k) => corners[(i+k+1)%4]);
  if (!steps && start.x === end.x && start.y === end.y) {
    turns.push(corners[(i+1)%4], corners[(i+2)%4], corners[(i+3)%4], corners[i]);
  }
  return simplify([start, exit(start, s), ...turns, exit(end, t), end]);
}

export function connectorPoints(connector: RouteInput, shapes: ReadonlyMap<number, Shape>) {
  const ends = resolveEnds(connector, shapes);
  if (!ends) return [];
  const from = shapes.get(ends.from.id);
  const to = shapes.get(ends.to.id);
  const start = from ? absolutePort(from, ends.from.side, ends.from.port) : ends.from.point!;
  const end = to ? absolutePort(to, ends.to.side, ends.to.port) : ends.to.point!;
  const mode = connector.style?.route ?? "orthogonal";
  const source = from ? worldAnchor(from, ends.from.side) : ends.from.side;
  const target = to ? worldAnchor(to, ends.to.side) : ends.to.side;
  if (from && from === to && !connector.waypoints?.length && mode !== "straight") {
    return loopPath(from, start, end, source, target);
  }
  const path = routedConnector(start, source, end, target, mode, connector.waypoints);
  if (mode !== "orthogonal" || connector.waypoints?.length || connector.style?.avoid === false) return path;
  const obstacles = Array.from(shapes.values()).filter(shape => shape !== from && shape !== to && !drawsBelowConnectors(shape));
  const head = from ? rotatedBox(from) : { ...start, width: 0, height: 0 };
  const tail = to ? rotatedBox(to) : { ...end, width: 0, height: 0 };
  const result = avoidObstacles(path, head, tail, exitSide(source, start, end),
    exitSide(target, end, start), obstacles.map(rotatedBox));
  return result === path ? path : simplify(result);
}

function unitVector(from: Point, to: Point): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return length ? { x: (to.x - from.x) / length, y: (to.y - from.y) / length } : { x: 0, y: 0 };
}

export function routedConnector(from: Point, source: Anchor, to: Point, target?: Anchor,
  mode?: ConnectorStyle["route"], waypoints?: readonly Point[]) {
  if (mode === "straight") return [from, to];
  if (mode === "polyline") return distinctPoints([from, ...(waypoints ?? []), to]);
  if (mode !== "curve") return route(from, source, to, target, waypoints);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (!distance) return [from, to];
  const length = Math.min(distance * .42, 176);
  const startDirection = unitVector({ x: 0, y: 0 }, anchorDirection(source));
  const endDirection = target ? unitVector({ x: 0, y: 0 }, anchorDirection(target)) : unitVector(to, from);
  const start = { x: from.x + startDirection.x * length, y: from.y + startDirection.y * length };
  const end = { x: to.x + endDirection.x * length, y: to.y + endDirection.y * length };
  return Array.from({ length: 41 }, (_, index) => cubicPoint(from, start, end, to, index / 40));
}

export function connectorLabels(line: Connector) {
  const labels: { text: string; placement?: ConnectorStyle["labelPlacement"] }[] = [
    { text: line.startText ?? "", placement: "start" },
    { text: line.text },
    { text: line.endText ?? "", placement: "end" },
  ];
  return labels.filter(item => item.text);
}

export function connectorLabel(line: Connector, points: Point[], placement?: ConnectorStyle["labelPlacement"], inline = false) {
  const position = baseLabel(line, points, placement, inline);
  const key = placement === "start" || placement === "end" ? placement : "middle";
  const delta = !inline && line.labelOffsets?.[key];
  return delta ? { x: position.x + delta.x, y: position.y + delta.y, angle: position.angle } : position;
}

function baseLabel(line: Connector, points: Point[], placement?: ConnectorStyle["labelPlacement"], inline = false) {
  const style = connectorStyle(line);
  if (placement === undefined && line.importedLabel && points.length > 1) {
    const { along, offset, angle } = line.importedLabel;
    const first = points[0];
    const last = points[points.length - 1];
    const direction = unitVector(first, last);
    return { x: first.x + (last.x - first.x) * along - direction.y * offset,
      y: first.y + (last.y - first.y) * along + direction.x * offset, angle };
  }
  const position = placement ?? style.labelPlacement;
  const segments = points.slice(1).map((end, index) => {
    const start = points[index];
    return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y) };
  }).filter(segment => segment.length);
  if (!segments.length) return { ...(points[0] ?? { x: 0, y: 0 }), angle: 0 };
  let segment = segments[0];
  let fraction = .5;
  if (position === "auto" && style.route !== "curve") {
    for (const entry of segments) if (entry.length > segment.length) segment = entry;
  } else {
    const portion = { start: .22, center: .5, end: .78, auto: .5 }[position];
    let distance = segments.reduce((sum, entry) => sum + entry.length, 0) * portion;
    for (const entry of segments) {
      if (distance <= entry.length) {
        segment = entry;
        fraction = distance / entry.length;
        break;
      }
      distance -= entry.length;
    }
  }
  const dx = segment.end.x - segment.start.x;
  const dy = segment.end.y - segment.start.y;
  const x = segment.start.x + dx * fraction;
  const y = segment.start.y + dy * fraction;
  const degrees = Math.atan2(dy, dx) * 180 / Math.PI;
  const angle = (degrees + 270) % 180 - 90;
  const endpointLabel = position === "start" ? line.startText : position === "end" ? line.endText : undefined;
  const short = endpointLabel && !inline &&
    segments.reduce((sum, entry) => sum + entry.length, 0) < style.labelSize * 5;
  if (short) {
    const offset = (style.labelSize + 4) * (position === "start" ? -1 : 1);
    return {
      x: x + (Math.abs(dy) > Math.abs(dx) ? offset : 0),
      y: y + (Math.abs(dy) > Math.abs(dx) ? 0 : offset),
      angle: style.labelFollowsLine ? angle : 0,
    };
  }
  return { x: x + (dx === 0 && !inline ? style.labelSize + 2 : 0), y: y - (dx === 0 || inline ? 0 : 1),
    angle: style.labelFollowsLine ? angle : 0 };
}

export function drawingBounds(diagram: Diagram) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const include = (x: number, y: number, width = 0, height = 0) => {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  };
  const shapes = new Map(diagram.shapes.map(shape => [shape.id, shape]));
  for (const { x, y, width, height } of diagram.shapes.map(rotatedBox)) include(x, y, width, height);
  for (const line of diagram.connectors) {
    const points = connectorPoints(line, shapes);
    if (!points.length) continue;
    const style = connectorStyle(line);
    const margin = Math.max(4, style.width * 4);
    for (const { x, y } of points) include(x - margin, y - margin, margin * 2, margin * 2);
    for (const { text, placement } of connectorLabels(line)) {
      const { x, y, angle } = connectorLabel(line, points, placement);
      const lines = text.split("\n");
      const width = Math.max(...lines.map(row => Array.from(row).length)) * style.labelSize * 1.28 + 8;
      const height = lines.length * style.labelSize * 1.45 + 8;
      const radians = angle * Math.PI / 180;
      const w = Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians));
      const h = Math.abs(height * Math.cos(radians)) + Math.abs(width * Math.sin(radians));
      include(x - w / 2, y - h / 2, w, h);
    }
  }
  return Number.isFinite(left) ? { x: left, y: top, width: right - left, height: bottom - top } : undefined;
}

export function outlineConnector(points: Point[], style: Pick<ConnectorStyle, "width" | "route" | "startArrow" | "endArrow">) {
  let vertices = points.filter((point, i) => !i || point.x !== points[i - 1].x || point.y !== points[i - 1].y);
  if (vertices.length < 2) return [];
  const first = vertices[0];
  const last = vertices[vertices.length - 1];
  const normal = ({ x, y }: Point) => ({ x: -y, y: x });
  const offset = (point: Point, direction: Point, distance: number) =>
    ({ x: point.x + direction.x * distance, y: point.y + direction.y * distance });
  const width = Math.max(6, style.width);
  const bothEnds = vertices.length === 2 && style.startArrow === "triangle" && style.endArrow === "triangle";
  function trimTip(path: Point[]) {
    const lengths = path.slice(1).map((point, i) => Math.hypot(point.x - path[i].x, point.y - path[i].y));
    const limit = style.route === "curve" ? lengths.reduce((sum, length) => sum + length, 0) * .28 :
      lengths[0] * (bothEnds ? .4 : .65);
    let distance = Math.min(width * 1.55, limit);
    for (const [i, length] of lengths.entries()) {
      if (distance < length) return [offset(path[i], unitVector(path[i], path[i + 1]), distance), ...path.slice(i + 1)];
      distance -= length;
    }
    return path;
  }
  if (style.startArrow === "triangle") vertices = trimTip(vertices);
  if (style.endArrow === "triangle") vertices = trimTip(vertices.slice().reverse()).reverse();
  const start = vertices[0];
  const end = vertices[vertices.length - 1];
  const initial = unitVector(first, style.startArrow === "triangle" ? start : vertices[1]);
  const final = unitVector(style.endArrow === "triangle" ? end : vertices[vertices.length - 2], last);
  const side = (sign: number) => vertices.map((point, index) => {
    const prior = index ? normal(unitVector(vertices[index - 1], point)) : normal(initial);
    const next = index < vertices.length - 1 ? normal(unitVector(point, vertices[index + 1])) : normal(final);
    const bisector = unitVector({ x: 0, y: 0 }, { x: prior.x + next.x, y: prior.y + next.y });
    const alignment = bisector.x * next.x + bisector.y * next.y;
    const halfWidth = sign * width / 2;
    return alignment > .25 ? offset(point, bisector, halfWidth / alignment) : offset(point, next, halfWidth);
  });
  const wing = width * .95;
  return [
    ...(style.startArrow === "triangle" ? [first, offset(start, normal(initial), wing)] : []),
    ...side(1),
    ...(style.endArrow === "triangle" ? [offset(end, normal(final), wing), last, offset(end, normal(final), -wing)] : []),
    ...side(-1).reverse(),
    ...(style.startArrow === "triangle" ? [offset(start, normal(initial), -wing)] : []),
  ];
}

export function mailSymbol(center: Point) {
  const { x, y } = center;
  return {
    border: [{ x: x - 7, y: y - 4.5 }, { x: x + 7, y: y - 4.5 }, { x: x + 7, y: y + 4.5 }, { x: x - 7, y: y + 4.5 }],
    fold: [{ x: x - 7, y: y - 4.5 }, { x, y: y + .75 }, { x: x + 7, y: y - 4.5 }],
  };
}

export function pathData(points: Point[], close = false) {
  return points.map(({ x, y }, i) => `${i ? "L" : "M"}${Number(x.toFixed(3))} ${Number(y.toFixed(3))}`).join(" ") + (close ? " Z" : "");
}

export function connectorPath(points: Point[], radius: number, bridges?: Bridges) {
  if (!bridges?.size && (!radius || points.length < 3)) return pathData(points);
  const path = [pathData([points[0]])];
  const coordinate = ({ x, y }: Point) => `${Number(x.toFixed(3))} ${Number(y.toFixed(3))}`;
  for (let i = 1; i < points.length; i++) {
    const before = points[i - 1];
    const corner = points[i];
    for (const at of bridges?.get(i) ?? []) {
      const dx = Math.sign(corner.x - before.x) * 6, dy = Math.sign(corner.y - before.y) * 6;
      const sweep = dx > 0 || dy > 0 ? 1 : 0;
      path.push(`L${coordinate({ x: at.x - dx, y: at.y - dy })} A6 6 0 0 ${sweep} ${coordinate({ x: at.x + dx, y: at.y + dy })}`);
    }
    if (!radius || i === points.length - 1) {
      path.push("L" + coordinate(corner));
      continue;
    }
    const after = points[i + 1];
    const inLength = Math.hypot(before.x - corner.x, before.y - corner.y);
    const outLength = Math.hypot(after.x - corner.x, after.y - corner.y);
    const limit = Math.min(radius, inLength / 2, outLength / 2);
    if (!limit) continue;
    const mix = (point: Point, distance: number) => ({
      x: corner.x + (point.x - corner.x) * limit / distance,
      y: corner.y + (point.y - corner.y) * limit / distance,
    });
    path.push(`L${coordinate(mix(before, inLength))} Q${coordinate(corner)} ${coordinate(mix(after, outLength))}`);
  }
  return path.join(" ");
}

export function escapeText(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}
