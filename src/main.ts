import "./style.css";
import { findText, replaceHits, type TextHit } from "./find";
import { createMinimap } from "./minimap";
import { architecturePaths, isArchitecture } from "./architecture";
import { addBend, nearestSegment, removeBend, splitLine } from "./line-edit";
import { available, bridgeIndex, members, removeLayer, rotate, rotatedBox, rotateOnShape, visibleDrawing, type Layer } from "./drawing-tools";
import { layerPanel, shortcutPanel } from "./editor-dialogs";
import { autoLayout, defaultLayout, type LayoutBox, type Unit } from "./auto-layout";
import { nextPosition, opposite } from "./quick-create";
import { centerOf, dragDegrees, insideLane, laneBox, resizeInFrame, rotateSelection, rotationFrame, type RotationFrame } from "./rotation";
import { assignGroups, groupPath, setGroupPath, expandSelection, grips, resizeAxis, singleGroup, type Grip } from "./groups";
import { alignmentPosition, bounds, layoutOffsets, snapToShapes, type Guide, type LayoutAction } from "./layout";
import {
  absolutePort, anchorDirection, sides, type Side, annotationTextInset, clamp, colors, connectorLabel, connectorLabels, connectorPath, connectorPoints, connectorStyle, createShape, escapeText,
  defaultAnchors, drawingBounds, drawsBelowConnectors, frameOrder, fillsShape, gridStep, isArrowShape, mailSymbol, newDiagram, nextId, outline, outlineConnector, outlinePort, pathData, readConnectorStyle,
  worldAnchor, rotateArrow, freeEnd, resolveEnds, type LabelKey, shapeCategories, shapeDetails, shapeHeaderHeight, shapeHeadingSize, shapeHoles, shapeLabel,
  shapeOutlineVisible, outlineWeight, shapeStencil, shapeTypes, strokesShape, supportsShapeFill, supportsShapeStroke,
  shiftConnectorBend, shiftConnectorSegment,
  type Connector, type ConnectorStyle, type Diagram, type Endpoint, type Point, type Shape, type ShapeKind,
} from "./diagram";
import { icon, type Icon } from "./icons";
import { importedShapePaths, shapeTextLines } from "./imported-shape";
import { applyShapeTextStyle, isShapeFont, setShapeTextAlignment, shapeFontFamily, shapeFontGroups, shapeHeaderBold, shapeTextAlignment, textAnchor, type TextAlignment } from "./shape-text";
import {
  compoundData, compoundHeaderFill, compoundLayout, compoundLimits, isCompound, isFrame,
  resizeLanes, resizeTable, setCompoundText, type CompoundRegionKey, type Region,
} from "./compound";
import { readVsdx, vsdxMime, writeVsdx } from "./vsdx";
import { createContextMenu, type MenuAction } from "./context-menu";
import { exportImage } from "./image-dialog";
import { copyDrawingImage, download } from "./clipboard-image";
import { createColorPalette, type ColorField } from "./color-palette";
import { editShapeDetails } from "./shape-dialog";
import { renderConnectorInspector, type ConnectorTab } from "./connector-inspector";
import { linePresets } from "./connector-presets";
import { demos } from "./demos";
import { bindTranslations, initialLanguage, isLanguage, matchesTranslation, setLanguage, t } from "./i18n";

const app = document.querySelector<HTMLDivElement>("#app")!;
const alignActions = [
  { action: "align-left", label: "靠左", icon: "left" },
  { action: "align-center", label: "水平居中", icon: "center" },
  { action: "align-right", label: "靠右", icon: "right" },
  { action: "align-top", label: "靠上", icon: "top" },
  { action: "align-middle", label: "垂直居中", icon: "middle" },
  { action: "align-bottom", label: "靠下", icon: "bottom" },
] as const;
const distributeActions = [
  { action: "distribute-x", label: "水平分布", icon: "distributeX" },
  { action: "distribute-y", label: "垂直分布", icon: "distributeY" },
] as const;
const orderActions = [
  { action: "front", label: "置于顶层", icon: "front" },
  { action: "back", label: "置于底层", icon: "back" },
] satisfies MenuAction[];
const arrangementActions = [...alignActions, ...orderActions];

function button(action: string, label: string, glyph: Icon, style = "ribbon-button", visibleLabel = true) {
  const name = t(label);
  const text = visibleLabel ? `<span>${name}</span>` : "";
  return `<button type="button" class="${style}" data-action="${action}" aria-label="${name}" title="${name}">${icon(glyph, style.includes("compact") ? 17 : 20)}${text}</button>`;
}

function group(name: string, body: string) {
  return `<div class="ribbon-group" role="group" aria-label="${name}">${body}</div>`;
}

const textAlignmentActions = [
  { alignment: "left", label: "文字左对齐", glyph: "textLeft" },
  { alignment: "center", label: "文字居中", glyph: "textCenter" },
  { alignment: "right", label: "文字右对齐", glyph: "textRight" },
] satisfies { alignment: TextAlignment; label: string; glyph: Icon }[];

const fontSizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48];

function ribbonColor(field: ColorField, label: string, glyph: Icon) {
  return `<button type="button" class="ribbon-color" id="ribbon-color-${field}" data-ribbon-color="${field}"
    title="${label}" aria-label="${label}" aria-haspopup="dialog" aria-controls="ribbon-color-palette" aria-expanded="false">
    <span class="ribbon-color-icon">${icon(glyph, 16)}</span><span class="ribbon-color-label">${label}</span>
    ${icon("chevron", 11)}</button>`;
}

app.innerHTML = `
  <header class="header">
    <div class="identity"><span class="logo">${icon("flow", 19)}</span><span class="product">OwlOffice Flow</span></div>
    <span class="header-divider"></span>
    <div class="history-actions" role="group" aria-label="编辑历史">
      ${button("undo", "撤销", "undo", "header-button history-button", false)}
      ${button("redo", "重做", "redo", "header-button history-button", false)}
    </div>
    <label class="filename"><input id="diagram-title" aria-label="文件名称" maxlength="105" spellcheck="false"></label>
    <div class="file-actions">
      ${button("demos", "示例", "library", "header-button demo-trigger")}
      ${button("new", "新建", "new", "header-button")}
      ${button("open", "打开", "folder", "header-button")}
      ${button("save", "保存", "save", "header-button")}
      ${button("export", "导出", "image", "header-button")}
      <select id="language-picker" class="language-picker" aria-label="语言" title="语言">
        <option value="zh-CN" lang="zh-CN">中文</option>
        <option value="en" lang="en">English</option>
      </select>
      <input type="file" id="file-input" accept=".vsdx,${vsdxMime}" hidden>
    </div>
  </header>
  <section class="ribbon" id="ribbon" aria-label="编辑工具">
    ${group("工具", button("select", "选择", "cursor") + button("connect", "连接线", "connector"))}
    ${group("编辑", button("copy", "复制", "copy") + button("paste", "粘贴", "paste") + button("delete", "删除", "delete") + button("painter", "格式刷", "painter"))}
    ${group("文字格式", `<div class="ribbon-format">
      <div class="ribbon-font">
        <select id="ribbon-font-family" data-field="fontFamily" aria-label="字体" title="字体">
          <option value="">默认字体</option>${shapeFontGroups.map(({ label, fonts }) => `
            <optgroup label="${label}">${fonts.map(([family, name = family]) =>
              `<option value="${family}">${name}</option>`).join("")}</optgroup>`).join("")}
        </select>
        <select id="ribbon-font-size" aria-label="字号" title="字号">
          <option value="" disabled>字号</option>${fontSizes.map(size => `<option value="${size}">${size}</option>`).join("")}
        </select>
      </div>
      <div class="ribbon-text-actions">
        ${button("bold", "加粗", "bold", "small-button compact", false)}
        ${button("italic", "斜体", "italic", "small-button compact", false)}
        ${button("underline", "下划线", "underline", "small-button compact", false)}
        <div class="ribbon-align" role="group" aria-label="文字对齐">${textAlignmentActions.map(({ alignment, label, glyph }) =>
          button(`text-align-${alignment}`, label, glyph, "small-button compact", false)).join("")}</div>
      </div>
    </div>`)}
    ${group("颜色", `<div class="ribbon-colors">
      <div class="ribbon-color-fields">${ribbonColor("textColor", "文字颜色", "textColor")}${ribbonColor("fill", "填充", "fill")}${ribbonColor("stroke", "边框", "border")}</div>
      <div class="ribbon-swatches">${swatches()}</div>
    </div>`)}
    ${group("自动布局", button("layout-down", "纵向布局", "layoutDown") + button("layout-right", "横向布局", "layoutRight"))}
    ${group("图层", button("layers", "图层", "layers"))}
  </section>
  <main class="editor">
    <aside class="palette" aria-label="图形选择器">
      <div class="palette-heading">
        <h2 class="panel-title">${icon("palette", 18)} 形状</h2>
        <label class="search-box">${icon("search", 16)}<input id="shape-search" type="search" placeholder="搜索图形" aria-label="搜索图形" autocomplete="off"></label>
      </div>
      <div id="shape-library" class="shape-library"></div>
      <div class="palette-footer">
        <details id="library-index" class="library-index">
          <summary>${icon("library", 17)}<span>库</span>${icon("chevron", 15)}</summary>
          <div class="library-list" aria-label="跳转到图形分类">
            ${shapeCategories.map(({ id, label }) => `<button type="button" data-category-link="${id}">${label}</button>`).join("")}
          </div>
        </details>
      </div>
    </aside>
    <section id="viewport" class="viewport" aria-label="流程图画板" tabindex="0">
      <div class="sheet">
        <svg id="paper" role="group" aria-label="流程图" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="paper-grid" width="12" height="12" patternUnits="userSpaceOnUse">
              <circle id="grid-dot" cx="2" cy="2" r=".73" fill="#d3dce7" />
            </pattern>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
              <path d="M0 0L10 5 0 10z" fill="context-stroke"/>
            </marker>
            <marker id="arrow-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
              <path d="M1 1l8 4-8 4" fill="none" stroke="context-stroke" stroke-width="1.35" stroke-linejoin="round"/>
            </marker>
            <marker id="arrow-circle" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
              <circle cx="5" cy="5" r="4" fill="context-stroke"/>
            </marker>
            <marker id="arrow-diamond" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
              <path d="m1 5 4-3.5L9 5l-4 3.5z" fill="white" stroke="context-stroke" stroke-width="1.2"/>
            </marker>
            <filter id="edge-pencil" filterUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%">
              <feTurbulence type="fractalNoise" baseFrequency=".13" numOctaves="2" seed="7"/>
              <feDisplacementMap in="SourceGraphic" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
            </filter>
          </defs>
          <rect id="grid" width="100%" height="100%" fill="url(#paper-grid)" />
          <path id="connection-preview" class="connector-preview" fill="none" marker-end="url(#arrow)" hidden />
          <g id="diagram-layer"></g>
          <rect id="find-marker" pointer-events="none" vector-effect="non-scaling-stroke" hidden/>
          <g id="edge-controls"></g>
          <g id="quick-controls"></g>
          <g id="group-controls"></g>
          <g id="alignment-guides" pointer-events="none"></g>
          <rect id="selection-range" class="selection-range" vector-effect="non-scaling-stroke" hidden />
        </svg>
        <textarea id="inline-editor" class="inline-editor" aria-label="编辑图形文字" rows="2" hidden></textarea>
      </div>
      <section id="find-panel" class="canvas-widget" aria-label="查找和替换" hidden>
        <div class="find-row">
          <input id="find-query" type="search" placeholder="在当前页查找" aria-label="在当前页查找" autocomplete="off"/>
          <output id="find-count" aria-live="polite"></output>
          ${button("find-prev", "上一个匹配项", "chevron", "status-button compact", false)}
          ${button("find-next", "下一个匹配项", "chevron", "status-button compact", false)}
          ${button("find-close", "关闭", "close", "status-button compact", false)}
        </div>
        <div class="find-row">
          <input id="find-replacement" placeholder="替换为" aria-label="替换为" autocomplete="off"/>
          <button data-action="replace-one" type="button">替换</button>
          <button data-action="replace-all" type="button">全部替换</button>
        </div>
        <div class="find-row"><label><input id="find-case" type="checkbox"/>区分大小写</label><span id="find-info" role="status"></span></div>
      </section>
      <section id="minimap" class="canvas-widget" hidden>
        <div><strong>缩略导航</strong>${button("map-close","关闭","close","status-button compact",false)}</div>
        <svg id="minimap-view" aria-label="缩略导航" xmlns="http://www.w3.org/2000/svg">
          <use href="#diagram-layer" pointer-events="none"/>
          <rect vector-effect="non-scaling-stroke"/>
        </svg>
      </section>
      <div class="empty-message" id="empty-message" hidden>${icon("palette", 26)}<span>从左侧添加图形</span></div>
    </section>
    <aside id="inspector" class="inspector" aria-label="属性面板"></aside>
  </main>
  <footer class="statusbar">
    <nav class="pages" aria-label="绘图页面">
      <div id="page-tabs" class="page-tabs"></div>
      ${button("add-page", "新建页面", "plus", "status-button compact", false)}
      ${button("edit-page", "管理当前页", "chevron", "status-button compact", false)}
    </nav>
    <div class="status-left"><span id="file-state" class="file-state"></span><span class="status-divider"></span><span id="object-count"></span></div>
    <div id="tool-status" class="tool-status" aria-live="polite"></div>
    <div class="status-right">
      ${button("zoom-out", "缩小", "minus", "status-button compact", false)}
      <input id="zoom-slider" type="range" min="1" max="200" step="1" aria-label="缩放比例">
      ${button("zoom-in", "放大", "plus", "status-button compact", false)}
      <button type="button" id="zoom-label" class="status-button zoom-label" data-action="zoom-reset" title="实际大小（100%）"></button>
      ${button("fit", "适应全部图形", "fit", "status-button compact", false)}
      <span class="status-divider"></span>
      ${button("find", "查找和替换", "search", "status-button compact", false)}
      ${button("map", "缩略导航", "map", "status-button compact", false)}
      ${button("shortcuts", "快捷键", "keyboard", "status-button compact", false)}
      ${button("inspector", "属性面板", "pane", "status-button compact", false)}
    </div>
  </footer>
  <dialog id="tools-dialog" class="shape-dialog" aria-labelledby="tools-title"></dialog>
  <dialog id="page-dialog" class="shape-dialog" aria-labelledby="page-heading">
    <form id="page-form">
      <div class="demo-heading"><h2 id="page-heading">管理当前页</h2>${button("close-page", "关闭", "close", "small-button", false)}</div>
      <label class="link-input">页面名称<input id="page-name" maxlength="100" required autocomplete="off"></label>
      <div class="dialog-actions">
        ${button("duplicate-page", "复制页面", "duplicate", "small-button compact")}
        ${button("delete-page", "删除页面", "delete", "small-button compact")}
        <button class="primary" type="submit">确定</button>
      </div>
    </form>
  </dialog>
  <dialog id="demo-dialog" class="shape-dialog demo-dialog" aria-labelledby="demo-heading">
    <div class="demo-heading">
      <h2 id="demo-heading">打开示例</h2>
      ${button("close-demos", "关闭", "close", "small-button", false)}
    </div>
    <div class="demo-list">${demos.map(({ id, title, description }) =>
      `<button type="button" data-demo="${id}" class="demo-choice">
        ${icon("flow", 20)}<span><strong>${title}</strong><small>${description}</small></span>${icon("chevron", 15)}
      </button>`).join("")}</div>
  </dialog>
  <div id="notice" class="notice" role="status" hidden></div>
`;

function get<T extends Element = HTMLElement>(id: string) {
  return document.getElementById(id)! as unknown as T;
}

const localizeChrome = bindTranslations(app);
const languagePicker = get<HTMLSelectElement>("language-picker");
const startupLanguage = initialLanguage();
setLanguage(startupLanguage);
languagePicker.value = startupLanguage;
localizeChrome();

const title = get<HTMLInputElement>("diagram-title");
const fileInput = get<HTMLInputElement>("file-input");
const viewport = get("viewport");
const paper = get<SVGSVGElement>("paper");
const layer = get<SVGGElement>("diagram-layer");
const findPanel = get("find-panel");
const findQuery = get<HTMLInputElement>("find-query");
const replacement = get<HTMLInputElement>("find-replacement");
const findCase = get<HTMLInputElement>("find-case");
const findMarker = get<SVGRectElement>("find-marker");
const minimap = get("minimap");
const mapView = get<SVGSVGElement>("minimap-view");
const updateMap = createMinimap(mapView, layer, center => {
  if (gesture) return;
  centerView(center);
  renderView();
});
let findIndex = 0;
let matches: TextHit[] = [];
const groupControls = get<SVGGElement>("group-controls");
const quickControls = get<SVGGElement>("quick-controls");
const edgeControls = get<SVGGElement>("edge-controls");
const selectionRange = get<SVGRectElement>("selection-range");
const grid = get<SVGRectElement>("grid");
const gridPattern = get<SVGPatternElement>("paper-grid");
const gridDot = get<SVGCircleElement>("grid-dot");
const connectionPreview = get<SVGPathElement>("connection-preview");
const toolStatus = get("tool-status");
const inspector = get("inspector");
const inlineEditor = get<HTMLTextAreaElement>("inline-editor");
const ribbonFont = get<HTMLSelectElement>("ribbon-font-family");
const ribbonSize = get<HTMLSelectElement>("ribbon-font-size");
const ribbonTextColor = get<HTMLButtonElement>("ribbon-color-textColor");
const ribbonFill = get<HTMLButtonElement>("ribbon-color-fill");
const ribbonStroke = get<HTMLButtonElement>("ribbon-color-stroke");
const colorPalette = createColorPalette(applySelectedColor);
const slider = get<HTMLInputElement>("zoom-slider");
const zoomLabel = get<HTMLButtonElement>("zoom-label");
const shapeSearch = get<HTMLInputElement>("shape-search");
const shapeLibrary = get("shape-library");
const libraryIndex = get<HTMLDetailsElement>("library-index");
const demoDialog = get<HTMLDialogElement>("demo-dialog");
const openCategories = new Set(["general"]);
let libraryQuery = "";
const scratchpadKey = "flow-scratchpad";
const scratchpad = loadScratchpad();

const requestedDemo = new URLSearchParams(window.location.search).get("demo");
let diagram = (demos.find(demo => demo.id === requestedDemo) ?? demos[0]).create();
let filename = diagram.title;
type PageState = {
  activeLayer?: number;
  drawing: Diagram; undo: Diagram[]; redo: Diagram[];
  view?: { zoom: number; origin: Point; fit: boolean };
};
function pageState(drawing: Diagram): PageState {
  return { drawing, undo: [], redo: [] };
}
let pages = [pageState(diagram)];
let pageIndex = 0;
const pageTabs = get("page-tabs");
const pageDialog = get<HTMLDialogElement>("page-dialog");
const pageName = get<HTMLInputElement>("page-name");
let tabKey = "";
// The current working drawing can be replaced by undo or gesture cancellation.
const drawings = () => pages.map((page, i) => i === pageIndex ? diagram : page.drawing);
const fileState = () => JSON.stringify([filename, drawings()]);
let saved = fileState();
let hasFile = false;
let busy = false;
let nodeSelection = new Set<number>();
let lineSelection: number | undefined;
let connectorTab: ConnectorTab = "style";
let tool: "select" | "connect" = "select";
let pending: Endpoint | undefined;
let preview: Point | undefined;
let hovered: number | undefined;
let candidate: Endpoint | undefined;
type Objects = Pick<Diagram, "shapes" | "connectors">;
let clipboard: Objects | undefined;
let painting = false;
let linePaint: { stroke: string; style: Partial<ConnectorStyle> } | undefined;
let clipboardStyle: Pick<Shape, "fillHidden" | "strokeHidden" | "fill" | "stroke" | "textColor" | "fontSize" | "bold" | "italic" | "underline" | "fontFamily"> &
  { textAlign: TextAlignment } | undefined;
let placingPort = false;
let showGrid = true;
let snapGrid = true;
let smartGuides = true;
let spacingGuides = true;
const layoutSettings = { ...defaultLayout };
let equalGaps = true;
const guideLayer = get<SVGGElement>("alignment-guides");
let showInspector = true;
let zoom = 1;
let viewOrigin: Point = { x: 0, y: 0 };
let fit = true;
let undo = pages[0].undo;
let redo = pages[0].redo;
let noticeTimer = 0;
let inlineId: number | undefined;
let inlineRegion: CompoundRegionKey | undefined;
let selectedRegion: { id: number; key: CompoundRegionKey } | undefined;

type MoveTargets = {
  shapes: { shape: Shape; origin: Point }[];
  routes: { line: Connector; points: Point[] }[];
};

const keyboardDirections = new Map<string, Point>([
  ["arrowleft", { x: -1, y: 0 }], ["arrowright", { x: 1, y: 0 }],
  ["arrowup", { x: 0, y: -1 }], ["arrowdown", { x: 0, y: 1 }],
]);
let keyboardMove: { key: string; targets: MoveTargets; x: number; y: number } | undefined;

type EdgeEnd = "from" | "to";

type Gesture =
  | { kind: "pan"; pointer: number; position: Point; origin: Point; moved: boolean }
  | { kind: "marquee"; pointer: number; position: Point; nodes: Set<number>; line?: number; region: typeof selectedRegion;
    additive: boolean; moved: boolean; tapNode?: number }
  | { kind: "rotate"; pointer: number; position: Point; frame: RotationFrame; ids: Set<number>; previous: Diagram; moved: boolean }
  | { kind: "move" | "resize"; pointer: number; position: Point; shape: Shape; previous: Diagram; moved: boolean;
    grip?: Grip; resizeBox?: RotationFrame; targets?: MoveTargets; snapping?: { box: LayoutBox; others: LayoutBox[] }; guides?: Guide[]; movePreview?: () => void; region?: CompoundRegionKey }
  | { kind: "link"; pointer: number; from: Endpoint; position: Point; moved: boolean; reconnect?: { id: number; end: EdgeEnd } }
  | { kind: "line-drag"; pointer: number; position: Point; id: number; label?: LabelKey; moved: boolean; previous: Diagram }
  | { kind: "route-edit"; handle: "segment" | "bend"; pointer: number; position: Point; id: number; index: number;
    points: Point[]; previous: Diagram; moved: boolean };

let gesture: Gesture | undefined;
let lastEdgeClick: { id: number; time: number; point: Point } | undefined;
let contextBend: number | undefined;
const shapeMap = () => new Map(visibleDrawing(diagram).shapes.map(shape => [shape.id, shape]));
function hasContent() {
  const drawing = visibleDrawing(diagram);
  return !!(drawing.shapes.length || drawing.connectors.length);
}
let lastClick: { id: number; time: number; region?: CompoundRegionKey } | undefined;

const selectedShapes = () => diagram.shapes.filter(shape => nodeSelection.has(shape.id));
const editableShapes = () => selectedShapes().filter(shape => !shape.locked);
const selectedShape = () => nodeSelection.size === 1 ? diagram.shapes.find(shape => nodeSelection.has(shape.id)) : undefined;
const selectedLine = () => diagram.connectors.find(line => line.id === lineSelection);
const dirty = () => saved !== fileState();

function setSelection(nodes: Iterable<number> = [], line?: number) {
  keyboardMove = undefined;
  nodeSelection = expandSelection(diagram.shapes, nodes);
  if (diagram.layers) {
    const blockedGroups = new Set(diagram.shapes.filter(item => item.groupId && !available(diagram, item)).map(item => item.groupId));
    for (const item of diagram.shapes) {
      if (!available(diagram, item) || blockedGroups.has(item.groupId)) nodeSelection.delete(item.id);
    }
    if (line !== undefined && !visibleDrawing(diagram).connectors.some(item => item.id === line && available(diagram, item))) line = undefined;
  }
  lineSelection = line;
  if (selectedRegion && (nodeSelection.size !== 1 || !nodeSelection.has(selectedRegion.id))) selectedRegion = undefined;
}

function toggleNode(id: number, region?: CompoundRegionKey) {
  const nodes = new Set(nodeSelection);
  if (nodes.has(id)) {
    for (const member of expandSelection(diagram.shapes, [id])) nodes.delete(member);
  } else nodes.add(id);
  setSelection(nodes);
  if (nodeSelection.size === 1 && nodes.has(id) && region) selectedRegion = { id, key: region };
  lastClick = undefined;
}

function loadScratchpad(): Shape[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(scratchpadKey) ?? "[]");
    if (Array.isArray(stored)) return stored.filter(shape => shape && typeof shape.text === "string" &&
      shapeTypes.some(type => type.kind === shape.kind));
  } catch {
    return [];
  }
  return [];
}

function updateScratchpad(edit: () => void) {
  edit();
  try {
    localStorage.setItem(scratchpadKey, JSON.stringify(scratchpad));
  } catch {
    showNotice("便签本将在本次会话中保留。", true);
  }
  renderPalette(libraryQuery);
}

function swatches() {
  return colors.map(({ fill, stroke, label }, index) =>
    `<button type="button" class="swatch" style="--fill:${fill};--stroke:${stroke}" data-action="color-${index}" aria-label="${label}" title="${label}"></button>`).join("");
}

const squareShapeIcons: ReadonlySet<ShapeKind> = new Set([
  "square", "circle", "roundedsquare", "cylinder", "actor", "onpage", "summing", "orjunction", "offpage",
]);

function shapeBorderPath(kind: ShapeKind, w: number, h: number, turn?: Shape["turn"]) {
  return [outline(kind, w, h, turn), ...shapeHoles(kind, w, h)].map(points => pathData(points, true)).join(" ");
}

function shapeGraphic(kind: ShapeKind, w = 40, h = 24, turn?: Shape["turn"]) {
  const type = shapeTypes.find(shape => shape.kind === kind)!;
  if (isArchitecture(kind)) {
    const paths = architecturePaths(kind, w, h, true).map(points => pathData(points)).join(" ");
    return `<svg class="shape-icon" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <path d="${paths}" stroke="${type.stroke}" fill="none" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  const stencil = shapeStencil(kind);
  const fitted = stencil || isArrowShape(kind);
  const ratio = fitted ? (turn && turn !== 2 ? type.height / type.width : type.width / type.height) : undefined;
  const iconWidth = ratio ? Math.min(w, h * ratio)
    : squareShapeIcons.has(kind) ? Math.min(w, h) : kind === "sequentialstorage" ? Math.min(w, h / .84) : w;
  const iconHeight = ratio ? iconWidth / ratio : h;
  const label = kind === "button" || kind === "shadedbutton" ? stencil?.initialText : "";
  const headers = isCompound(kind) ? compoundLayout({ kind, width: iconWidth, height: iconHeight, text: "" }).regions
    .filter(region => region.header).map(region => `<rect x="${region.x}" y="${region.y}" width="${region.width}"
      height="${region.height}" fill="${compoundHeaderFill(type.stroke, type.fill, region.key === "title")}" stroke="none"/>`).join("") : "";
  const graphic = kind === "text" ?
    `<path d="M${w / 2 - 8} 8V5h16v3m-8-3v${h - 7}m-4 0h8" fill="none" stroke="#56718c" stroke-width="1.4" stroke-linecap="round"/>` :
    kind === "heading" ? `<text x="4" y="9" font-size="6.5" font-weight="700" fill="#3f5369">${t("标题")}</text>
      <path d="M4 13H${w - 3}m-${w - 7} 3.5H${w - 3} M4 20H${w * .62}" fill="none" stroke="#668096" stroke-width="1.15" stroke-linecap="round"/>` :
    `<g transform="translate(${2 + (w - iconWidth) / 2} ${2 + (h - iconHeight) / 2})" stroke="${type.stroke}" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round">
        ${shapeOutlineVisible(kind) ? `<path d="${shapeBorderPath(kind, iconWidth, iconHeight, turn)}" fill="${type.fill}" fill-rule="evenodd" stroke-width="${Math.min(2.6, outlineWeight(kind))}"/>` : ""}
        ${headers}
        ${shapeDetails(kind, iconWidth, iconHeight, turn).map(points => `<path d="${pathData(points)}" fill="none"${kind.startsWith("hatch") ? ' stroke-width=".72"' : ""}/>`).join("")}
        ${label ? `<text x="${iconWidth / 2}" y="${iconHeight / 2}" text-anchor="middle" dominant-baseline="central" font-size="5.5" fill="#3f5369" stroke="none">${escapeText(t(label))}</text>` : ""}
      </g>`;
  return `<svg class="shape-icon" width="${w + 4}" height="${h + 4}" viewBox="0 0 ${w + 4} ${h + 4}" aria-hidden="true">${graphic}</svg>`;
}

function paletteSection({ id, label, kinds }: typeof shapeCategories[number], query: string) {
  const types = kinds.map(kind => shapeTypes.find(type => type.kind === kind)!)
    .map(type => id === "arrows" && type.kind === "flowarrow" ? { ...type, label: "向右箭头" } : type)
    .filter(type => matchesTranslation(label, query) || matchesTranslation(type.label, query) || type.kind.includes(query));
  if (!types.length) return "";
  return `<details class="shape-category" id="category-${id}" data-category="${id}" ${query || openCategories.has(id) ? "open" : ""}>
    <summary>${t(label)}${icon("chevron", 15)}</summary><div class="shape-grid">${types.map(({ kind, label }) =>
      `<button type="button" class="shape-card" data-shape="${kind}" draggable="true" title="${t("添加{label}", { label: t(label) })}">${shapeGraphic(kind, 34, 21)}<span>${t(label)}</span></button>`).join("")}</div>
  </details>`;
}

function renderPalette(query = "") {
  if (!libraryQuery) {
    for (const category of shapeLibrary.querySelectorAll<HTMLDetailsElement>("[data-category]")) {
      const id = category.dataset.category!;
      if (category.open) openCategories.add(id);
      else openCategories.delete(id);
    }
  }
  libraryQuery = query;
  shapeLibrary.innerHTML = renderScratchpad(query) + shapeCategories.map(category => paletteSection(category, query)).join("") ||
    `<p class="no-shapes">${t("没有匹配的图形")}</p>`;
}

function renderScratchpad(query: string) {
  const cards = scratchpad.map((shape, index) => {
    const label = shapeLabel(shape).trim() || t(shapeTypes.find(type => type.kind === shape.kind)!.label);
    if (query && !matchesTranslation("便签本", query) && !label.toLowerCase().includes(query)) return "";
    return `<div class="scratchpad-card">
      <button type="button" class="shape-card" data-template="${index}" draggable="true" title="${escapeText(label)}">${shapeGraphic(shape.kind, 34, 21, shape.turn)}<span>${escapeText(label)}</span></button>
      <button type="button" class="scratchpad-remove" data-remove-template="${index}" aria-label="${t("从便签本移除")}">${icon("close", 12)}</button>
    </div>`;
  }).join("");
  if (query && !cards && !matchesTranslation("便签本", query)) return "";
  return `<details class="shape-category" data-category="scratchpad" ${query || openCategories.has("scratchpad") ? "open" : ""}>
    <summary>${t("便签本")}${icon("chevron", 15)}</summary>
    ${cards ? `<div class="shape-grid">${cards}</div>` : `<p class="no-shapes">${t("右键图形可添加到便签本")}</p>`}
  </details>`;
}

const toolsDialog = get<HTMLDialogElement>("tools-dialog");
toolsDialog.addEventListener("close", () => viewport.focus({ preventScroll: true }));

function pageLayers(): Layer[] {
  return diagram.layers ?? [{ name: t("默认图层"), visible: true, locked: false }];
}

function activeLayer() {
  const layers = pageLayers();
  const current = pages[pageIndex].activeLayer ?? 0;
  const writable = (item?: Layer) => item?.visible && !item.locked;
  return writable(layers[current]) ? current : layers.findIndex(writable);
}

function assignLayer(objects: (Shape | Connector)[]) {
  const index = activeLayer();
  if (index === -1) {
    showNotice("请先显示并解锁一个图层", true);
    return false;
  }
  for (const item of objects) {
    if (diagram.layers) item.layerIds = [index];
    else delete item.layerIds;
  }
  return true;
}

function renderLayers() {
  const move = !!selectedLine() || (nodeSelection.size > 0 && selectedShapes().every(item => !item.locked));
  const line = selectedLine();
  const selected = new Set((line ? [line] : selectedShapes()).flatMap(members));
  toolsDialog.innerHTML = layerPanel(pageLayers(), activeLayer(), move, selected);
}

function editLayer(command: string, i: number, input?: HTMLInputElement) {
  const layers = pageLayers();
  const current = activeLayer();
  if (command === "current") pages[pageIndex].activeLayer = i;
  else change(() => {
    diagram.layers = layers;
    if (command === "layer-name" && input) {
      const name = input.value.trim();
      if (name && !layers.some((other, id) => id !== i && other.name === name)) layers[i].name = name;
      input.value = layers[i].name;
      return;
    }
    if (command === "add") {
      let n = layers.length + 1;
      while (layers.some(item => item.name === t("图层") + " " + n)) n++;
      pages[pageIndex].activeLayer = layers.length;
      layers.push({ name: t("图层") + " " + n, visible: true, locked: false });
    } else if (command === "remove") {
      removeLayer(diagram, i);
      pages[pageIndex].activeLayer = current === i ? 0 : current > i ? current - 1 : current;
    } else if (command === "move") {
      const line = selectedLine();
      const items = line ? [line] : [...selectedShapes(), ...internalConnectors(nodeSelection)];
      for (const item of items) item.layerIds = [i];
      pages[pageIndex].activeLayer = i;
    } else if (input && (command === "visible" || command === "locked")) {
      layers[i][command] = input.checked;
    }
    setSelection(nodeSelection, lineSelection);
    hovered = undefined;
  });
  if (command === "layer-name") return;
  renderLayers();
  if (command === "add") {
    toolsDialog.querySelector<HTMLInputElement>(".layer-row:last-child input[name=layer-name]")?.select();
  }
}

toolsDialog.addEventListener("change", event => {
  const input = event.target as HTMLInputElement;
  const row = input.closest<HTMLElement>("[data-layer]");
  if (row) editLayer(input.name, Number(row.dataset.layer), input);
});
toolsDialog.addEventListener("click", event => {
  const button = (event.target as Element).closest<HTMLButtonElement>("[data-layer-command]");
  if (button) editLayer(button.dataset.layerCommand!, Number(button.closest<HTMLElement>("[data-layer]")?.dataset.layer));
});

function updateControls() {
  const nodes = editableShapes();
  const shape = selectedShape() ?? nodes[0];
  const editable = nodes.length > 0;
  const canFill = nodes.some(supportsShapeFill);
  const canStroke = nodes.some(supportsShapeStroke);
  const all = (check: (shape: Shape) => boolean) => editable && nodes.every(check);
  const common = <T,>(read: (shape: Shape) => T) => shape && nodes.every(item => read(item) === read(shape)) ? read(shape) : undefined;
  const line = selectedLine();
  const labelStyle = line && connectorStyle(line);
  const disabled: Record<string, boolean> = {
    "layout-down": diagram.shapes.length < 2, "layout-right": diagram.shapes.length < 2,
    undo: !undo.length, redo: !redo.length, copy: !nodeSelection.size, paste: !clipboard,
    delete: !line && !selectedShapes().some(shape => !shape.locked),
    bold: !editable && !line, italic: !editable && !line, underline: !editable,
    "text-align-left": !editable, "text-align-center": !editable, "text-align-right": !editable,
    front: !editable, back: !editable,
    "rotate-arrow": !editable, rotate: !editable || nodes.length !== nodeSelection.size,
    "rotate-left": !editable || nodes.length !== nodeSelection.size, "reset-rotation": !editable || nodes.length !== nodeSelection.size, painter: !shape && !line && !painting,
    export: busy || !hasContent(), save: busy, open: busy, new: busy, demos: busy, "reset-route": !line?.waypoints?.length, "line-front": !line, "line-back": !line,
  };
  if (nodeSelection.size <= 1) for (const item of alignActions) disabled[item.action] = !editable;
  const toggle: Record<string, boolean> = {
    painter: painting, select: tool === "select" && !painting, connect: tool === "connect", bold: line ? Boolean(labelStyle?.labelBold) : all(selectedTextBold),
    italic: line ? Boolean(labelStyle?.labelItalic) : all(item => !!item.italic), underline: all(item => !!item.underline),
    snap: snapGrid, grid: showGrid, inspector: showInspector, find: !findPanel.hidden, map: !minimap.hidden,
  };
  for (const { alignment } of textAlignmentActions) toggle[`text-align-${alignment}`] = all(item => shapeTextAlignment(item) === alignment);
  for (const item of app.querySelectorAll<HTMLButtonElement>("button[data-action]")) {
    const action = item.dataset.action!;
    if (action in disabled) item.disabled = disabled[action];
    if (action in toggle) {
      item.classList.toggle("active", toggle[action]);
      item.setAttribute("aria-pressed", String(toggle[action]));
    }
    if (action.startsWith("color-")) {
      item.disabled = !canFill;
      const selected = Boolean(canFill && all(item => !item.fillHidden && item.fill === colors[Number(action.slice(6))]?.fill));
      item.classList.toggle("chosen", selected);
      item.setAttribute("aria-pressed", String(selected));
    }
  }
  ribbonFont.disabled = !editable;
  const family = common(item => item.fontFamily ?? "");
  ribbonFont.value = family ?? "";
  if (editable && family === undefined) ribbonFont.selectedIndex = -1;
  ribbonFont.title = ribbonFont.selectedOptions[0]?.text ?? t("字体");
  ribbonSize.disabled = !editable && !line;
  updateRibbonSize(common(item => item.fontSize) ?? labelStyle?.labelSize);
  updateRibbonColor(ribbonTextColor, common(item => item.textColor) ?? labelStyle?.labelColor, editable || Boolean(line));
  updateRibbonColor(ribbonFill, common(item => fillsShape(item) ? item.fill : undefined), canFill, all(item => !!item.fillHidden));
  updateRibbonColor(ribbonStroke, line ? (labelStyle?.visible ? line.stroke : undefined) : common(item => strokesShape(item) ? item.stroke : undefined),
    canStroke || !!line, all(item => !!item.strokeHidden) || !!(line && !labelStyle?.visible));
  const strokeLabel = t(line ? "线条" : "边框");
  ribbonStroke.querySelector(".ribbon-color-label")!.textContent = strokeLabel;
  ribbonStroke.title = t(line ? "连线颜色" : "边框颜色");
  ribbonStroke.setAttribute("aria-label", ribbonStroke.title);
  const modified = dirty();
  get("file-state").textContent = t(modified ? "有未保存的更改" : hasFile ? "本地 VSDX" : "本地编辑");
  get("file-state").classList.toggle("unsaved", modified);
  get("object-count").textContent = t("{shapes} 个图形 · {lines} 条连线", { shapes: diagram.shapes.length, lines: diagram.connectors.length });
  updateConnectionStatus();
}

function updateRibbonColor(button: HTMLButtonElement, value: string | undefined, editable: boolean, empty = false) {
  button.disabled = !editable;
  button.classList.toggle("no-color", empty);
  button.style.setProperty("--current-color", value ?? "#a1adba");
}

function openRibbonColor(trigger: HTMLButtonElement, field: ColorField) {
  const shape = selectedShape() ?? editableShapes().find(item => field === "fill" ? supportsShapeFill(item) : field === "stroke" ? supportsShapeStroke(item) : true);
  const line = selectedLine();
  const style = line && connectorStyle(line);
  const recent = shape?.[field] ?? (field === "textColor" ? style?.labelColor : line?.stroke) ?? "#ffffff";
  const clearLabel = field === "fill" ? "无填充" : field === "stroke" ? (line ? "无线条" : "无边框") : undefined;
  const hidden = field === "fill" ? shape?.fillHidden : field === "stroke" && (shape?.strokeHidden || (style && !style.visible));
  const contrastAgainst = field === "fill" ? shape?.textColor ?? "#243449" : shape && fillsShape(shape) ? shape.fill : "#ffffff";
  colorPalette.toggle(trigger, field, { label: trigger.getAttribute("aria-label")!, current: hidden ? null : recent.toLowerCase(), recent,
    contrastAgainst, minContrast: field === "stroke" ? 3 : 4.5, clearLabel: clearLabel && t(clearLabel) });
}

function applySelectedColor(field: ColorField, color: string | null) {
  const line = selectedLine();
  if (line) {
    if (field === "stroke") change(() => {
      if (color !== null) line.stroke = color;
      applyConnectorStyle(line, { visible: color !== null });
    });
    else if (field === "textColor" && color !== null) {
      change(() => applyConnectorStyle(line, { labelColor: color }));
    }
    return;
  }
  changeShapes(shape => {
    if (field === "textColor" && color !== null) applyShapeTextStyle(shape, { textColor: color });
    else if (field === "fill" && supportsShapeFill(shape)) {
      if (color === null) shape.fillHidden = true;
      else {
        shape.fill = color;
        delete shape.fillHidden;
      }
    } else if (field === "stroke" && supportsShapeStroke(shape)) {
      if (color === null) shape.strokeHidden = true;
      else {
        shape.stroke = color;
        delete shape.strokeHidden;
      }
    }
  });
}

function applySelectedFontSize(fontSize: number) {
  const line = selectedLine();
  if (line) change(() => applyConnectorStyle(line, { labelSize: fontSize }));
  else changeShapes(shape => applyShapeTextStyle(shape, { fontSize }));
}

function updateRibbonSize(size?: number) {
  const extra = ribbonSize.querySelector<HTMLOptionElement>("[data-current-size]");
  const value = String(size ?? "");
  if (extra?.value !== value) {
    extra?.remove();
    if (size !== undefined && !fontSizes.includes(size)) {
      const option = new Option(String(Number(size.toFixed(2))), value);
      option.dataset.currentSize = "";
      const next = [...ribbonSize.options].find(option => Number(option.value) > size);
      ribbonSize.insertBefore(option, next ?? null);
    }
  }
  if (ribbonSize.value !== value) ribbonSize.value = value;
}

function updateConnectionStatus() {
  let message = "拖动空白处平移 · Ctrl／⌘ 拖动框选";
  if (gesture?.kind === "rotate") message = "按住 Shift 每次旋转 15°，按 Esc 取消";
  else if (gesture?.kind === "resize") {
    const { width, height } = rotationFrame(selectedShapes());
    message = `${Math.round(width)} × ${Math.round(height)} px · ${t("Shift 等比缩放 · Alt 关闭吸附")}`;
  } else if (gesture?.kind === "move" && gesture.moved) message = "按住 Alt 拖动可临时关闭吸附";
  else if (placingPort) message = "点击图形轮廓添加连接点，按 Esc 退出";
  else if (pending) {
    message = candidate
      ? gesture?.kind === "link" ? "松开鼠标完成连接" : "点击完成连接"
      : "松开以保留自由端点，按 Esc 取消";
  } else if (tool === "connect") message = "拖到图形自动选边，拖到锚点固定，空白处可画自由线";
  else if (selectedLine()?.style?.route === "curve") message = "拖动端点重新连接";
  else if (selectedLine()) message = "双击加折点，右键删除折点，拖动文字调整位置";
  else if (nodeSelection.size > 1) message = t("已选 {count} 个图形 · 方向键移动", { count: nodeSelection.size });
  else if (nodeSelection.size === 1) message = "拖动方块缩放 · Shift 拖动角点等比缩放 · C 连线";
  const label = t(painting ? "点击同类对象应用样式，按住 Shift 连续刷，Esc 退出" : message);
  if (toolStatus.textContent !== label) toolStatus.textContent = label;
}

function numberField(name: string, label: string, value: number, min?: number, max?: number, unit = "px") {
  return `<label class="field"><span>${t(label)}</span><span class="numeric-field"><input type="number" data-field="${name}" aria-label="${t(label)}" min="${min ?? ""}" max="${max ?? ""}" value="${Number(value.toFixed(2))}">${unit ? `<span>${unit}</span>` : ""}</span></label>`;
}

function colorField(name: string, label: string, value: string) {
  return `<label class="color-field"><span>${t(label)}</span><span><b>${value.toUpperCase()}</b><input type="color" data-field="${name}" aria-label="${t(label)}" value="${value}"></span></label>`;
}

function option(field: string, label: string, checked: boolean) {
  return `<label class="switch-row"><span>${t(label)}</span><input type="checkbox" role="switch" data-field="${field}" ${checked ? "checked" : ""}></label>`;
}

function panelPart(title: string, content: string) {
  return `<section class="panel-part"><h3>${t(title)}</h3>${content}</section>`;
}

function textField(value: string) {
  return `<textarea data-field="text" aria-label="${t("文字内容")}" rows="2" placeholder="${t("输入文字")}">${escapeText(value)}</textarea>`;
}

function activeRegion(shape: Shape) {
  if (!isCompound(shape.kind)) return undefined;
  const { regions } = compoundLayout(shape);
  return (selectedRegion?.id === shape.id && regions.find(region => region.key === selectedRegion?.key)) || regions[0];
}

function selectedTextBold(shape: Shape) {
  return shape.kind === "heading" || activeRegion(shape)?.header ? shapeHeaderBold(shape) : shape.bold;
}

function regionOnTarget(target: Element) {
  return target.closest<SVGElement>("[data-compound-region]")?.dataset.compoundRegion as CompoundRegionKey | undefined;
}

function compoundInspector(shape: Shape, region: Region) {
  const data = compoundData(shape)!;
  const counts = "cells" in data
    ? numberField("tableRows", "行数", data.cells.length, 1, compoundLimits.rows, "") +
      numberField("tableColumns", "列数", data.cells[0].length, 1, compoundLimits.columns, "")
    : numberField("laneCount", "泳道数", data.lanes.length, 1, compoundLimits.lanes, "");
  const fixed = shape.kind === "container" || shape.kind === "umlclass";
  return (fixed ? "" : panelPart("复合布局", `<div class="fields">${counts}</div>`)) +
    panelPart(region.label, `<textarea data-field="compoundText" aria-label="${region.label}" rows="2"
      placeholder="${t("输入文字")}">${escapeText(region.text)}</textarea><div class="fields">${numberField("fontSize", "字号", shape.fontSize, 8, 48)}
      ${button("bold", "加粗", "bold", "small-button compact", true)}</div>`);
}

function groupActions(): MenuAction[] {
  const nodes = selectedShapes();
  const locked = nodes.some(item => item.locked);
  return [
    { action: "group", label: "组合", icon: "group", disabled: locked || nodes.length < 2 || singleGroup(nodes) },
    { action: "ungroup", label: "取消组合", icon: "ungroup", disabled: locked || !nodes.some(item => item.groupId) },
  ];
}

function changeGroup(merge: boolean) {
  const nodes = selectedShapes();
  if (gesture || nodes.length < 2 || nodes.some(item => item.locked)) return;
  change(() => {
    if (merge && !singleGroup(nodes)) {
      const members = captureMove(nodes).shapes.map(item => item.shape);
      if (members.some(shape => groupPath(shape).length >= 64)) return showNotice("组合嵌套过深。", true);
      assignGroups(diagram.shapes, members, true);
      setSelection(members.map(item => item.id));
    } else if (!merge) {
      for (const node of nodes) setGroupPath(node, groupPath(node).slice(1));
    }
    lastClick = undefined;
  });
  viewport.focus({ preventScroll: true });
}

function multiActions() {
  const count = layoutRoots().length;
  return [...alignActions.map(item => ({ ...item, disabled: count < 2 })),
    ...distributeActions.map(item => ({ ...item, disabled: count < 3 })),
    ...orderActions.map(item => ({ ...item, disabled: !count }))];
}

function rotationActions() {
  return `<div class="property-actions rotation-actions">
    ${button("rotate-left", "逆时针转 90°", "rotate", "small-button compact", false)}
    ${button("rotate", "顺时针转 90°", "rotate", "small-button compact", false)}
    ${button("reset-rotation", "归零", "resetAngle", "small-button compact")}
  </div>`;
}

function renderInspector() {
  const shape = selectedShape();
  const line = selectedLine();
  const name = nodeSelection.size > 1 ? t("已选 {count} 个图形", { count: nodeSelection.size }) : t(shape ? "图形属性" : line ? "连线属性" : "页面设置");
  const heading = `<div class="inspector-heading"><h2 class="panel-title">${icon(nodeSelection.size ? "palette" : line ? "connector" : "page", 18)} ${name}</h2>${button("inspector", "关闭属性面板", "close", "small-button compact close-panel", false)}</div>`;
  if (nodeSelection.size > 1) {
    const actions = [...multiActions(), ...groupActions()];
    const controls = (prefix: string) => actions.filter(item => item.action.startsWith(prefix)).map(item =>
      button(item.action, item.label, item.icon, "small-button compact", prefix !== "align")).join("");
    const ignored = selectedShapes().some(item => item.locked);
    const grouped = singleGroup(selectedShapes());
    inspector.innerHTML = heading +
      panelPart("组合", `<div class="property-actions">${controls("group")}${controls("ungroup")}</div>`) +
      (grouped ? `<p class="selection-hint">${t("拖动方块缩放组合，双击成员编辑文字")}</p>` :
      panelPart("对齐", `<div class="property-actions align-actions">${controls("align")}</div>`) +
      panelPart("分布", `<div class="property-actions">${controls("distribute")}</div>` +
        option("equalGaps", "按边缘等间距", equalGaps))) +
      (ignored ? "" : panelPart("整体旋转", `<div class="fields">${numberField("rotation", "旋转角度", rotationFrame(selectedShapes()).angle, -360, 360, "°")}</div>` + rotationActions())) +
      panelPart("层级", `<div class="property-actions">${controls("front")}${controls("back")}</div>`) +
      panelPart("图像", `<div class="property-actions">${button("copy-image", "复制为图像", "image", "small-button compact")}</div>`) +
      (ignored ? `<p class="selection-hint">${t("已锁定的图形不参与编辑")}</p>` : "");
    for (const item of actions) {
      const control = inspector.querySelector<HTMLButtonElement>(`[data-action="${item.action}"]`);
      if (control) control.disabled = !!item.disabled;
    }
  } else if (shape) {
    const region = activeRegion(shape);
    const textPanel = region ? compoundInspector(shape, region) : panelPart("文字", textField(shape.text) + `<div class="fields">${numberField("fontSize", "字号", shape.fontSize, 8, 48)}${button("bold", "加粗", "bold", "small-button compact", true)}</div>`);
    inspector.innerHTML = heading + textPanel +
      panelPart("位置与大小", `<div class="fields">${numberField("x", "横向位置", shape.x)}${numberField("y", "纵向位置", shape.y)}
      ${numberField("width", "宽度", shape.width, 30)}${numberField("height", "高度", shape.height, 24)}
      ${numberField("rotation", "旋转角度", shape.rotation ?? 0, -360, 360, "°")}</div>` + rotationActions()) +
      panelPart("排列", `<div class="property-actions align-actions">${alignActions.map(({ action, label, icon }) =>
        button(action, label, icon, "small-button compact", false)).join("")}</div>
        <div class="property-actions">${orderActions.map(({ action, label, icon }) =>
        button(action, label, icon, "small-button compact")).join("")}${isArrowShape(shape.kind)
          ? button("rotate-arrow", "仅转箭头方向", "rotate", "small-button compact") : ""}</div>`) +
      panelPart("颜色", (supportsShapeFill(shape) ? colorField("fill", "填充", shape.fill) : "") +
        (supportsShapeStroke(shape) ? colorField("stroke", supportsShapeFill(shape) ? "边框" : "线条", shape.stroke) : "") +
        colorField("textColor", "文字", shape.textColor)) +
      panelPart("图形", `<div class="property-actions">
        ${button("edit-link", "编辑链接", "link", "small-button compact")}
        ${button("edit-fields", "数据字段", "grid", "small-button compact")}
        ${button("lock", shape.locked ? "解锁" : "锁定", shape.locked ? "unlock" : "lock", "small-button compact")}
      </div>`);
    if (shape.locked) {
      for (const control of inspector.querySelectorAll<HTMLInputElement | HTMLButtonElement>('[data-field], [data-action="edit-link"], [data-action="edit-fields"]')) control.disabled = true;
    }
  } else if (line) {
    const active = document.activeElement;
    const attributes = ["data-binding", "data-connector-style", "data-connector-tab", "data-connector-color", "data-connector-preset", "data-field"];
    const binding = active && inspector.contains(active) && attributes.find(attribute => active.hasAttribute(attribute));
    const value = binding && active.getAttribute(binding);
    inspector.innerHTML = heading + renderConnectorInspector(line, connectorTab);
    if (binding && value) inspector.querySelector<HTMLElement>(`[${binding}="${CSS.escape(value)}"]`)?.focus({ preventScroll: true });
  } else {
    inspector.innerHTML = heading + panelPart("VSDX 最小页面尺寸", `<div class="fields">
      ${numberField("pageWidth", "宽度", diagram.width, 30)}${numberField("pageHeight", "高度", diagram.height, 24)}</div>`) +
      panelPart("画板显示", option("showGrid", "显示网格", showGrid) + option("snapGrid", "吸附到网格", snapGrid) + option("smartGuides", "智能对齐线", smartGuides) +
        option("spacingGuides", "等间距吸附", spacingGuides)) +
      panelPart("自动布局", `<div class="fields">
        ${numberField("rankGap", "层间距", layoutSettings.rankGap, 12, 600)}
        ${numberField("branchGap", "分支间距", layoutSettings.branchGap, 12, 600)}</div>` +
        option("reduceCrossings", "减少连线交叉", layoutSettings.reduceCrossings));
  }
}

function shapeTextAttributes(shape: Shape) {
  const family = shapeFontFamily(shape.fontFamily);
  return (family ? ` font-family="${escapeText(family)}"` : "") +
    (shape.italic ? ' font-style="italic"' : "") + (shape.underline ? ' text-decoration="underline"' : "");
}

// Reflect the box, but keep its text readable and editable.
function textBox(shape: Shape, box: Point & { width: number; height: number }) {
  return {
    x: shape.flipX ? shape.width - box.x - box.width : box.x,
    y: shape.flipY ? shape.height - box.y - box.height : box.y,
    width: box.width, height: box.height,
  };
}

function drawCompoundRegions(shape: Shape, regions: Region[], selected: boolean) {
  const active = selected && activeRegion(shape)?.key;
  const alignment = shapeTextAlignment(shape);
  return regions.map(region => {
    const { key } = region;
    const { x, y, width, height } = textBox(shape, region);
    const fill = region.header && !shape.fillHidden ? compoundHeaderFill(shape.stroke, shape.fill, key === "title") : "transparent";
    const editing = inlineId === shape.id && inlineRegion === key;
    const label = region.text.split("\n");
    const font = Math.min(shape.fontSize, Math.max(6, height - 4));
    const lineHeight = font * 1.24;
    const textX = alignment === "left" ? 3 : alignment === "right" ? width - 9 : width / 2 - 3;
    const text = editing || !region.text ? "" : `<svg x="${x + 3}" y="${y + 2}" width="${Math.max(0, width - 6)}"
      height="${Math.max(0, height - 4)}" overflow="hidden" pointer-events="none">
      <text fill="${shape.textColor}" font-size="${font}" font-weight="${(region.header ? shapeHeaderBold(shape) : shape.bold) ? 700 : 400}"${shapeTextAttributes(shape)}
        text-anchor="${textAnchor[alignment]}" dominant-baseline="central">${label.map((line, index) =>
          `<tspan x="${textX}" y="${height / 2 - 2 + (index - (label.length - 1) / 2) * lineHeight}">${escapeText(line)}</tspan>`).join("")}</text></svg>`;
    const focus = active === key ? `<rect class="compound-focus" x="${x + 1}" y="${y + 1}" width="${Math.max(0, width - 2)}"
      height="${Math.max(0, height - 2)}" vector-effect="non-scaling-stroke"/>` : "";
    return `<rect data-compound-region="${key}" x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>${text}${focus}`;
  }).join("");
}

function importedOutline(shape: Shape) {
  const format = shape.imported!;
  const { kind, width, height } = shape;
  const boundary = outline(kind, width, height);
  const sections = importedShapePaths(shape) ?? [{
    paths: [[...boundary, boundary[0]]],
    noFill: !fillsShape(shape), noLine: !strokesShape(shape),
  }];
  const weight = format.lineWeight;
  const dash = format.linePattern === 2 ? ` stroke-dasharray="${weight * 5} ${weight * 3}"`
    : format.linePattern === 3 ? ` stroke-dasharray=".01 ${weight * 3}" stroke-linecap="round"` : "";
  function drawPath(points: Point[]) {
    const closed = points.length > 2 && points[0].x === points.at(-1)!.x && points[0].y === points.at(-1)!.y;
    if (!format.rounding) return pathData(points, closed);
    if (!closed) return connectorPath(points, format.rounding);
    const a = points[0], b = points[1];
    const start = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return connectorPath([start, ...points.slice(1), start], format.rounding) + " Z";
  }
  return `<rect class="node-outline" width="${width}" height="${height}" fill="transparent"/>` +
    sections.map(section => `<path d="${section.paths.map(drawPath).join(" ")}" fill-rule="evenodd"
      fill="${section.noFill || !format.fillPattern || shape.fillHidden ? "none" : shape.fill}"
      stroke="${section.noLine || !format.linePattern || shape.strokeHidden ? "none" : shape.stroke}" stroke-width="${weight}"${dash}/>`).join("");
}

function drawImportedText(shape: Shape, text: string) {
  const block = shape.imported!.text!;
  const rows = shapeTextLines(shape, text);
  const height = rows.reduce((total, row) => total + row.size * block.spacing, 0);
  const frame = textBox(shape, { x: block.x * shape.width, y: block.y * shape.height,
    width: block.width * shape.width, height: block.height * shape.height });
  const left = frame.x + block.margins.left;
  const right = frame.x + frame.width - block.margins.right;
  const top = frame.y + block.margins.top;
  const free = block.height * shape.height - block.margins.top - block.margins.bottom - height;
  let y = top + Math.max(0, free) * (block.vertical === "top" ? 0 : block.vertical === "middle" ? .5 : 1);
  const alignment = shapeTextAlignment(shape);
  const x = alignment === "left" ? left : alignment === "right" ? right : (left + right) / 2;
  const family = shapeFontFamily(shape.fontFamily);
  return `<text text-anchor="${textAnchor[alignment]}" dominant-baseline="central"${family ? ` font-family="${escapeText(family)}"` : ""} ${inlineId === shape.id ? 'visibility="hidden"' : ""}>${rows.map(row => {
    const h = row.size * block.spacing;
    const center = y + h / 2;
    y += h;
    return `<tspan x="${x}" y="${center}" fill="${row.color}" font-size="${row.size}" font-weight="${row.bold ? 700 : 400}"
      ${row.italic ? 'font-style="italic"' : ""} ${row.underline ? 'text-decoration="underline"' : ""}>${escapeText(row.text)}</tspan>`;
  }).join("")}</text>`;
}

function drawShape(shape: Shape) {
  const { id, x, y, width: w, height: h, kind } = shape;
  const text = shapeLabel(shape);
  const isSelected = nodeSelection.has(id);
  const single = isSelected && nodeSelection.size === 1;
  const scale = 1 / zoom;
  const stroke = shape.strokeHidden ? "none" : shape.stroke;
  const mirror = (svg: string) => svg && (shape.flipX || shape.flipY)
    ? `<g transform="translate(${shape.flipX ? w : 0} ${shape.flipY ? h : 0}) scale(${shape.flipX ? -1 : 1} ${shape.flipY ? -1 : 1})">${svg}</g>`
    : svg;
  const outlinePath = shape.imported ? importedOutline(shape) : !shapeOutlineVisible(kind)
    ? `<rect class="node-outline" width="${w}" height="${h}" fill="transparent"/>`
    : `<path class="node-outline" d="${shapeBorderPath(kind, w, h, shape.turn)}" fill="${shape.fillHidden ? "transparent" : shape.fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="${outlineWeight(kind)}"/>`;
  const compound = isCompound(kind) ? compoundLayout({ ...shape, text }) : undefined;
  const detail = (compound?.lines ?? (shape.imported?.geometry ? [] : shapeDetails(kind, w, h, shape.turn))).map(points =>
    `<path d="${pathData(points)}" fill="none" stroke="${stroke}" stroke-width="1.35"/>`).join("");
  const fontHeight = shape.fontSize * 1.24;
  const renderedLines = text.split("\n");
  const heading = kind === "heading";
  const annotationInset = annotationTextInset(kind);
  const alignment = shapeTextAlignment(shape);
  const textStart = alignment === "left" ? (annotationInset ? w * annotationInset : 8)
    : alignment === "right" ? w - 8 : w / 2;
  const frame = kind === "table" || kind === "window";
  const center = h * (isArchitecture(kind) ? .8 : kind === "document" ? .43 : kind === "actor" ? .94 : .5);
  const textMarkup = renderedLines.map((line, index) => {
    const first = index === 0;
    let y = center + (index - (renderedLines.length - 1) / 2) * fontHeight;
    if (heading) y = shapeHeadingSize(shape.fontSize) * .65 + 6 + index * fontHeight + (first ? 0 : 5);
    if (frame) y = first ? h * shapeHeaderHeight(kind) / 2
      : h * .61 + (index - renderedLines.length / 2) * fontHeight;
    const title = heading && first ? ` font-weight="${shapeHeaderBold(shape) ? 700 : 400}" font-size="${shapeHeadingSize(shape.fontSize)}"` : "";
    return `<tspan x="${textStart}" y="${y}"${title}>${escapeText(line)}</tspan>`;
  }).join("");
  let box = "";
  if (isSelected && !shape.groupId) {
    const padX = resizeAxis(w, zoom).pad, padY = resizeAxis(h, zoom).pad;
    box = `<rect class="selection-box" x="${-padX}" y="${-padY}" width="${w + 2*padX}" height="${h + 2*padY}" rx="${3*scale}" vector-effect="non-scaling-stroke"/>`;
  }
  const linking = Boolean(pending) || tool === "connect";
  // Keep the center draggable when a whole large diagram is fitted to the screen.
  const compact = Math.min(w,h) * zoom < 16;
  // Selection gives the border to resize handles. Linking restores the actual
  // ports, including custom ones, without changing the stored connections.
  const showPorts = linking
    ? hovered === id || pending?.id === id || (!pending && single)
    : placingPort ? single : !gesture && !painting && !compact && !isSelected && hovered === id;
  const connectionDots = showPorts ? shapeEndpoints(shape).map(anchor => {
    const { side, port } = anchor;
    const point = absolutePort(shape, side, port);
    const source = samePort(pending, anchor);
    const snap = samePort(candidate, anchor);
    const radius = compact ? Math.min(w,h) * .2 : (snap ? 5.5 : 4.5) * scale;
    const halo = snap ? `<circle class="port-halo" cx="${point.x - x}" cy="${point.y - y}" r="${9 * scale}" vector-effect="non-scaling-stroke"/>` : "";
    return halo + `<circle class="port${source ? " port-active" : ""}${snap ? " port-snap" : ""}" data-port="${side}" ${port === undefined ? "" : `data-custom-port="${port}"`} cx="${point.x - x}" cy="${point.y - y}" r="${radius}" vector-effect="non-scaling-stroke"/>`;
  }).join("") : "";
  const target = pending && candidate?.id === id;
  const content = compound ? drawCompoundRegions(shape, compound.regions, single) + mirror(detail) +
    `<rect class="compound-border" width="${w}" height="${h}" fill="none" stroke="${stroke}" stroke-width="1.35"/>` :
    shape.imported?.text ? mirror(detail) + drawImportedText(shape, text) :
    mirror(detail) + `<text fill="${shape.textColor}" font-size="${shape.fontSize}" font-weight="${shape.bold ? 700 : 400}"${shapeTextAttributes(shape)} text-anchor="${textAnchor[alignment]}" dominant-baseline="central"
      ${inlineId === id ? 'visibility="hidden"' : ""}>${textMarkup}</text>`;
  return `<g data-node="${id}" class="graph-node${available(diagram, shape) ? "" : " layer-locked"}${shape.locked ? " graph-locked" : ""}${target ? " graph-connection-target" : ""}" transform="translate(${x} ${y})" aria-label="${escapeText(text || (kind === "tablegrid" ? t("表格") : kind))}">${shape.rotation ? `<g transform="rotate(${shape.rotation} ${w/2} ${h/2})">` : ""}${mirror(outlinePath)}${content}${box}${shape.rotation ? "</g>" : ""}${connectionDots}</g>`;
}

function arrowMarker(arrow: ConnectorStyle["endArrow"]) {
  if (arrow === "none") return null;
  return arrow === "triangle" ? "url(#arrow)" : `url(#arrow-${arrow})`;
}

function drawLine(line: Connector, shapes: Map<number, Shape>, bridges: ReturnType<typeof bridgeIndex>) {
  const points = connectorPoints(line, shapes);
  if (points.length < 2) return { path: "", labels: "" };
  const style = connectorStyle(line);
  const path = connectorPath(points, style.route === "orthogonal" || style.route === "polyline" ? style.radius : 0, bridges(points, style));
  const hollow = style.body === "outline";
  const silhouette = hollow ? pathData(outlineConnector(points, style), true) : "";
  const selected = lineSelection === line.id;
  const dash = style.pattern === "dot" || style.pattern === "sparse-dot" ? [0.01, style.width * (style.pattern === "dot" ? 3 : 5.5)] :
    style.pattern === "dash" || style.flow ? [style.width * 4, style.width * 2.5] : [];
  const filters = [style.sketch ? "url(#edge-pencil)" : "", style.shadow ? "drop-shadow(0 2px 2px #24344966)" : ""].filter(Boolean);
  const marks = [
    ["marker-start", hollow && style.startArrow === "triangle" ? null : arrowMarker(style.startArrow)],
    ["marker-end", hollow && style.endArrow === "triangle" ? null : arrowMarker(style.endArrow)],
  ].map(([name, value]) => value ? ` ${name}="${value}"` : "").join("");
  const attributes = [
    ["stroke-dasharray", dash.length ? dash.join(" ") : null],
    ["visibility", style.visible ? null : "hidden"],
  ].map(([name, value]) => value ? ` ${name}="${value}"` : "").join("");
  const inlineStyle = [style.flow ? `--edge-flow-distance:${-dash.reduce((sum, length) => sum + length, 0)}px` : "",
    filters.length ? `filter:${filters.join(" ")}` : ""].filter(Boolean).join(";");
  const labels = connectorLabels(line).map(({ text, placement }) => {
    const label = connectorLabel(line, points, placement);
    const resolved = placement ?? style.labelPlacement;
    if (style.symbol === "mail" && (resolved === "auto" || resolved === "center")) label.y -= style.labelSize;
    const rows = text.split("\n");
    const labelText = rows.map((value, index) =>
      `<tspan x="${label.x}" y="${label.y + (index - (rows.length - 1) / 2) * style.labelSize * 1.2}">${escapeText(value)}</tspan>`).join("");
    const background = line.labelBackground;
    const halo = background ? ` style="stroke:${background.color};stroke-opacity:${1 - background.transparency}"` : "";
    return `<text class="edge-label"${halo} data-line-label="${placement ?? "middle"}" fill="${style.labelColor}" font-size="${style.labelSize}" font-weight="${style.labelBold ? 700 : 400}" font-style="${style.labelItalic ? "italic" : "normal"}"
      text-anchor="middle" dominant-baseline="central" ${label.angle ? `transform="rotate(${label.angle} ${label.x} ${label.y})"` : ""}>${labelText}</text>`;
  }).join("");
  const mail = style.symbol === "mail" && style.visible ? mailSymbol(connectorLabel(line, points, "center", true)) : undefined;
  const symbol = mail ? `<g class="edge-symbol" stroke="${line.stroke}" stroke-width="1.3">
    <path d="${pathData(mail.border, true)}" fill="white"/><path d="${pathData(mail.fold)}" fill="none"/></g>` : "";
  const stroke = `<path class="edge-path${style.flow ? " edge-flow" : ""}" d="${silhouette || path}" fill="${hollow ? "white" : "none"}" stroke="${line.stroke}"
    stroke-width="${hollow ? 1.4 : style.width}" stroke-linecap="round" stroke-linejoin="round"${attributes}${hollow ? "" : marks} style="${inlineStyle}"/>`;
  const extraMarks = hollow && marks && style.visible ?
    `<path class="edge-aux-markers" d="${path}" fill="none" stroke="${line.stroke}" stroke-opacity="0" stroke-width="1.8"${marks}/>` : "";
  const locked = available(diagram, line) ? "" : " layer-locked";
  return { path: `<g class="graph-edge${locked}${selected ? " edge-selected" : ""}${style.visible ? "" : " edge-hidden"}" data-edge="${line.id}" aria-label="${escapeText(line.text || t("连接线"))}">
    <path class="edge-hit" d="${path}" fill="none" stroke="transparent" stroke-width="${hollow ? Math.max(18, style.width * 2.5) : 15}" vector-effect="non-scaling-stroke"/>
    ${selected || !style.visible ? `<path class="edge-selection" d="${silhouette || path}" stroke-width="${hollow ? 5 : style.width + 4}" vector-effect="non-scaling-stroke"/>` : ""}
    ${stroke}${extraMarks}${symbol}
  </g>`, labels: labels ? `<g class="edge-labels${locked}" data-label-owner="${line.id}">${labels}</g>` : "" };
}

function drawEdgeControls(line: Connector, shapes: Map<number, Shape>) {
  const points = connectorPoints(line, shapes);
  if (points.length < 2) return "";
  const scale = 1 / zoom;
  const occupied = [points[0], points[points.length - 1]].map(point => ({ ...point, radius: 10 * scale }));
  for (const { placement } of connectorLabels(line)) {
    occupied.push({ ...connectorLabel(line, points, placement), radius: 11 * scale });
  }
  function placeControl(center: Point, radius: number, axes: ("x" | "y")[]) {
    const fits = ({ x, y }: Point) => occupied.every(item => Math.hypot(x - item.x, y - item.y) >= radius + item.radius);
    let location = center;
    // Offset nearby controls so every short segment and corner remains clickable.
    for (let distance = 13 * scale; !fits(location); distance += 8 * scale) {
      const options = axes.flatMap(axis => [1, -1].map(direction =>
        ({ ...center, [axis]: center[axis] + direction * distance })));
      location = options.find(fits) ?? center;
    }
    occupied.push({ ...location, radius });
    const leader = location === center ? "" : `<line class="edge-control-leader"
      x1="${center.x}" y1="${center.y}" x2="${location.x}" y2="${location.y}" vector-effect="non-scaling-stroke"/>`;
    return { leader, transform: `translate(${location.x} ${location.y})` };
  }
  let segments = "";
  let bends = "";
  const route = connectorStyle(line).route;
  if (route === "orthogonal") {
    segments = points.slice(1).map((end, index) => {
      const start = points[index];
      const horizontal = start.y === end.y;
      const center = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      const { leader, transform } = placeControl(center, 9 * scale, [horizontal ? "y" : "x"]);
      const kind = horizontal ? "horizontal" : "vertical";
      return leader + `<g class="edge-segment ${kind}" data-edge-segment="${index}" transform="${transform}">
      <circle class="edge-control-hit" r="${9 * scale}"/>
      <circle class="edge-segment-dot" r="${4.5 * scale}" vector-effect="non-scaling-stroke"/>
    </g>`;
    }).join("");
  }
  if (route === "orthogonal" || route === "polyline") {
    bends = points.slice(1, -1).map((point, index) => {
      const { leader, transform } = placeControl(point, 7 * scale, ["x", "y"]);
      return leader + `<g class="edge-bend" data-edge-bend="${index + 1}" transform="${transform}">
        <circle class="edge-control-hit" r="${7 * scale}"/>
        <rect class="edge-bend-dot" x="${-3.5 * scale}" y="${-3.5 * scale}" width="${7 * scale}" height="${7 * scale}"
          rx="${scale}" vector-effect="non-scaling-stroke"/>
      </g>`;
    }).join("");
  }
  const endControl = (point: Point, end: EdgeEnd) =>
    `<g class="edge-end ${line[end].point ? "free-end" : line[end].floating ? "floating-end" : ""}" data-edge-end="${end}" transform="translate(${point.x} ${point.y})">
      <circle class="edge-control-hit" r="${10 * scale}"/>
      <circle class="edge-end-dot" r="${6 * scale}" vector-effect="non-scaling-stroke"/>
      <circle class="edge-end-center" r="${2 * scale}"/>
    </g>`;
  return `<g data-edited-edge="${line.id}">${segments}${bends}${endControl(points[0], "from")}${endControl(points[points.length - 1], "to")}</g>`;
}

function centerView(point: Point) {
  fit = false;
  viewOrigin = { x:point.x - paper.clientWidth/zoom/2, y:point.y - paper.clientHeight/zoom/2 };
}

function renderView() {
  const { width, height } = paper.getBoundingClientRect();
  const { x, y } = viewOrigin;
  paper.setAttribute("viewBox", `${x} ${y} ${Math.max(1, width) / zoom} ${Math.max(1, height) / zoom}`);
  grid.setAttribute("x", String(x));
  grid.setAttribute("y", String(y));
  if (inlineId !== undefined) placeInlineEditor();
  if (!minimap.hidden) updateMap({ x,y, width:width/zoom, height:height/zoom });
}

const quickLabels = { left: "向左添加流程步骤", right: "向右添加流程步骤", top: "向上添加流程步骤", bottom: "向下添加流程步骤" };
const quickAngles = { left: 180, right: 0, top: -90, bottom: 90 };

function drawQuickControls(shape?: Shape) {
  if (!shape || Math.min(shape.width,shape.height) * zoom < 16 || painting || !available(diagram, shape) || shape.locked || drawsBelowConnectors(shape) || tool !== "select" || pending || gesture ||
      placingPort || inlineId !== undefined || nodeSelection.size > 1 || lineSelection !== undefined) return "";
  shape = rotatedBox(shape);
  return sides.map(side => {
    const direction = anchorDirection(side);
    const occupied = diagram.connectors.some(line => [line.from, line.to].some(end => end.id === shape.id && end.side === side));
    const nearHandle = nodeSelection.has(shape.id) && worldAnchor(shape, "top") === side;
    const offset = nearHandle ? 30 / zoom : occupied ? 16 / zoom : 0;
    const distance = nodeSelection.has(shape.id) ? 28 : 20;
    const x = shape.x + shape.width * (direction.x + 1) / 2 + direction.x * distance / zoom - Math.abs(direction.y) * offset;
    const y = shape.y + shape.height * (direction.y + 1) / 2 + direction.y * distance / zoom - Math.abs(direction.x) * offset;
    const label = t(quickLabels[side]);
    return `<g class="quick-add" data-quick="${side}" data-source="${shape.id}" role="button" aria-label="${label}"
      transform="translate(${x} ${y}) scale(${1/zoom}) rotate(${quickAngles[side]})">
      <title>${label}</title><circle r="10"/><path d="M-2.5 -4 2 0-2.5 4"/></g>`;
  }).join("");
}

function quickAdd(source: Shape, side: Side) {
  if (source.locked || gesture || drawsBelowConnectors(source)) return;
  const draft = createShape("process", nextId(diagram), { x: 0, y: 0 });
  Object.assign(draft, nextPosition(rotatedBox(source), side, draft, visibleDrawing(diagram).shapes.filter(item => !drawsBelowConnectors(item)).map(rotatedBox)));
  const line: Connector = { id: draft.id + 1, from: { id: source.id, side: worldAnchor(source, side, true) },
    to: { id: draft.id, side: opposite[side] }, stroke: "#647489", text: "" };
  hovered = undefined;
  lastClick = undefined;
  insertObjects({ shapes: [draft], connectors: [line] });
  const width = paper.clientWidth / zoom, height = paper.clientHeight / zoom;
  const pad = 36 / zoom;
  if (draft.x < viewOrigin.x + pad || draft.y < viewOrigin.y + pad ||
      draft.x + draft.width > viewOrigin.x + width - pad || draft.y + draft.height > viewOrigin.y + height - pad) {
    if (fit) fitPage();
    else {
      viewOrigin = { x: draft.x + (draft.width - width) / 2, y: draft.y + (draft.height - height) / 2 };
      renderView();
    }
  }
}

function groupMembers(nodes: Shape[]) {
  const groups = new Map<number, Shape[]>();
  for (const node of nodes) {
    if (!node.groupId) continue;
    if (!groups.has(node.groupId)) groups.set(node.groupId, []);
    groups.get(node.groupId)!.push(node);
  }
  return groups;
}

function drawResizeControls() {
  if (!nodeSelection.size) return "";
  const members = selectedShapes();
  const grouped = singleGroup(members);
  const multi = members.length > 1;
  const frame = rotationFrame(members);
  const { x, y, width, height, angle } = frame;
  const center = centerOf(frame);
  const { pad: padX, hit: hitWidth } = resizeAxis(width, zoom);
  const { pad: padY, hit: hitHeight } = resizeAxis(height, zoom);
  const border = multi ? `<rect class="${grouped ? "group-frame" : "multi-frame"}" x="${x-padX}" y="${y-padY}"
    width="${width+2*padX}" height="${height+2*padY}" rx="${3/zoom}" pointer-events="none" vector-effect="non-scaling-stroke"/>` : "";
  const wrap = (body: string) => angle ? `<g transform="rotate(${angle} ${center.x} ${center.y})">${body}</g>` : body;
  if (members.some(node => node.locked) || tool !== "select" || painting || pending || placingPort || inlineId !== undefined) {
    return wrap(border);
  }

  const size = 9 / zoom;
  const handles = multi && !grouped ? "" : grips.map((grip, index) => {
    const px = x + (grip.includes("w") ? -padX : grip.includes("e") ? width + padX : width / 2);
    const py = y + (grip.includes("n") ? -padY : grip.includes("s") ? height + padY : height / 2);
    const cursor = grips[(index + Math.round(angle / 45) + 8) % 8];
    const active = gesture?.kind === "resize" && gesture.grip === grip;
    return `<g class="resize-handle${active ? " resizing" : ""}" data-grip="${grip}" ${grouped ? "data-group-resize" : "data-resize"}="${members[0].id}"
      style="cursor:${cursor}-resize" transform="translate(${px} ${py})">
      <rect x="${-hitWidth/2}" y="${-hitHeight/2}" width="${hitWidth}" height="${hitHeight}" fill="transparent"/>
      <rect class="resize-square" x="${-size/2}" y="${-size/2}" width="${size}" height="${size}"
        rx="${1.5/zoom}" vector-effect="non-scaling-stroke" pointer-events="none"/>
    </g>`;
  }).join("");
  const label = t("拖动旋转，按住 Shift 每次旋转 15°");
  const dragging = gesture?.kind === "rotate";
  const control = `<g transform="translate(${center.x} ${y-padY}) scale(${1/zoom})">
    <path d="M0 -4V-18" class="rotation-stem"/>
    <g class="rotation-handle${dragging ? " turning" : ""}" data-rotate="true" transform="translate(0 -28) rotate(${-angle})"
      aria-label="${label}" role="button">
      <title>${label}</title><circle r="11"/>
      <path d="M4 -3a5 5 0 1 0 .7 5M4 -7v4H0"/>
      ${dragging ? `<g class="angle-readout" pointer-events="none"><rect x="16" y="-11" width="48" height="22" rx="5"/>
        <text x="40" y="4" text-anchor="middle">${Number(angle.toFixed(1))}°</text></g>` : ""}
    </g>
  </g>`;
  return wrap(border + handles + control);
}

function snapTargets(moving: Set<number>): LayoutBox[] {
  const shapes = visibleDrawing(diagram).shapes.filter(node => !moving.has(node.id) && !drawsBelowConnectors(node));
  const groups = groupMembers(shapes);
  const targets: LayoutBox[] = [];
  for (const node of shapes) {
    if (!node.groupId) targets.push(rotatedBox(node));
    else {
      const members = groups.get(node.groupId)!;
      if (node === members[0]) targets.push(bounds(members.map(rotatedBox)));
    }
  }
  return targets;
}

function drawGuides() {
  const guides = gesture?.kind === "move" ? gesture.guides : undefined;
  guideLayer.innerHTML = guides?.map(({ axis, at, start, end, gap }) => {
    if (gap === undefined) {
      const path = axis === "x" ? `M${at} ${start}V${end}` : `M${start} ${at}H${end}`;
      return `<path vector-effect="non-scaling-stroke" d="${path}"/>`;
    }
    const mid = (start + end) / 2, r = gap * zoom / 2;
    const horizontal = axis === "x";
    const text = String(Number(gap.toFixed(1)));
    const labelWidth = text.length * 7 + 9;
    return `<g class="gap-guide" transform="translate(${horizontal ? mid : at} ${horizontal ? at : mid}) scale(${1/zoom})">
      <path transform="rotate(${horizontal ? 0 : 90})" d="M${-r} -4v8M${-r} 0H${r}M${r} -4v8"/>
      <g transform="translate(${horizontal ? 0 : labelWidth/2+4} ${horizontal ? 12 : 0})">
        <rect x="${-labelWidth/2}" y="-8" width="${labelWidth}" height="16" rx="4"/>
        <text text-anchor="middle" dominant-baseline="central">${text}</text>
      </g></g>`;
  }).join("") ?? "";
}

// Keep the existing SVG tree during a large move. Only incident edges follow
// the pointer. The normal refresh on release reconciles all detours and jumps.
function movePreview(targets: MoveTargets) {
  const moving = new Set(targets.shapes.map(item => item.shape.id));
  const { shapes, connectors } = visibleDrawing(diagram);
  const map = new Map(shapes.map(node => [node.id, node]));
  const incident = connectors.filter(line => moving.has(line.from.id) || moving.has(line.to.id));
  const nodes = new Map<number, Element>();
  const edges = new Map<number, Element>();
  const labels = new Map<number, Element>();
  for (const element of layer.children) {
    const data = (element as SVGElement).dataset;
    if (data.node && moving.has(Number(data.node))) nodes.set(Number(data.node), element);
    if (data.edge) edges.set(Number(data.edge), element);
    if (data.labelOwner) labels.set(Number(data.labelOwner), element);
  }
  function replace(elements: Map<number, Element>, id: number, svg: string) {
    const previous = elements.get(id);
    if (!previous || !svg) return;
    previous.insertAdjacentHTML("afterend", svg);
    elements.set(id, previous.nextElementSibling!);
    previous.remove();
  }
  return () => {
    for (const [id, element] of nodes) {
      const node = map.get(id)!;
      element.setAttribute("transform", `translate(${node.x} ${node.y})`);
    }
    const bridges = bridgeIndex();
    for (const line of incident) {
      const svg = drawLine(line, map, bridges);
      replace(edges, line.id, svg.path);
      replace(labels, line.id, svg.labels);
    }
    groupControls.innerHTML = drawResizeControls();
    drawGuides();
  };
}

function renderCanvas() {
  const { shapes, connectors } = visibleDrawing(diagram);
  const bridges = bridgeIndex();
  layer.classList.toggle("paint-mode", painting);
  paper.classList.toggle("turning", gesture?.kind === "rotate");
  if (gesture?.kind !== "resize") paper.style.removeProperty("cursor");
  renderView();
  grid.style.display = showGrid ? "" : "none";
  const gridSpacing = gridStep * 2 ** Math.max(0, Math.ceil(Math.log2(7 / (gridStep * zoom))));
  gridPattern.setAttribute("width", String(gridSpacing));
  gridPattern.setAttribute("height", String(gridSpacing));
  const dotRadius = .72 / zoom;
  gridDot.setAttribute("cx", String(dotRadius * 1.5));
  gridDot.setAttribute("cy", String(dotRadius * 1.5));
  gridDot.setAttribute("r", String(dotRadius));
  paper.classList.toggle("connect-mode", tool === "connect" || Boolean(pending) || placingPort);
  const map = new Map(shapes.map(shape => [shape.id, shape]));
  const reconnecting = gesture?.kind === "link" && gesture.moved ? gesture.reconnect?.id : undefined;
  // Paint labels above every line's hit area so crossings cannot block dragging.
  const lines = connectors.filter(line => line.id !== reconnecting).map(line => drawLine(line, map, bridges));
  layer.innerHTML = shapes.filter(drawsBelowConnectors).sort(frameOrder).map(drawShape).join("") +
    lines.map(line => line.path).join("") + lines.map(line => line.labels).join("") +
    shapes.filter(shape => !drawsBelowConnectors(shape)).map(drawShape).join("");
  if (!minimap.hidden) updateMap({ ...viewOrigin, width:paper.clientWidth/zoom, height:paper.clientHeight/zoom }, true);
  if (!findPanel.hidden) highlightMatch();
  quickControls.innerHTML = drawQuickControls(hovered === undefined ? undefined : map.get(hovered));
  groupControls.innerHTML = drawResizeControls();
  if (gesture?.kind === "move") gesture.movePreview = undefined;
  drawGuides();
  const activeLine = selectedLine();
  edgeControls.innerHTML = activeLine && !pending && !placingPort ? drawEdgeControls(activeLine, map) : "";
  selectionRange.toggleAttribute("hidden", gesture?.kind !== "marquee" || !gesture.moved);
  renderPreview();
  get("empty-message").hidden = !!(shapes.length || connectors.length || pending);
  const percent = zoom < .01 ? Number((zoom * 100).toPrecision(2)) : Math.round(zoom * 100);
  zoomLabel.textContent = `${percent}%`;
  zoomLabel.setAttribute("aria-label", t("当前缩放 {percent}%，点击恢复实际大小", { percent }));
  slider.value = String(zoom * 100);
}

function renderPreview() {
  layer.querySelectorAll(".port-floating").forEach(port => port.classList.remove("port-floating"));
  if (!pending || !preview) {
    connectionPreview.toggleAttribute("hidden", true);
    return;
  }
  const reconnect = gesture?.kind === "link" ? gesture.reconnect : undefined;
  const line = reconnect && diagram.connectors.find(item => item.id === reconnect.id);
  const other = candidate ?? freeEnd(preview);
  const reverse = reconnect?.end === "from";
  const mode = line ? connectorStyle(line).route : pending.point && other.point ? "straight" : "orthogonal";
  const route = { from: reverse ? other : pending, to: reverse ? pending : other,
    style: { ...line?.style, route: mode }, waypoints: line?.waypoints };
  const shapes = shapeMap();
  const points = connectorPoints(route, shapes);
  if (pending.floating || candidate?.floating) {
    const resolved = resolveEnds(route, shapes);
    for (const key of ["from", "to"] as const) {
      if (!resolved || !route[key].floating) continue;
      const { id, side } = resolved[key];
      layer.querySelector(`[data-node="${id}"] [data-port="${side}"]:not([data-custom-port])`)?.classList.add("port-floating");
    }
  }
  connectionPreview.setAttribute("d", connectorPath(points, mode === "orthogonal" || mode === "polyline" ? line?.style?.radius ?? 0 : 0));
  const ends = line && connectorStyle(line);
  for (const [attribute, marker] of [["marker-start", ends && arrowMarker(ends.startArrow)],
    ["marker-end", ends ? arrowMarker(ends.endArrow) : "url(#arrow)"]]) {
    if (marker) connectionPreview.setAttribute(attribute!, marker);
    else connectionPreview.removeAttribute(attribute!);
  }
  connectionPreview.toggleAttribute("hidden", false);
  connectionPreview.classList.toggle("connector-preview-snapped", Boolean(candidate));
}

function syncFind() {
  matches = findText(diagram, findQuery.value, findCase.checked);
  if (findIndex >= matches.length) findIndex = 0;
  const hit = matches[findIndex];
  get("find-count").textContent = matches.length ? `${findIndex+1} / ${matches.length}` : "0 / 0";
  get("find-info").textContent = hit?.field.locked ? t("此项已锁定") : "";
  for (const button of findPanel.querySelectorAll<HTMLButtonElement>("button[data-action]")) {
    const action = button.dataset.action;
    if (action === "find-close") continue;
    button.disabled = !hit || (action === "replace-one" && hit.field.locked) ||
      (action === "replace-all" && !matches.some(item => !item.field.locked));
  }
}

function highlightMatch(center = false) {
  const field = matches[findIndex]?.field;
  findMarker.setAttribute("hidden", "");
  if (!field || gesture) return;
  const selector = field.label ? `[data-label-owner="${field.id}"] [data-line-label="${field.label}"]`
    : `[data-node="${field.id}"] ${field.region ? `[data-compound-region="${field.region}"]` : ".node-outline"}`;
  const element = layer.querySelector(selector);
  if (!element) return;
  const box = element.getBoundingClientRect();
  const start = logicalPoint({clientX:box.x,clientY:box.y});
  const width = box.width / zoom, height = box.height / zoom;
  if (center) {
    const target = { x:start.x + width/2, y:start.y + height/2 };
    if (zoom < .65) {
      zoom = 1;
      centerView(target);
      renderCanvas();
      return;
    }
    centerView(target);
    renderView();
  }
  const pad = 4 / zoom;
  findMarker.setAttribute("x",String(start.x-pad));
  findMarker.setAttribute("y",String(start.y-pad));
  findMarker.setAttribute("width",String(width+pad*2));
  findMarker.setAttribute("height",String(height+pad*2));
  findMarker.removeAttribute("hidden");
}

function openFind() {
  finishText(true);
  setTool("select");
  findPanel.hidden = false;
  findIndex = 0;
  syncFind();
  highlightMatch(true);
  updateControls();
  findQuery.focus();
  findQuery.select();
}
function closeFind() {
  findPanel.hidden = true;
  matches = [];
  findMarker.setAttribute("hidden","");
  updateControls();
  viewport.focus({ preventScroll:true });
}
function navigateMatch(step: number) {
  if (matches.length) findIndex = (findIndex+step+matches.length)%matches.length;
  syncFind();
  highlightMatch(true);
}
function replaceFound(all: boolean) {
  if (gesture) return;
  syncFind();
  const hit = matches[findIndex];
  if (!hit || (!all && hit.field.locked)) return;
  let count = 0;
  change(() => {
    count = replaceHits(all ? matches : [hit], replacement.value);
    if (all) findIndex = 0;
  });
  if (!all && matches.length) {
    // Skip matches inside the newly inserted text, including self-replacements.
    const { id, region, label } = hit.field;
    const after = hit.start + replacement.value.length;
    const next = matches.findIndex(({field,start}, i) => i >= findIndex &&
      (field.id !== id || field.region !== region || field.label !== label || start >= after));
    findIndex = Math.max(0,next);
    syncFind();
  }
  highlightMatch(true);
  if (all || count) get("find-info").textContent = t("已替换 {count} 处", {count});
}
findQuery.addEventListener("input", () => { findIndex = 0; navigateMatch(0); });
findCase.addEventListener("change", () => { findIndex = 0; navigateMatch(0); });
findPanel.addEventListener("keydown", e => {
  if (e.isComposing || e.key !== "Enter" || e.target instanceof HTMLButtonElement) return;
  e.preventDefault();
  if (e.target === replacement) replaceFound(false);
  else navigateMatch(e.shiftKey ? -1 : 1);
});
mapView.addEventListener("wheel", e => {
  e.preventDefault();
  if (!gesture) setZoom(zoom * Math.exp(-clamp(e.deltaY,-200,200)*.002));
}, {passive:false});

function refresh(withInspector = true) {
  if (document.activeElement !== title) title.value = vsdxFilename(filename);
  renderPageTabs();
  if (!findPanel.hidden) syncFind();
  renderCanvas();
  if (withInspector) renderInspector();
  updateControls();
}

function snapshot() {
  return structuredClone(diagram);
}

function remember(previous: Diagram) {
  lastClick = undefined;
  if (JSON.stringify(previous) === JSON.stringify(diagram)) return;
  undo.push(previous);
  if (undo.length > 100) undo.shift();
  redo.length = 0;
}

function change(edit: () => void, withInspector = true) {
  keyboardMove = undefined;
  const previous = snapshot();
  edit();
  remember(previous);
  refresh(withInspector);
}

function history(reverse: boolean) {
  keyboardMove = undefined;
  cancelRouteEdit();
  cancelMarquee();
  const past = reverse ? undo : redo;
  const next = past.pop();
  if (!next) {
    refresh();
    return;
  }
  // A different page may have claimed an older name since this history entry.
  if (next.title !== diagram.title && pageNameTaken(next.title)) next.title = diagram.title;
  (reverse ? redo : undo).push(diagram);
  lastClick = undefined;
  diagram = next;
  setSelection();
  clearConnection();
  hovered = undefined;
  placingPort = false;
  if (fit) fitPage();
  refresh();
}

function renderPageTabs() {
  const names = drawings().map(page => page.title);
  const key = JSON.stringify([pageIndex, names]);
  if (key === tabKey) return;
  tabKey = key;
  pageTabs.innerHTML = names.map((name, index) =>
    `<button type="button" data-page="${index}" aria-current="${index === pageIndex ? "page" : "false"}"
      title="${escapeText(name)}">${escapeText(name)}</button>`).join("");
  pageTabs.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function activatePage(index: number) {
  findIndex = 0;
  painting = false;
  const next = pages[index];
  pageIndex = index;
  diagram = next.drawing;
  undo = next.undo;
  redo = next.redo;
  setSelection();
  lastClick = hovered = undefined;
  clearConnection();
  placingPort = false;
  tool = "select";
  fit = next.view?.fit ?? true;
  if (fit || !next.view) fitPage();
  else {
    zoom = next.view.zoom;
    viewOrigin = next.view.origin;
  }
  refresh();
  viewport.focus({ preventScroll: true });
}

function leavePage() {
  finishText(true);
  colorPalette.close();
  contextMenu.close();
  pages[pageIndex] = { activeLayer: pages[pageIndex].activeLayer, drawing: diagram, undo, redo, view: { zoom, origin: viewOrigin, fit } };
}

function pageNameTaken(name: string) {
  return drawings().some((item, i) => i !== pageIndex && item.title.toLowerCase() === name.toLowerCase());
}

function pageAction(action: string) {
  if (gesture || busy) return;
  if (action === "edit-page") {
    pageName.value = diagram.title;
    pageName.setCustomValidity("");
    pageDialog.querySelector<HTMLButtonElement>('[data-action="delete-page"]')!.disabled = pages.length === 1;
    pageDialog.showModal();
    pageName.select();
    return;
  }
  if (action === "delete-page") {
    if (pages.length < 2 || !window.confirm(t("删除页面「{name}」？此操作无法撤销。", { name: diagram.title }))) return;
    pageDialog.close();
    pages.splice(pageIndex, 1);
    activatePage(Math.min(pageIndex, pages.length - 1));
    return;
  }
  pageDialog.close();
  leavePage();
  const duplicate = action === "duplicate-page";
  const next = duplicate ? snapshot() : newDiagram();
  const names = new Set(drawings().map(item => item.title.toLowerCase()));
  let number = duplicate ? 1 : pages.length + 1;
  do {
    next.title = duplicate ? `${diagram.title.slice(0, 88)} (${number++})` : t("第 {n} 页", { n: number++ });
  } while (names.has(next.title.toLowerCase()));
  pages.splice(pageIndex + 1, 0, pageState(next));
  activatePage(pageIndex + 1);
}

pageTabs.addEventListener("click", event => {
  const tab = (event.target as Element).closest<HTMLElement>("[data-page]");
  if (!tab || gesture || busy) return;
  const index = Number(tab.dataset.page);
  if (index !== pageIndex) {
    leavePage();
    activatePage(index);
  }
});
pageTabs.addEventListener("dblclick", event => {
  if ((event.target as Element).closest("[data-page]")) pageAction("edit-page");
});
pageName.addEventListener("input", () => pageName.setCustomValidity(""));
get("page-form").addEventListener("submit", event => {
  event.preventDefault();
  const name = pageName.value.trim();
  if (!name || pageNameTaken(name)) {
    pageName.setCustomValidity(t("请输入不重复的页面名称"));
    pageName.reportValidity();
    return;
  }
  pageDialog.close();
  change(() => { diagram.title = name; });
  viewport.focus({ preventScroll: true });
});

function replaceDiagram(next: Diagram | Diagram[], fromFile: boolean, fileName?: string) {
  cancelRouteEdit();
  cancelMarquee();
  if (gesture?.kind === "pan") {
    if (paper.hasPointerCapture(gesture.pointer)) paper.releasePointerCapture(gesture.pointer);
    gesture = undefined;
    paper.classList.remove("panning");
  }
  pages = (Array.isArray(next) ? next : [next]).map(pageState);
  filename = fileName || pages[0].drawing.title;
  hasFile = fromFile;
  activatePage(0);
  saved = fileState();
  updateControls();
}

function allowReplace() {
  return !dirty() || window.confirm(t("当前图形有未保存的更改。要继续吗？"));
}

function fitPage() {
  fit = true;
  const { width, height } = paper.getBoundingClientRect();
  const bounds = drawingBounds(visibleDrawing(diagram));
  if (bounds) {
    zoom = Math.min(1, Math.max(width - 104, width * .65, 1) / Math.max(bounds.width, 1),
      Math.max(height - 104, height * .65, 1) / Math.max(bounds.height, 1));
    viewOrigin = { x: bounds.x + (bounds.width - width / zoom) / 2, y: bounds.y + (bounds.height - height / zoom) / 2 };
  } else {
    zoom = 1;
    viewOrigin = { x: (diagram.width - width) / 2, y: (diagram.height - height) / 2 };
  }
  renderCanvas();
}

function setZoom(next: number, pivot?: { clientX: number; clientY: number }) {
  fit = false;
  const bounds = paper.getBoundingClientRect();
  const point = logicalPoint(pivot ?? { clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 });
  const scale = clamp(next, Math.min(.01, zoom), 2);
  const ratio = zoom / scale;
  viewOrigin = { x: point.x - (point.x - viewOrigin.x) * ratio, y: point.y - (point.y - viewOrigin.y) * ratio };
  zoom = scale;
  renderCanvas();
}

function showNotice(message: string, error = false) {
  const notice = get("notice");
  notice.innerHTML = icon(error ? "page" : "check", 18) + `<span>${escapeText(t(message))}</span>`;
  notice.classList.toggle("error", error);
  notice.hidden = false;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, error ? 5500 : 2600);
}

function safeFilename(title: string) {
  return title.replace(/[\\/:*?"<>|]/g, "-").trim() || t("未命名流程图");
}

function vsdxFilename(name: string) {
  return `${name}.vsdx`;
}

function filenameStem(name: string) {
  return name.trim().replace(/\.vsdx$/i, "").trim();
}

async function saveFile() {
  if (busy) return;
  busy = true;
  updateControls();
  const toSave = structuredClone(drawings());
  const name = filename;
  try {
    const bytes = await writeVsdx(toSave);
    const blob = new Blob([Uint8Array.from(bytes)], { type: vsdxMime });
    download(blob, vsdxFilename(safeFilename(name)));
    saved = JSON.stringify([name, toSave]);
    hasFile = true;
    showNotice("VSDX 文件已生成");
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "无法保存 VSDX。", true);
  } finally {
    busy = false;
    updateControls();
  }
}

async function openFile(file: File) {
  if (busy || !allowReplace()) return;
  const openingFrom = fileState();
  busy = true;
  updateControls();
  try {
    const next = await readVsdx(await file.arrayBuffer());
    if (openingFrom !== fileState() && !allowReplace()) return;
    replaceDiagram(next, true, filenameStem(file.name));
    showNotice("已打开 VSDX 文件");
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "无法打开 VSDX。", true);
  } finally {
    busy = false;
    updateControls();
  }
}

function logicalPoint(event: { clientX: number; clientY: number }): Point {
  const bounds = paper.getBoundingClientRect();
  return { x: viewOrigin.x + (event.clientX - bounds.left) / zoom, y: viewOrigin.y + (event.clientY - bounds.top) / zoom };
}

function snap(number: number) {
  return snapGrid ? Math.round(number / gridStep) * gridStep : Math.round(number);
}

function insertionPoint(): Point {
  const bounds = viewport.getBoundingClientRect();
  const center = logicalPoint({ clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 });
  const shape = selectedShape();
  if (!shape) return center;
  const next = { x: shape.x + shape.width / 2 + gridStep * 3, y: shape.y + shape.height / 2 + gridStep * 3 };
  return next.x >= viewOrigin.x && next.x <= viewOrigin.x + bounds.width / zoom &&
    next.y >= viewOrigin.y && next.y <= viewOrigin.y + bounds.height / zoom ? next : center;
}

function addShape(kind: ShapeKind, center = insertionPoint()) {
  const draft = createShape(kind, nextId(diagram), center, kind === "text" ? t("文本") : undefined);
  draft.x = snap(draft.x);
  draft.y = snap(draft.y);
  insertShape(draft);
}

function insertOnLine(line: Connector, kind: ShapeKind, at: Point) {
  if (!available(diagram, line)) return;
  const id = nextId(diagram);
  const node = createShape(kind, id, at);
  const split = splitLine(line, shapeMap(), at, node, id + 1);
  if (!split) return showNotice("没有足够空间插入节点", true);
  change(() => {
    clearConnection();
    tool = "select";
    diagram.shapes.push(node);
    diagram.connectors.splice(diagram.connectors.indexOf(line), 1, split.first, split.second);
    setSelection([node.id]);
  });
  if (split.shifted) showNotice("原线段空间不足，节点已放在旁边");
  viewport.focus({ preventScroll: true });
}

function insertObjects({ shapes, connectors }: Objects) {
  if (!assignLayer([...shapes, ...connectors])) return;
  painting = false;
  change(() => {
    tool = "select";
    clearConnection();
    placingPort = false;
    for (const shape of shapes) {
      const foreground = isFrame(shape.kind) ? diagram.shapes.findIndex(item => !isFrame(item.kind)) : -1;
      if (foreground < 0) diagram.shapes.push(shape);
      else diagram.shapes.splice(foreground, 0, shape);
    }
    diagram.connectors.push(...connectors);
    setSelection(shapes.map(shape => shape.id));
    selectedRegion = undefined;
  });
  viewport.focus({ preventScroll: true });
}

function insertShape(draft: Shape) {
  insertObjects({ shapes: [draft], connectors: [] });
}

function internalConnectors(ids: ReadonlySet<number>) {
  return diagram.connectors.filter(line => available(diagram, line) && ids.has(line.from.id) && ids.has(line.to.id));
}

function captureMove(shapes: Shape[]): MoveTargets {
  const unlocked = shapes.filter(shape => available(diagram, shape) && !shape.locked);
  const ids = new Set(unlocked.map(shape => shape.id));
  for (const lane of unlocked.filter(shape => isFrame(shape.kind))) {
    const { body } = compoundLayout(lane);
    if (!body) continue;
    for (const item of diagram.shapes) {
      if (available(diagram, item) && !item.locked && insideLane(lane, body, item)) ids.add(item.id);
    }
  }
  const included = expandSelection(diagram.shapes, ids);
  return {
    shapes: diagram.shapes.filter(shape => included.has(shape.id) && available(diagram, shape) && !shape.locked).map(shape => ({ shape, origin: { x: shape.x, y: shape.y } })),
    routes: internalConnectors(included).flatMap(line => line.waypoints?.length ? [{ line, points: line.waypoints }] : []),
  };
}

function rotationTargets() {
  const nodes = selectedShapes();
  if (!nodes.length || nodes.some(node => node.locked || !available(diagram, node))) return;
  const ids = new Set(captureMove(nodes).shapes.map(({ shape }) => shape.id));
  return { frame: rotationFrame(nodes), ids };
}

function finishRotation(previous: Diagram) {
  remember(previous);
  // Keep the pivot under the pointer unless the new bounds would clip the selection.
  if (!fit) return;
  const box = bounds(selectedShapes().map(rotatedBox));
  const margin = 50 / zoom;
  if (box.x < viewOrigin.x + margin || box.y < viewOrigin.y + margin ||
      box.x + box.width > viewOrigin.x + paper.clientWidth / zoom - margin ||
      box.y + box.height > viewOrigin.y + paper.clientHeight / zoom - margin) fitPage();
}

function turnSelection(degrees: number, absolute = false) {
  if (gesture) return;
  const selection = rotationTargets();
  if (!selection) return;
  const { frame, ids } = selection;
  const delta = absolute ? degrees - frame.angle : degrees;
  if (!delta) {
    const field = inspector.querySelector<HTMLInputElement>('[data-field="rotation"]');
    if (field) field.value = String(frame.angle);
    return;
  }
  clearConnection();
  const previous = snapshot();
  rotateSelection(diagram, previous, ids, centerOf(frame), delta);
  finishRotation(previous);
  refresh();
  viewport.focus({ preventScroll: true });
}

function moveTargets(targets: MoveTargets, dx: number, dy: number) {
  for (const { shape, origin } of targets.shapes) {
    shape.x = origin.x + dx;
    shape.y = origin.y + dy;
  }
  for (const { line, points } of targets.routes) {
    line.waypoints = points.map(point => ({ x: point.x + dx, y: point.y + dy }));
  }
}

// Keep each group or swimlane together as a single alignment target.
function layoutRoots() {
  const nodes = editableShapes();
  const claimed = new Set<number>();
  const roots = [];
  const groups = groupMembers(nodes);
  for (const node of [...nodes.filter(item => isFrame(item.kind)), ...nodes]) {
    if (claimed.has(node.id)) continue;
    const members = node.groupId ? groups.get(node.groupId)! : [node];
    const targets = members.some(item => isFrame(item.kind))
      ? captureMove(members).shapes.map(item => item.shape) : members;
    for (const item of targets) claimed.add(item.id);
    roots.push({ ...bounds(members.map(rotatedBox)), targets });
  }
  return roots;
}

function arrange(action: LayoutAction) {
  const shape = selectedShape();
  if (shape && !shape.locked && action !== "distribute-x" && action !== "distribute-y") {
    const area = { x: viewOrigin.x + 24 / zoom, y: viewOrigin.y + 24 / zoom,
      width: (paper.clientWidth - 48) / zoom, height: (paper.clientHeight - 48) / zoom };
    const box = rotatedBox(shape);
    const { axis, value } = alignmentPosition(box, area, action);
    change(() => moveShape(shape, { ...shape, [axis]: Math.round(value - box[axis] + shape[axis]) }));
    return;
  }
  const nodes = layoutRoots();
  const offsets = layoutOffsets(nodes, action, equalGaps);
  if (!offsets) return showNotice("间距不足，请拉开两端图形或改用中心分布", true);
  if (!offsets.size) return;
  const shifts = new Map<number, Point>();
  for (const [root, delta] of offsets) {
    for (const shape of root.targets) shifts.set(shape.id, delta);
  }
  change(() => applyShifts(shifts));
}

function applyShifts(shifts: Map<number, Point>) {
  for (const shape of diagram.shapes) {
    const delta = shifts.get(shape.id);
    if (delta) { shape.x += delta.x; shape.y += delta.y; }
  }
  for (const line of diagram.connectors) {
    const a = shifts.get(line.from.id), b = shifts.get(line.to.id);
    if (available(diagram, line) && line.waypoints && a && b && a.x === b.x && a.y === b.y) {
      line.waypoints = line.waypoints.map(p => ({ x: p.x + a.x, y: p.y + a.y }));
    }
  }
}

function laneRegions() {
  return visibleDrawing(diagram).shapes.filter(item => isFrame(item.kind)).flatMap(lane => {
    const { regions, body } = compoundLayout(lane);
    if (!body) return [];
    if (lane.kind === "container") return [{ lane, x:lane.x, y:lane.y + body.y, width:lane.width, height:lane.height - body.y }];
    return regions.filter(region => region.key !== "title").map(r => lane.kind === "swimlane"
      ? { lane, x: lane.x + body.x, y: lane.y + r.y, width: lane.width - body.x, height: r.height }
      : { lane, x: lane.x + r.x, y: lane.y + body.y, width: r.width, height: lane.height - body.y });
  });
}

function layoutDiagram(horizontal: boolean) {
  if (gesture) return;
  const groups = groupMembers(diagram.shapes);
  const lanes = laneRegions().sort((a,b) => a.width*a.height - b.width*b.height);
  const partitions = new Map<typeof lanes[number] | undefined, Unit[]>();
  const fixed: Shape[][] = [];
  for (const item of diagram.shapes) {
    const members = item.groupId ? groups.get(item.groupId)! : [item];
    if (members[0] !== item) continue;
    if (members.some(member => !available(diagram, member) || member.locked || drawsBelowConnectors(member)) ||
        (nodeSelection.size > 1 && !nodeSelection.has(item.id))) {
      if (!drawsBelowConnectors(item)) fixed.push(members);
      continue;
    }
    // Pack a rotated lane along its own axes, then project translations back to the page.
    let box = bounds(members.map(rotatedBox));
    const lane = lanes.find(area => {
      const local = bounds(members.map(node => laneBox(area.lane, node)));
      if (local.x < area.x - .01 || local.y < area.y - .01 ||
          local.x + local.width > area.x + area.width + .01 || local.y + local.height > area.y + area.height + .01) return false;
      box = local;
      return true;
    });
    if (!partitions.has(lane)) partitions.set(lane, []);
    partitions.get(lane)!.push({ ...box, members });
  }
  const shifts = new Map<number, Point>();
  const singles = new Map<number, { node: Shape; lane?: LayoutBox }>();
  const visible = visibleDrawing(diagram);
  const frames = visible.shapes.filter(item => isFrame(item.kind));
  for (const [lane, items] of partitions) {
    const obstacles = fixed.map(group => bounds(group.map(node => lane ? laneBox(lane.lane, node) : rotatedBox(node))));
    if (!lane) obstacles.push(...frames.map(rotatedBox));
    else for (const frame of frames) {
      if (frame === lane.lane) continue;
      const box = laneBox(lane.lane, frame);
      if (box.x >= lane.x && box.y >= lane.y && box.x + box.width <= lane.x + lane.width &&
          box.y + box.height <= lane.y + lane.height) obstacles.push(box);
    }
    const positions = autoLayout(items, visible.connectors, horizontal, obstacles, lane, layoutSettings);
    for (const [unit, point] of positions) {
      const delta = rotate({ x: point.x - unit.x, y: point.y - unit.y }, lane?.lane.rotation);
      for (const member of unit.members) shifts.set(member.id, delta);
      if (unit.members.length === 1) singles.set(unit.members[0].id, { node: unit.members[0], lane });
    }
  }
  if (!shifts.size) return showNotice("请选择至少两个可移动的图形，并确保布局空间足够");
  change(() => {
    applyShifts(shifts);
    for (const line of diagram.connectors) {
      const from = singles.get(line.from.id), to = singles.get(line.to.id);
      const source = from?.node, target = to?.node;
      if (!available(diagram, line) || !source || !target || source === target || source.rotation || target.rotation || source.flipX || source.flipY || target.flipX || target.flipY || line.waypoints?.length || line.from.port !== undefined || line.to.port !== undefined ||
          connectorStyle(line).route !== "orthogonal" || !sides.includes(line.from.side as Side) || !sides.includes(line.to.side as Side)) continue;
      const dx = target.x + target.width / 2 - source.x - source.width / 2;
      const dy = target.y + target.height / 2 - source.y - source.height / 2;
      const crossLane = from.lane !== to.lane;
      const across = crossLane ? Math.abs(dy) < (source.height + target.height) / 2 : horizontal;
      const reversed = !crossLane && (across ? dx < 0 : dy < 0);
      // Return edges approach both nodes from the outside of the flow.
      if (reversed) {
        line.from.side = line.to.side = across ? (dy >= 0 ? "top" : "bottom") : (dx > 0 ? "left" : "right");
      } else {
        const side = across ? (dx > 0 ? "right" : "left") : (dy > 0 ? "bottom" : "top");
        line.from.side = side;
        line.to.side = opposite[side];
      }
    }
  });
  if (fit || nodeSelection.size < 2) fitPage();
  viewport.focus({ preventScroll: true });
}

function moveShape(shape: Shape, position: Point) {
  moveTargets(captureMove([shape]), position.x - shape.x, position.y - shape.y);
}

function moveWithKeyboard(key: string, direction: Point, step: number, repeat: boolean) {
  // A held key shares the original positions and one undo entry.
  let previous: Diagram | undefined;
  if (!repeat || keyboardMove?.key !== key) {
    keyboardMove = undefined;
    const targets = captureMove(selectedShapes());
    if (!targets.shapes.length) return;
    previous = snapshot();
    keyboardMove = { key, targets, x: 0, y: 0 };
  }
  keyboardMove.x += direction.x * step;
  keyboardMove.y += direction.y * step;
  moveTargets(keyboardMove.targets, keyboardMove.x, keyboardMove.y);
  if (previous) remember(previous);
  refresh();
}

function changeShapes(edit: (shape: Shape) => void, withInspector = true) {
  const nodes = editableShapes();
  if (nodes.length) change(() => nodes.forEach(edit), withInspector);
}

function connect(from: Endpoint, to: Endpoint) {
  if (samePort(from, to)) { refresh(); return; }
  const duplicate = diagram.connectors.find(line => samePort(line.from, from) && samePort(line.to, to));
  if (duplicate) {
    setSelection([], duplicate.id);
    refresh();
    return;
  }
  const id = nextId(diagram);
  const line: Connector = { id, from, to, text: "", stroke: "#647489" };
  if (from.point && to.point) line.style = { route: "straight" };
  if (!assignLayer([line])) return;
  change(() => {
    diagram.connectors.push(line);
    tool = "select";
    setSelection([], id);
  });
}

function hit(event: { clientX: number; clientY: number }) {
  return document.elementFromPoint(event.clientX, event.clientY);
}

function samePort(a: Endpoint | undefined, b: Endpoint | undefined) {
  if (!a || !b) return a === b;
  if (a.point || b.point) return a.point?.x === b.point?.x && a.point?.y === b.point?.y;
  if (a.floating || b.floating) return a.id === b.id && !!a.floating === !!b.floating;
  return a.id === b.id && a.side === b.side && a.port === b.port;
}

function shapeEndpoints(shape: Shape): Endpoint[] {
  const id = shape.id;
  return [...defaultAnchors.map(side => ({ id, side })),
    ...(shape.customPorts ?? []).map(({ side }, port) => ({ id, side, port }))];
}

function nodeId(target: Element | null) {
  return Number(target?.closest<SVGGElement>("[data-node]")?.dataset.node) || undefined;
}

function endpoint(target: Element | null, point: Point): Endpoint | undefined {
  const direct = nodeId(target);
  const shape = diagram.shapes.find(item => item.id === (direct ?? hovered));
  if (!shape || (!direct && (!target || !paper.contains(target)))) return undefined;
  const attributes = target?.closest<SVGElement>("[data-port]")?.dataset;
  const side = defaultAnchors.find(value => value === attributes?.port);
  if (side) {
    return { id: shape.id, side, ...(attributes?.customPort !== undefined && { port: Number(attributes.customPort) }) };
  }

  // Keep the last hovered shape available just beyond its border, within screen-space snapping distance.
  const shortSide = Math.min(shape.width, shape.height);
  let distance = shortSide * zoom < 16 ? shortSide * .32 : 11 / zoom;
  let nearest: Endpoint | undefined;
  for (const anchor of shapeEndpoints(shape)) {
    const position = absolutePort(shape, anchor.side, anchor.port);
    const nextDistance = Math.hypot(point.x - position.x, point.y - position.y);
    if (nextDistance < distance) {
      nearest = anchor;
      distance = nextDistance;
    }
  }
  if (nearest || !direct) return nearest;
  return { id: shape.id, side: "right", floating: true };
}

function clearConnection() {
  pending = undefined;
  preview = undefined;
  candidate = undefined;
  if (gesture?.kind === "link") {
    if (paper.hasPointerCapture(gesture.pointer)) paper.releasePointerCapture(gesture.pointer);
    gesture = undefined;
  }
}

function cancelRouteEdit() {
  if (gesture?.kind !== "route-edit" && gesture?.kind !== "line-drag") return;
  diagram = gesture.previous;
  if (paper.hasPointerCapture(gesture.pointer)) paper.releasePointerCapture(gesture.pointer);
  gesture = undefined;
}

function cancelMarquee() {
  if (gesture?.kind !== "marquee") return false;
  const { pointer, nodes, line, region } = gesture;
  gesture = undefined;
  setSelection(nodes, line);
  selectedRegion = region;
  if (paper.hasPointerCapture(pointer)) paper.releasePointerCapture(pointer);
  return true;
}

// Hover changes only anchor decorations and the quick-create overlay. Preserve
// unrelated SVG nodes, routing, label positions and the active pointer capture.
function refreshHover(previous?: number) {
  let current: Shape | undefined;
  for (const id of new Set([previous, hovered])) {
    if (!id) continue;
    const shape = diagram.shapes.find(node => node.id === id);
    const element = layer.querySelector(`[data-node="${id}"]`);
    if (!shape || !element) continue;
    element.outerHTML = drawShape(shape);
    if (id === hovered) current = shape;
  }
  quickControls.innerHTML = drawQuickControls(current);
  if (pending) renderPreview();
}

function trackPointer(target: Element | null, point: Point, repaint = false) {
  const linking = Boolean(pending) || tool === "connect";
  const anchor = linking ? endpoint(target, point) : undefined;
  let nextHover = anchor?.id ?? nodeId(target);
  if (!linking && hovered !== undefined && nextHover !== hovered && quickControls.childElementCount) {
    const last = diagram.shapes.find(item => item.id === hovered);
    const previous = last && rotatedBox(last);
    const under = nextHover === undefined ? undefined : diagram.shapes.find(item => item.id === nextHover);
    // A swimlane or connector can sit between the outline and the arrow.
    if (previous && (!under || drawsBelowConnectors(under)) &&
        point.x >= previous.x - 39 / zoom && point.x <= previous.x + previous.width + 39 / zoom &&
        point.y >= previous.y - 39 / zoom && point.y <= previous.y + previous.height + 39 / zoom) nextHover = hovered;
  }
  const nextCandidate = anchor && !samePort(anchor, pending) ? anchor : undefined;
  const previous = hovered;
  const changed = previous !== nextHover || !samePort(candidate, nextCandidate);
  hovered = nextHover;
  candidate = nextCandidate;
  preview = pending && target && viewport.contains(target) ? point : undefined;
  if (repaint) renderCanvas();
  else if (changed) refreshHover(previous);
  else if (pending) renderPreview();
  updateConnectionStatus();
}

function setTool(next: typeof tool) {
  painting = false;
  keyboardMove = undefined;
  cancelRouteEdit();
  cancelMarquee();
  tool = next;
  clearConnection();
  placingPort = false;
  refresh();
}

function placeInlineEditor() {
  const shape = diagram.shapes.find(item => item.id === inlineId);
  if (!shape) return;
  const region = inlineRegion && isCompound(shape.kind)
    ? compoundLayout(shape).regions.find(region => region.key === inlineRegion) : undefined;
  const block = shape.imported?.text;
  const bounds = textBox(shape, region ?? (block ? {
    x: block.x * shape.width, y: block.y * shape.height, width: block.width * shape.width, height: block.height * shape.height,
  } : { x: 0, y: 0, width: shape.width, height: shape.height }));
  const center = isArchitecture(shape.kind) ? .8 : .5;
  const offset = block?.vertical === "top" ? block.margins.top : Math.max(0, bounds.height * center - shape.fontSize - 7);
  inlineEditor.style.transformOrigin = `${(shape.width/2 - bounds.x)*zoom}px ${(shape.height/2 - bounds.y - offset)*zoom}px`;
  inlineEditor.style.transform = shape.rotation ? `rotate(${shape.rotation}deg)` : "";
  inlineEditor.style.left = `${(shape.x + bounds.x - viewOrigin.x) * zoom}px`;
  inlineEditor.style.top = `${(shape.y + bounds.y - viewOrigin.y + offset) * zoom}px`;
  inlineEditor.style.width = `${Math.max(45, bounds.width * zoom)}px`;
  inlineEditor.style.height = region || block ? `${Math.max(30, Math.min(54, bounds.height * zoom))}px` : "";
  inlineEditor.style.textAlign = shapeTextAlignment(shape);
  inlineEditor.style.fontFamily = shapeFontFamily(shape.fontFamily);
  inlineEditor.style.fontWeight = selectedTextBold(shape) ? "700" : "400";
  inlineEditor.style.color = shape.textColor;
  inlineEditor.style.fontStyle = shape.italic ? "italic" : "";
  inlineEditor.style.textDecoration = shape.underline ? "underline" : "";
  inlineEditor.style.fontSize = `${Math.max(11, shape.fontSize * zoom)}px`;
}

function beginText(shape: Shape) {
  if (shape.locked) return;
  const region = activeRegion(shape);
  inlineId = shape.id;
  inlineRegion = region?.key;
  inlineEditor.hidden = false;
  inlineEditor.value = region?.text ?? shape.text;
  inlineEditor.setAttribute("aria-label", region?.label ?? t("编辑图形文字"));
  placeInlineEditor();
  inlineEditor.focus({ preventScroll: true });
  inlineEditor.select();
  renderCanvas();
}

function finishText(commit: boolean) {
  if (inlineId === undefined) return;
  const shape = diagram.shapes.find(item => item.id === inlineId);
  const region = inlineRegion;
  inlineId = undefined;
  inlineRegion = undefined;
  inlineEditor.hidden = true;
  const original = shape && region ? compoundLayout(shape).regions.find(item => item.key === region)?.text : shape?.text;
  if (commit && shape && original !== inlineEditor.value) change(() => {
    if (region) setCompoundText(shape, region, inlineEditor.value);
    else shape.text = inlineEditor.value;
  });
  else renderCanvas();
}

function cloneShape(source: Shape, center?: Point) {
  const clone = structuredClone(source);
  clone.id = nextId(diagram);
  clone.x = center ? snap(center.x - clone.width / 2) : source.x + gridStep * 2;
  clone.y = center ? snap(center.y - clone.height / 2) : source.y + gridStep * 2;
  delete clone.locked;
  setGroupPath(clone, []);
  insertShape(clone);
}

function selectionObjects(includeContents = true): Objects {
  const shapes = selectedShapes();
  const ids = new Set(nodeSelection);
  if (includeContents && shapes.some(shape => shape.kind === "container")) {
    for (const { shape } of captureMove(shapes).shapes) ids.add(shape.id);
  }
  return { shapes: diagram.shapes.filter(shape => ids.has(shape.id)), connectors: internalConnectors(ids) };
}

function cloneObjects(source: Objects, center?: Point) {
  if (!source.shapes.length) return;
  // Offset past the original frame so moving a copy cannot pick up the original children.
  const container = source.shapes.find(shape => shape.kind === "container");
  const placeBeside = !center && container && diagram.shapes.some(shape =>
    shape.kind === "container" && shape.x === container.x && shape.y === container.y);
  if (placeBeside) {
    const box = bounds(source.shapes.map(rotatedBox));
    const next = nextPosition(box, "right", box, visibleDrawing(diagram).shapes.map(rotatedBox));
    center = { x: next.x + box.width / 2, y: next.y + box.height / 2 };
  }
  if (source.shapes.length === 1 && !source.connectors.length) {
    cloneShape(source.shapes[0], center);
    if (placeBeside) fitPage();
    return;
  }
  const left = Math.min(...source.shapes.map(shape => shape.x));
  const top = Math.min(...source.shapes.map(shape => shape.y));
  const right = Math.max(...source.shapes.map(shape => shape.x + shape.width));
  const bottom = Math.max(...source.shapes.map(shape => shape.y + shape.height));
  const dx = center ? snap(center.x - (right - left) / 2) - left : gridStep * 2;
  const dy = center ? snap(center.y - (bottom - top) / 2) - top : gridStep * 2;
  const { shapes, connectors } = structuredClone(source);
  assignGroups(diagram.shapes, shapes);
  let id = nextId(diagram);
  const ids = new Map<number, number>();
  for (const shape of shapes) {
    ids.set(shape.id, id);
    shape.id = id++;
    shape.x += dx;
    shape.y += dy;
    delete shape.locked;
  }
  for (const line of connectors) {
    line.id = id++;
    line.from.id = ids.get(line.from.id)!;
    line.to.id = ids.get(line.to.id)!;
    if (line.waypoints) line.waypoints = line.waypoints.map(point => ({ x: point.x + dx, y: point.y + dy }));
  }
  insertObjects({ shapes, connectors });
  if (placeBeside) fitPage();
}

function removeSelection(cut = false) {
  cancelRouteEdit();
  const removed = new Set(selectedShapes().filter(shape => !shape.locked).map(shape => shape.id));
  if (!removed.size && lineSelection === undefined) return;
  if (diagram.connectors.some(line => !available(diagram, line) && (removed.has(line.from.id) || removed.has(line.to.id)))) {
    return showNotice("关联连线在隐藏或锁定的图层，请先显示并解锁该层", true);
  }
  change(() => {
    if (cut) clipboard = structuredClone(selectionObjects(false));
    diagram.shapes = diagram.shapes.filter(shape => !removed.has(shape.id));
    diagram.connectors = diagram.connectors.filter(line => line.id !== lineSelection && !removed.has(line.from.id) && !removed.has(line.to.id));
    setSelection([...nodeSelection].filter(id => !removed.has(id)));
  });
}

function switchOption(field: "showGrid" | "snapGrid" | "smartGuides" | "equalGaps", value: boolean) {
  if (field === "showGrid") showGrid = value;
  else if (field === "smartGuides") smartGuides = value;
  else if (field === "equalGaps") equalGaps = value;
  else snapGrid = value;
  refresh();
}

function applyConnectorStyle(line: Connector, patch: Partial<ConnectorStyle>) {
  const defaults = connectorStyle({ ...line, style: undefined });
  const style = { ...line.style, ...patch };
  for (const key of Object.keys(patch) as (keyof ConnectorStyle)[]) {
    if (style[key] === defaults[key]) delete style[key];
  }
  if (Object.keys(style).length) line.style = style;
  else delete line.style;
  if (patch.labelPlacement !== undefined || patch.labelFollowsLine !== undefined) delete line.importedLabel;
}

function toggleTextStyle(field: "bold" | "italic" | "underline") {
  const active = editableShapes().every(shape => field === "bold" ? selectedTextBold(shape) : !!shape[field]);
  changeShapes(shape => applyShapeTextStyle(shape, { [field]: !active }));
}

function runAction(action: string, point?: Point) {
  const shape = selectedShape();
  const line = selectedLine();
  const layout = [...alignActions, ...distributeActions].find(item => item.action === action);
  if (layout) return arrange(layout.action);
  if (action.startsWith("color-") && nodeSelection.size) {
    const color = colors[Number(action.slice(6))];
    if (color) changeShapes(shape => {
      if (!supportsShapeFill(shape)) return;
      shape.fill = color.fill;
      shape.stroke = color.stroke;
      delete shape.fillHidden;
      delete shape.strokeHidden;
    });
    return;
  }
  switch (action) {
    case "add-page":
    case "edit-page":
    case "duplicate-page":
    case "delete-page": pageAction(action); break;
    case "close-page": pageDialog.close(); break;
    case "demos": demoDialog.showModal(); break;
    case "close-demos": demoDialog.close(); break;
    case "new": if (allowReplace()) replaceDiagram(newDiagram(), false); break;
    case "open": fileInput.click(); break;
    case "export": exportImage(paper, layer, safeFilename(pages.length > 1 ? filename + "-" + diagram.title : filename), imageSelection()); break;
    case "save": void saveFile(); break;
    case "layout-down":
    case "layout-right": layoutDiagram(action === "layout-right"); break;
    case "select": setTool("select"); break;
    case "connect": setTool("connect"); break;
    case "undo": history(true); break;
    case "redo": history(false); break;
    case "select-all":
      tool = "select";
      clearConnection();
      placingPort = false;
      setSelection(diagram.shapes.map(shape => shape.id));
      refresh();
      break;
    case "copy": if (nodeSelection.size) { clipboard = structuredClone(selectionObjects()); updateControls(); showNotice("已复制图形"); } break;
    case "paste":
      if (clipboard) cloneObjects(clipboard, point ?? (shape && !clipboard.shapes.some(item => item.kind === "container") ? insertionPoint() : undefined));
      break;
    case "group": changeGroup(true); break;
    case "ungroup": changeGroup(false); break;
    case "duplicate": cloneObjects(selectionObjects()); break;
    case "delete": removeSelection(); break;
    case "bold":
      if (line) change(() => { applyConnectorStyle(line, { labelBold: !connectorStyle(line).labelBold }); });
      else toggleTextStyle("bold");
      break;
    case "italic":
      if (line) change(() => { applyConnectorStyle(line, { labelItalic: !connectorStyle(line).labelItalic }); });
      else toggleTextStyle("italic");
      break;
    case "underline": toggleTextStyle("underline"); break;
    case "text-align-left": changeShapes(shape => setShapeTextAlignment(shape, "left")); break;
    case "text-align-center": changeShapes(shape => setShapeTextAlignment(shape, "center")); break;
    case "text-align-right": changeShapes(shape => setShapeTextAlignment(shape, "right")); break;
    case "rotate-arrow": changeShapes(shape => {
      rotateArrow(shape, diagram);
      clearConnection();
    }); break;
    case "front":
    case "back":
      if (nodeSelection.size) change(() => {
        const moving = editableShapes();
        const rest = diagram.shapes.filter(item => !nodeSelection.has(item.id) || item.locked);
        diagram.shapes = action === "front" ? [...rest, ...moving] : [...moving, ...rest];
      });
      break;
    case "copy-image":
      void copyImage();
      break;
    case "edit-text":
      if (shape) beginText(shape);
      if (line) {
        connectorTab = "text";
        showProperties();
        inspector.querySelector("textarea")?.focus();
      }
      break;
    case "edit-link":
    case "edit-fields":
      if (shape && !shape.locked) editShapeDetails(action === "edit-link" ? "link" : "fields", shape, details => {
        changeShapes(target => Object.assign(target, details));
      });
      break;
    case "open-link":
      if (shape?.link) window.open(shape.link, "_blank", "noopener,noreferrer");
      break;
    case "find":
    case "find-close":
      if (gesture) break;
      if (action === "find-close" || !findPanel.hidden) closeFind();
      else openFind();
      break;
    case "find-next": navigateMatch(1); break;
    case "find-prev": navigateMatch(-1); break;
    case "replace-one":
    case "replace-all": replaceFound(action === "replace-all"); break;
    case "map":
    case "map-close":
      minimap.hidden = action === "map-close" || !minimap.hidden;
      if (!minimap.hidden) updateMap({ ...viewOrigin, width:paper.clientWidth/zoom, height:paper.clientHeight/zoom }, true);
      updateControls();
      viewport.focus({ preventScroll:true });
      break;
    case "layers":
    case "shortcuts":
      if (gesture) return;
      setTool("select");
      if (action === "layers") renderLayers();
      else toolsDialog.innerHTML = shortcutPanel();
      toolsDialog.showModal();
      break;
    case "close-tools": toolsDialog.close(); break;
    case "cut":
      if (nodeSelection.size && editableShapes().length === nodeSelection.size) {
        removeSelection(true);
      }
      break;
    case "rotate": turnSelection(90); break;
    case "rotate-left": turnSelection(-90); break;
    case "reset-rotation": turnSelection(0, true); break;
    case "painter":
    case "copy-style":
      if (action === "painter" && painting) return setTool("select");
      if (shape) {
        const { fill, stroke, fillHidden, strokeHidden, textColor, fontSize, bold, italic, underline, fontFamily } = shape;
        clipboardStyle = { fill, stroke, fillHidden, strokeHidden, textColor, fontSize, bold, italic, underline, fontFamily, textAlign: shapeTextAlignment(shape) };
        linePaint = undefined;
      } else if (line) {
        const { route, avoid, labelPlacement, labelFollowsLine, ...style } = connectorStyle(line);
        linePaint = { stroke: line.stroke, style };
        clipboardStyle = undefined;
      } else break;
      if (action === "painter") {
        setTool("select");
        painting = true;
        refresh();
        showNotice("点击同类对象应用样式，按住 Shift 连续刷，Esc 退出");
      } else showNotice("已复制样式");
      break;
    case "paste-style":
      if (line && linePaint) {
        const { stroke, style } = linePaint;
        change(() => {
          line.stroke = stroke;
          applyConnectorStyle(line, style);
        });
      } else if (clipboardStyle && !line) {
        const { fill, stroke, fillHidden, strokeHidden, fontFamily, textAlign, italic, underline, ...characters } = clipboardStyle;
        changeShapes(target => {
          Object.assign(target, { fill, stroke, fillHidden, strokeHidden, fontFamily });
          setShapeTextAlignment(target, textAlign);
          applyShapeTextStyle(target, { ...characters, italic: Boolean(italic), underline: Boolean(underline) });
        });
      }
      break;
    case "add-port":
      if (shape && !shape.locked) {
        setTool("select");
        placingPort = true;
        refresh();
      }
      break;
    case "lock":
      if (shape) change(() => {
        if (shape.locked) delete shape.locked;
        else shape.locked = true;
      });
      break;
    case "reverse":
      if (line) change(() => {
        [line.from, line.to] = [line.to, line.from];
        [line.startText, line.endText] = [line.endText, line.startText];
        if (line.labelOffsets) [line.labelOffsets.start, line.labelOffsets.end] = [line.labelOffsets.end, line.labelOffsets.start];
        line.waypoints?.reverse();
        if (line.importedLabel) {
          line.importedLabel.along = 1 - line.importedLabel.along;
          line.importedLabel.offset *= -1;
        }
      });
      break;
    case "reset-labels":
      if (line) change(() => { delete line.labelOffsets; delete line.importedLabel; });
      break;
    case "insert-step":
      if (line && point) insertOnLine(line, "process", point);
      break;
    case "add-bend":
    case "remove-bend":
      if (line && point) change(() => {
        const points = connectorPoints(line, shapeMap());
        if (action === "add-bend") addBend(line, points, point);
        else if (contextBend !== undefined) removeBend(line, points, contextBend);
      });
      break;
    case "reset-route":
      if (line?.waypoints?.length) change(() => { delete line.waypoints; });
      break;
    case "line-front":
    case "line-back":
      if (line) change(() => {
        diagram.connectors = diagram.connectors.filter(item => item !== line);
        if (action === "line-front") diagram.connectors.push(line);
        else diagram.connectors.unshift(line);
      });
      break;
    case "scratchpad":
      if (shape) {
        const category = shapeLibrary.querySelector<HTMLDetailsElement>('[data-category="scratchpad"]');
        if (category) category.open = true;
        openCategories.add("scratchpad");
        updateScratchpad(() => { scratchpad.push(structuredClone(shape)); });
        showNotice("已添加到便签本");
      }
      break;
    case "properties": showProperties(); break;
    case "grid": switchOption("showGrid", !showGrid); break;
    case "inspector":
      showInspector = !showInspector;
      inspector.hidden = !showInspector;
      viewport.parentElement!.classList.toggle("no-inspector", !showInspector);
      if (fit) fitPage();
      updateControls();
      break;
    case "zoom-in": setZoom(zoom * 1.2); break;
    case "zoom-out": setZoom(zoom / 1.2); break;
    case "zoom-reset": setZoom(1); break;
    case "fit": fitPage(); break;
  }
}

function showProperties() {
  if (!showInspector) runAction("inspector");
  renderInspector();
  updateControls();
  inspector.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
}

function imageSelection() {
  if (!nodeSelection.size && lineSelection === undefined) return;
  const edges = lineSelection === undefined ? internalConnectors(nodeSelection).map(line => line.id) : [lineSelection];
  return { nodes: nodeSelection, edges: new Set(edges) };
}

async function copyImage() {
  try {
    await copyDrawingImage(paper, layer, imageSelection());
    showNotice("图像已复制到剪贴板");
  } catch {
    showNotice("无法复制图像。请检查浏览器的剪贴板权限。", true);
  }
}

const contextMenu = createContextMenu(viewport, (action, point) => runAction(action, logicalPoint({ clientX: point.x, clientY: point.y })));

function openContextMenu(point: Point) {
  const shape = selectedShape();
  const line = selectedLine();
  const locked = Boolean(shape?.locked);
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const item = (action: string, label: string, icon: Icon, disabled = false, shortcut?: string): MenuAction =>
    ({ action, label, icon, disabled, shortcut });
  const paste = item("paste", "粘贴", "paste", !clipboard, shortcut + "V");
  const image = item("copy-image", "复制为图像", "image", !hasContent());
  const remove = item("delete", "删除", "delete", locked || (nodeSelection.size > 1 && !selectedShapes().some(shape => !shape.locked)), "Del");
  const text = item("edit-text", "编辑文字", "line", locked, "F2 / Enter");
  const properties = item("properties", "更多设置", "pane", false, "/");
  const turns = [item("rotate", "顺时针转 90°", "rotate", false, "R"), item("rotate-left", "逆时针转 90°", "rotate", false, "Shift+R"),
    item("reset-rotation", "旋转角度归零", "resetAngle")];
  if (nodeSelection.size > 1) {
    contextMenu.show([
      [item("copy", "复制", "copy", false, shortcut + "C"), paste, item("duplicate", "创建副本", "duplicate"), remove],
      groupActions().map(entry => ({ ...entry, shortcut: shortcut + (entry.action === "group" ? "G" : "Shift+G") })),
      [image, { ...item("arrange", "排列", "front"), children: [...multiActions(), ...(selectedShapes().some(node => node.locked) ? [] : turns)] }, properties],
    ], point);
  } else if (shape) {
    contextMenu.show([
      [item("copy", "复制", "copy", false, shortcut + "C"), paste, item("duplicate", "创建副本", "duplicate"), remove],
      [image],
      [text, item("edit-link", "编辑链接…", "link", locked),
        ...(shape.link ? [item("open-link", "打开链接", "link")] : []),
        item("edit-fields", "数据字段…", "grid", locked)],
      [item("copy-style", "复制样式", "fill"), item("paste-style", "粘贴样式", "paste", locked || !clipboardStyle),
        item("add-port", "添加连接点", "port", locked),
        { ...item("arrange", "排列", "front", locked), children: [...arrangementActions, ...turns] },
        item("lock", locked ? "解锁" : "锁定", locked ? "unlock" : "lock")],
      [item("scratchpad", "添加到便签本", "library"), properties],
    ], point);
  } else if (line) {
    const bendAction = contextBend !== undefined ? item("remove-bend", "删除折点", "delete")
      : item("add-bend", "添加折点", "plus", connectorStyle(line).route === "curve");
    contextMenu.show([[remove], [item("insert-step", "插入处理节点", "plus"), bendAction],
      [image, text, item("reverse", "反转方向", "reverse"),
      item("reset-route", "恢复自动走线", "connector", !line.waypoints?.length)], [item("copy-style", "复制样式", "painter"), item("paste-style", "粘贴样式", "paste", !linePaint), properties]], point);
  } else {
    contextMenu.show([[paste, item("undo", "撤销", "undo", !undo.length), item("redo", "重做", "redo", !redo.length)],
      [item("select-all", "全选图形", "cursor", !diagram.shapes.length, shortcut + "A")],
      [image, item("fit", "适应全部图形", "fit"), item("grid", showGrid ? "隐藏网格" : "显示网格", "grid")], [item("layers", "图层", "layers"), properties]], point);
  }
}

app.addEventListener("click", event => {
  const button = (event.target as Element).closest<HTMLButtonElement>("button");
  if (!button || button.disabled) return;
  if (button.dataset.demo) {
    const demo = demos.find(item => item.id === button.dataset.demo);
    if (demo && !busy && allowReplace()) {
      demoDialog.close();
      replaceDiagram(demo.create(), false);
      viewport.focus({ preventScroll: true });
    }
  } else if (button.dataset.connectorTab) {
    connectorTab = button.dataset.connectorTab as ConnectorTab;
    renderInspector();
    updateControls();
  } else if (button.dataset.connectorPreset) {
    const line = selectedLine();
    const preset = linePresets.find(option => option.id === button.dataset.connectorPreset);
    if (line && preset) change(() => {
      applyConnectorStyle(line, { ...preset.style, visible: true });
      if (preset.labels) line.text ||= t("说明");
      if (preset.labels === "ends") {
        line.startText ||= t("起点");
        line.endText ||= t("终点");
        applyConnectorStyle(line, { labelPlacement: "center" });
      }
    });
  } else if (button.dataset.connectorColor) {
    const line = selectedLine();
    if (line) change(() => { line.stroke = button.dataset.connectorColor!; });
  } else if (button.dataset.removeTemplate !== undefined) {
    updateScratchpad(() => { scratchpad.splice(Number(button.dataset.removeTemplate), 1); });
  } else if (button.dataset.template !== undefined) {
    const template = scratchpad[Number(button.dataset.template)];
    if (template) cloneShape(template, insertionPoint());
  } else if (button.dataset.shape) addShape(button.dataset.shape as ShapeKind);
  else if (button.dataset.ribbonColor) openRibbonColor(button, button.dataset.ribbonColor as ColorField);
  else if (button.dataset.action) runAction(button.dataset.action);
});

app.addEventListener("change", event => {
  const input = event.target as HTMLInputElement;
  if (input === title) {
    filename = filenameStem(title.value).slice(0, 100) || t("未命名流程图");
    updateControls();
    title.value = vsdxFilename(filename);
    return;
  }
  if (input.dataset.binding) {
    const line = selectedLine();
    const end = input.dataset.binding as EdgeEnd;
    if (!line || line[end].point) return;
    const ends = resolveEnds(line, shapeMap());
    if (!ends) return;
    change(() => {
      line[end] = input.value === "floating" ? { id: line[end].id, side: line[end].side, floating: true } : ends[end];
    });
    return;
  }
  if (input.dataset.connectorStyle) {
    const field = input.dataset.connectorStyle;
    const line = selectedLine();
    if (!line) return;
    const value = input.type === "checkbox" ? input.checked : input.type === "number" ? input.valueAsNumber : input.value;
    const patch = readConnectorStyle({ [field]: value });
    if (!Object.keys(patch).length) {
      renderInspector();
      updateControls();
      return;
    }
    change(() => { applyConnectorStyle(line, patch); });
    return;
  }
  if (input.id === ribbonSize.id) {
    if (input.value !== "" && Number.isFinite(Number(input.value))) applySelectedFontSize(Number(input.value));
    return;
  }
  const field = input.dataset.field;
  if (!field) return;
  const shape = selectedShape();
  const line = selectedLine();
  if (shape?.locked) return;
  if (field === "rankGap" || field === "branchGap") {
    if (Number.isFinite(input.valueAsNumber)) layoutSettings[field] = clamp(Math.round(input.valueAsNumber), 12, 600);
    input.value = String(layoutSettings[field]);
  } else if (field === "reduceCrossings") {
    layoutSettings.reduceCrossings = input.checked;
  } else if (field === "spacingGuides") {
    spacingGuides = input.checked;
  } else if (field === "showGrid" || field === "snapGrid" || field === "smartGuides" || field === "equalGaps") {
    switchOption(field, input.checked);
  } else if (field === "text" && (shape || line)) {
    change(() => { (shape ?? line)!.text = input.value; }, false);
  } else if (field === "compoundText" && shape) {
    const region = activeRegion(shape);
    if (region) change(() => setCompoundText(shape, region.key, input.value), false);
  } else if (line && (field === "startText" || field === "endText")) {
    change(() => {
      if (input.value) line[field] = input.value;
      else delete line[field];
    }, false);
  } else if (field === "stroke" || field === "fill" || field === "textColor") {
    applySelectedColor(field, input.value);
  } else if (field === "fontFamily") {
    const value = input.value;
    changeShapes(shape => {
      if (isShapeFont(value)) shape.fontFamily = value;
      else delete shape.fontFamily;
    });
  } else if (input.value !== "" && Number.isFinite(input.valueAsNumber)) {
    const value = clamp(input.valueAsNumber, input.min ? Number(input.min) : -Infinity, input.max ? Number(input.max) : Infinity);
    if (shape && (field === "tableRows" || field === "tableColumns" || field === "laneCount")) {
      const data = compoundData(shape);
      const count = Math.round(value);
      if (data && "cells" in data && field !== "laneCount") changeShapes(shape => {
        shape.compound = resizeTable(data.cells, field === "tableRows" ? count : data.cells.length,
          field === "tableColumns" ? count : data.cells[0].length);
      });
      else if (data && "lanes" in data && field === "laneCount") changeShapes(shape => { shape.compound = resizeLanes(data.lanes, count); });
    } else if (field === "pageWidth" || field === "pageHeight") {
      change(() => {
        if (field === "pageWidth") diagram.width = value;
        else diagram.height = value;
      });
    }
    else if (field === "rotation" && nodeSelection.size) {
      turnSelection(value % 360, true);
    }
    else if (shape && (field === "x" || field === "y")) {
      changeShapes(shape => moveShape(shape, { ...shape, [field]: value }));
    } else if (field === "fontSize") {
      applySelectedFontSize(value);
      input.value = String(value);
    } else if (shape && (field === "width" || field === "height")) {
      changeShapes(shape => { shape[field] = value; });
      input.value = String(value);
    }
  } else {
    renderInspector();
    updateControls();
  }
});

languagePicker.addEventListener("change", () => {
  const next = languagePicker.value;
  if (!isLanguage(next)) return;
  finishText(true);
  colorPalette.close();
  contextMenu.close();
  get("notice").hidden = true;
  setLanguage(next, true);
  localizeChrome();
  colorPalette.localize();
  renderPalette(libraryQuery);
  refresh();
});

title.addEventListener("keydown", event => { if (event.key === "Enter") title.blur(); });
get("ribbon").addEventListener("scroll", () => colorPalette.close());
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  fileInput.value = "";
  if (file) void openFile(file);
});
shapeSearch.addEventListener("input", () => {
  renderPalette(shapeSearch.value.trim().toLowerCase().replaceAll("甬道", "泳道"));
  shapeLibrary.scrollTop = 0;
});
libraryIndex.addEventListener("click", event => {
  const id = (event.target as Element).closest<HTMLButtonElement>("[data-category-link]")?.dataset.categoryLink;
  if (!id) return;
  if (libraryQuery) {
    shapeSearch.value = "";
    renderPalette();
  }
  const category = get<HTMLDetailsElement>(`category-${id}`);
  category.open = true;
  libraryIndex.open = false;
  const heading = category.querySelector("summary")!;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: "nearest" });
});
slider.addEventListener("input", () => setZoom(Number(slider.value) / 100));
paper.addEventListener("wheel", event => {
  event.preventDefault();
  if (gesture) return;
  const distance = (event.deltaY || event.deltaX) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 240 : 1);
  if (distance) setZoom(zoom * Math.exp(-clamp(distance, -320, 320) * .002), event);
}, { passive: false });

shapeLibrary.addEventListener("dragstart", event => {
  const button = (event.target as Element).closest<HTMLButtonElement>("[data-shape], [data-template]");
  if (!button || !event.dataTransfer) return;
  if (button.dataset.shape) event.dataTransfer.setData("application/x-flow-shape", button.dataset.shape);
  else event.dataTransfer.setData("application/x-flow-template", button.dataset.template!);
  event.dataTransfer.effectAllowed = "copy";
  viewport.classList.add("drag-ready");
});
function edgeAt(target: Element) {
  const data = target.closest<SVGElement>("[data-edge], [data-edited-edge], [data-label-owner]")?.dataset;
  return Number(data?.edge ?? data?.editedEdge ?? data?.labelOwner) || undefined;
}

function lineAtDrop(event: DragEvent) {
  if (event.altKey || !event.dataTransfer?.types.includes("application/x-flow-shape")) return;
  const id = edgeAt(event.target as Element);
  if (!id) return;
  const line = diagram.connectors.find(item => item.id === id && available(diagram, item));
  if (line && nearestSegment(connectorPoints(line, shapeMap()), logicalPoint(event)).distance <= 14 / zoom) return line;
}

function clearDropTarget() {
  layer.querySelector(".split-target")?.classList.remove("split-target");
}
viewport.addEventListener("dragleave", clearDropTarget);
shapeLibrary.addEventListener("dragend", () => {
  clearDropTarget();
  viewport.classList.remove("drag-ready");
});
viewport.addEventListener("dragover", event => {
  clearDropTarget();
  const line = lineAtDrop(event);
  if (line) layer.querySelector(`[data-edge="${line.id}"]`)?.classList.add("split-target");
  if (event.dataTransfer?.types.some(type => ["application/x-flow-shape", "application/x-flow-template", "Files"].includes(type))) event.preventDefault();
});
viewport.addEventListener("drop", event => {
  const kind = event.dataTransfer?.getData("application/x-flow-shape");
  const entry = event.dataTransfer?.getData("application/x-flow-template");
  const template = entry ? scratchpad[Number(entry)] : undefined;
  const file = event.dataTransfer?.files[0];
  viewport.classList.remove("drag-ready");
  if (shapeTypes.some(item => item.kind === kind)) {
    event.preventDefault();
    clearDropTarget();
    const target = lineAtDrop(event);
    if (target && !isFrame(kind!)) insertOnLine(target, kind as ShapeKind, logicalPoint(event));
    else addShape(kind as ShapeKind, logicalPoint(event));
  } else if (template) {
    event.preventDefault();
    cloneShape(template, logicalPoint(event));
  } else if (file) {
    event.preventDefault();
    void openFile(file);
  }
});

viewport.addEventListener("contextmenu", event => {
  const target = event.target as Element;
  if (target.closest("textarea, .canvas-widget")) return;
  event.preventDefault();
  if (gesture?.kind === "marquee") return;
  const id = nodeId(target);
  const edge = edgeAt(target);
  const bend = target.closest<SVGElement>("[data-edge-bend]");
  contextBend = bend ? Number(bend.dataset.edgeBend) : undefined;
  finishText(true);
  cancelRouteEdit();
  clearConnection();
  placingPort = false;
  if (id === undefined || !nodeSelection.has(id)) setSelection(id === undefined ? [] : [id], edge);
  const region = regionOnTarget(target);
  selectedRegion = id !== undefined && nodeSelection.size === 1 && region ? { id, key: region } : undefined;
  refresh();
  openContextMenu({ x: event.clientX, y: event.clientY });
});

function startEdgeEdit(control: SVGElement, pointer: number, position: Point) {
  const line = selectedLine();
  if (!line) return;
  const end = control.dataset.edgeEnd as EdgeEnd | undefined;
  tool = "select";
  if (end) {
    const from = line[end === "from" ? "to" : "from"];
    pending = from;
    candidate = undefined;
    preview = undefined;
    gesture = { kind: "link", pointer, position, from, reconnect: { id: line.id, end }, moved: false };
  } else {
    const handle = control.dataset.edgeBend === undefined ? "segment" : "bend";
    const index = Number(control.dataset.edgeBend ?? control.dataset.edgeSegment);
    const points = connectorPoints(line, new Map(visibleDrawing(diagram).shapes.map(shape => [shape.id, shape])));
    gesture = { kind: "route-edit", handle, pointer, position, id: line.id, index, points, previous: snapshot(), moved: false };
  }
  paper.setPointerCapture(pointer);
  renderCanvas();
  updateControls();
}

function moveRouteControl(active: Extract<Gesture, { kind: "route-edit" }>, point: Point) {
  const line = diagram.connectors.find(item => item.id === active.id);
  if (!line) return;
  const start = active.points[active.index];
  const dx = point.x - active.position.x;
  const dy = point.y - active.position.y;
  const horizontal = start.y === active.points[active.index + 1].y;
  const distance = active.handle === "bend" ? Math.hypot(dx, dy) : Math.abs(horizontal ? dy : dx);
  if (!active.moved && distance < 4 / zoom) return;
  active.moved = true;
  const next = {
    x: Math.abs(dx) < 1 / zoom ? start.x : snap(start.x + dx),
    y: Math.abs(dy) < 1 / zoom ? start.y : snap(start.y + dy),
  };
  const axis = horizontal ? "y" : "x";
  const changed = active.handle === "bend" ? next.x !== start.x || next.y !== start.y : next[axis] !== start[axis];
  let waypoints = active.previous.connectors.find(item => item.id === line.id)?.waypoints;
  if (changed) {
    waypoints = connectorStyle(line).route === "polyline"
      ? active.points.slice(1, -1).map((point, index) => index + 1 === active.index ? next : point)
      : active.handle === "bend" ? shiftConnectorBend(active.points, active.index, next) :
      shiftConnectorSegment(active.points, active.index, next[axis]);
  }
  if (waypoints?.length) line.waypoints = waypoints;
  else delete line.waypoints;
  renderCanvas();
}

function moveMarquee(active: Extract<Gesture, { kind: "marquee" }>, point: Point) {
  if (!active.moved && Math.hypot(point.x - active.position.x, point.y - active.position.y) < 4 / zoom) return;
  active.moved = true;
  const left = Math.min(active.position.x, point.x);
  const top = Math.min(active.position.y, point.y);
  const right = Math.max(active.position.x, point.x);
  const bottom = Math.max(active.position.y, point.y);
  const nodes = new Set(active.additive ? active.nodes : []);
  for (const shape of diagram.shapes.map(rotatedBox)) {
    const x = shape.x + shape.width;
    const y = shape.y + shape.height;
    const inside = isFrame(shape.kind)
      ? shape.x >= left && x <= right && shape.y >= top && y <= bottom
      : shape.x < right && x > left && shape.y < bottom && y > top;
    if (inside) nodes.add(shape.id);
  }
  selectionRange.setAttribute("x", String(left));
  selectionRange.setAttribute("y", String(top));
  selectionRange.setAttribute("width", String(right - left));
  selectionRange.setAttribute("height", String(bottom - top));
  selectionRange.removeAttribute("hidden");
  if (lineSelection !== undefined || nodes.size !== nodeSelection.size || [...nodes].some(id => !nodeSelection.has(id))) {
    setSelection(nodes);
    refresh();
  }
}

paper.addEventListener("pointerdown", event => {
  if (event.button !== 0 || gesture) return;
  keyboardMove = undefined;
  finishText(true);
  const target = event.target as Element;
  const point = logicalPoint(event);
  if (painting) {
    event.preventDefault();
    const shape = diagram.shapes.find(item => item.id === nodeId(target));
    const edge = edgeAt(target);
    if (shape && clipboardStyle && !shape.locked) setSelection([shape.id]);
    else if (edge && linePaint) setSelection([], edge);
    else if (!edge && !shape) return setTool("select");
    else return showNotice("请选择同类且未锁定的对象", true);
    painting = event.shiftKey;
    lastClick = undefined;
    runAction("paste-style");
    viewport.focus({ preventScroll: true });
    return;
  }
  const quick = target.closest<SVGElement>("[data-quick]");
  if (quick) {
    event.preventDefault();
    const side = sides.find(item => item === quick.dataset.quick);
    const source = diagram.shapes.find(item => item.id === Number(quick.dataset.source));
    if (side && source) quickAdd(source, side);
    return;
  }
  if (target.closest("[data-rotate]")) {
    event.preventDefault();
    const selection = rotationTargets();
    if (!selection) return;
    viewport.focus({ preventScroll: true });
    gesture = { kind: "rotate", pointer: event.pointerId, position: point, ...selection, previous: snapshot(), moved: false };
    hovered = lastClick = undefined;
    paper.setPointerCapture(event.pointerId);
    updateConnectionStatus();
    renderCanvas();
    return;
  }
  const handle = target.closest<SVGElement>("[data-grip]");
  const grip = grips.find(item => item === handle?.dataset.grip);
  if (handle && grip) {
    event.preventDefault();
    const members = selectedShapes();
    if ((!singleGroup(members) && members.length !== 1) || members.some(item => item.locked)) return;
    viewport.focus({ preventScroll: true });
    gesture = { kind: "resize", pointer: event.pointerId, shape: { ...members[0] }, grip, resizeBox: rotationFrame(members),
      position: point, previous: snapshot(), moved: false };
    hovered = lastClick = undefined;
    paper.style.cursor = handle.style.cursor;
    paper.setPointerCapture(event.pointerId);
    renderCanvas();
    updateConnectionStatus();
    return;
  }
  const pressedId = edgeAt(target);
  const label = target.closest<SVGElement>("[data-line-label]")?.dataset.lineLabel as LabelKey | undefined;
  if (pressedId && !pending && !label && !target.closest("[data-edge-end]")) {
    const previous = lastEdgeClick;
    lastEdgeClick = { id: pressedId, time: event.timeStamp, point };
    if (previous?.id === pressedId && event.timeStamp - previous.time < 420 &&
        Math.hypot(point.x - previous.point.x, point.y - previous.point.y) < 5 / zoom) {
      event.preventDefault();
      lastEdgeClick = undefined;
      const line = diagram.connectors.find(item => item.id === pressedId);
      if (line && available(diagram, line)) {
        if (connectorStyle(line).route === "curve") showNotice("曲线请先切换为自由折线");
        else change(() => addBend(line, connectorPoints(line, shapeMap()), point));
      }
      return;
    }
  } else lastEdgeClick = undefined;
  const edgeControl = target.closest<SVGElement>("[data-edge-segment], [data-edge-bend], [data-edge-end]");
  if (edgeControl) {
    event.preventDefault();
    viewport.focus({ preventScroll: true });
    startEdgeEdit(edgeControl, event.pointerId, point);
    return;
  }
  const shape = diagram.shapes.find(item => item.id === nodeId(target));
  const linking = Boolean(pending) || tool === "connect" || Boolean(target.closest("[data-port]"));
  const port = linking ? endpoint(target, point) ??
    (pending || !pressedId ? freeEnd(point) : undefined) : undefined;
  const modifier = event.ctrlKey || event.metaKey;
  const selecting = tool === "select" && !pending;
  const laneBody = selecting && modifier && shape && isFrame(shape.kind) ? compoundLayout(shape).body : undefined;
  const localPoint = shape && laneBody ? rotateOnShape(shape, point, true) : point;
  const inLaneBody = Boolean(shape && laneBody && localPoint.x >= shape.x + laneBody.x && localPoint.y >= shape.y + laneBody.y);
  if (placingPort) {
    if (shape && selectedShape()?.id === shape.id) {
      const anchor = outlinePort(shape, point);
      const absolute = rotateOnShape(shape, { x: shape.x + anchor.x * shape.width, y: shape.y + anchor.y * shape.height });
      const locations = shapeEndpoints(shape).map(({ side, port }) => absolutePort(shape, side, port));
      if (locations.some(other => Math.hypot(absolute.x - other.x, absolute.y - other.y) < 6 / zoom)) {
        showNotice("这个位置已有连接点");
      } else {
        placingPort = false;
        changeShapes(target => { (target.customPorts ??= []).push(anchor); });
      }
    }
    event.preventDefault();
    return;
  }
  event.preventDefault();
  viewport.focus({ preventScroll: true });
  if (selecting && modifier && (!shape || inLaneBody)) {
    gesture = { kind: "marquee", pointer: event.pointerId, position: point, nodes: nodeSelection, line: lineSelection,
      region: selectedRegion, additive: event.shiftKey, moved: false, tapNode: shape?.id };
    lastClick = undefined;
    hovered = undefined;
    renderCanvas();
  } else if (shape && selecting && (event.shiftKey || modifier)) {
    toggleNode(shape.id, regionOnTarget(target));
    refresh();
  } else if (port) {
    if (pending && !samePort(pending, port)) {
      const from = pending;
      clearConnection();
      connect(from, port);
      return;
    }
    pending = port;
    hovered = port.id || undefined;
    candidate = undefined;
    preview = undefined;
    gesture = { kind: "link", pointer: event.pointerId, from: port, position: point, moved: false };
    renderCanvas();
    updateConnectionStatus();
  } else if (shape) {
    const region = regionOnTarget(target);
    if (!nodeSelection.has(shape.id)) setSelection([shape.id]);
    const targets = captureMove(selectedShapes());
    if (targets.shapes.length) {
      const moving = new Set(targets?.shapes.map(item => item.shape.id));
      const snapping = (smartGuides || spacingGuides) && moving.size ? {
        box: bounds(targets!.shapes.map(item => rotatedBox(item.shape))),
        others: snapTargets(moving),
      } : undefined;
      gesture = { kind: "move", snapping, pointer: event.pointerId, shape: { ...shape }, position: point, previous: snapshot(), moved: false, region, targets };
    } else setSelection([shape.id]);
    if (nodeSelection.size === 1) selectedRegion = region ? { id: shape.id, key: region } : undefined;
    refresh();
  } else if (pressedId) {
    clearConnection();
    tool = "select";
    setSelection([], pressedId);
    const line = selectedLine();
    if (line && (label || (line.from.point && line.to.point))) {
      gesture = { kind: "line-drag", pointer: event.pointerId, id: line.id, label, position: point, previous: snapshot(), moved: false };
    }
    refresh();
  } else {
    gesture = { kind: "pan", pointer: event.pointerId, position: { x: event.clientX, y: event.clientY }, origin: viewOrigin, moved: false };
    hovered = undefined;
    candidate = undefined;
    preview = undefined;
    renderCanvas();
    updateConnectionStatus();
  }
  if (gesture) paper.setPointerCapture(event.pointerId);
});

paper.addEventListener("pointermove", event => {
  if (gesture?.kind === "pan") {
    if (gesture.pointer !== event.pointerId) return;
    const dx = event.clientX - gesture.position.x;
    const dy = event.clientY - gesture.position.y;
    if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
    gesture.moved = true;
    fit = false;
    paper.classList.add("panning");
    viewOrigin = { x: gesture.origin.x - dx / zoom, y: gesture.origin.y - dy / zoom };
    renderView();
    return;
  }
  const point = logicalPoint(event);
  if (gesture) {
    if (gesture.pointer !== event.pointerId) return;
    if (gesture.kind === "marquee") {
      moveMarquee(gesture, point);
      return;
    } else if (gesture.kind === "link") {
      const firstMove = !gesture.moved;
      if (Math.hypot(point.x - gesture.position.x, point.y - gesture.position.y) > 4 / zoom) gesture.moved = true;
      if (!gesture.reconnect || gesture.moved) {
        trackPointer(hit(event), point, Boolean(gesture.reconnect && firstMove));
      }
      return;
    } else if (gesture.kind === "route-edit") {
      moveRouteControl(gesture, point);
      return;
    } else {
      const active = gesture;
      const dx = point.x - active.position.x;
      const dy = point.y - active.position.y;
      if (!active.moved && Math.hypot(dx, dy) < (active.kind === "resize" ? 2 : 4) / zoom) return;
      if (!active.moved) {
        active.moved = true;
        updateConnectionStatus();
      }
      if (active.kind === "line-drag") {
        const line = selectedLine();
        const before = active.previous.connectors.find(item => item.id === active.id);
        if (!line || !before) return;
        if (active.label) {
          const offset = before.labelOffsets?.[active.label] ?? { x: 0, y: 0 };
          (line.labelOffsets ??= {})[active.label] = { x: offset.x + dx, y: offset.y + dy };
        } else if (before.from.point && before.to.point) {
          const shift = (p: Point) => ({ x:p.x + dx, y:p.y + dy });
          line.from = freeEnd(shift(before.from.point));
          line.to = freeEnd(shift(before.to.point));
          if (before.waypoints) line.waypoints = before.waypoints.map(shift);
        }
      } else if (active.kind === "rotate") {
        const delta = dragDegrees(active.frame, active.position, point, event.shiftKey);
        rotateSelection(diagram, active.previous, active.ids, centerOf(active.frame), delta);
        const field = inspector.querySelector<HTMLInputElement>('[data-field="rotation"]');
        if (field) field.value = String((active.frame.angle + delta) % 360);
      } else if (active.kind === "move" && active.targets) {
        const raw = { x: dx, y: dy };
        const gridDelta = { x: dx ? snap(active.shape.x + dx) - active.shape.x : 0,
          y: dy ? snap(active.shape.y + dy) - active.shape.y : 0 };
        const result = active.snapping && !event.altKey
          ? snapToShapes(active.snapping.box, active.snapping.others, raw, gridDelta, zoom, spacingGuides, smartGuides)
          : { delta: event.altKey ? raw : gridDelta, guides: [] };
        active.guides = result.guides;
        moveTargets(active.targets, result.delta.x, result.delta.y);
        if (diagram.shapes.length + diagram.connectors.length >= 150) {
          active.movePreview ??= movePreview(active.targets);
          active.movePreview();
          return;
        }
      } else if (active.resizeBox && active.grip) {
        const { resizeBox: box, grip } = active;
        const delta = rotate({ x: dx, y: dy }, -box.angle);
        const width = box.width + (grip.includes("w") ? -delta.x : grip.includes("e") ? delta.x : 0);
        const height = box.height + (grip.includes("n") ? -delta.y : grip.includes("s") ? delta.y : 0);
        const grid = snapGrid && !event.altKey && !event.shiftKey;
        resizeInFrame(diagram, active.previous, nodeSelection, box,
          grid && Math.abs(width - box.width) > 1e-6 ? snap(width) : width,
          grid && Math.abs(height - box.height) > 1e-6 ? snap(height) : height, grip, event.shiftKey);
        updateConnectionStatus();
      }
    }
    renderCanvas();
    return;
  }
  trackPointer(event.target as Element, point);
});

paper.addEventListener("pointerleave", () => {
  if (gesture) return;
  const previous = hovered;
  hovered = undefined;
  candidate = undefined;
  preview = undefined;
  refreshHover(previous);
  updateConnectionStatus();
});

paper.addEventListener("pointerup", event => {
  if (gesture?.pointer !== event.pointerId) return;
  const finished = gesture;
  gesture = undefined;
  if (finished.kind === "pan") {
    paper.classList.remove("panning");
    lastClick = undefined;
    if (!finished.moved) {
      clearConnection();
      setSelection();
    }
  } else if (finished.kind === "marquee") {
    moveMarquee(finished, logicalPoint(event));
    if (!finished.moved && finished.tapNode !== undefined) toggleNode(finished.tapNode);
  } else if (finished.kind === "link") {
    const hitElement = hit(event);
    const at = logicalPoint(event);
    const target = endpoint(hitElement, at) ??
      (finished.moved && hitElement && paper.contains(hitElement) ? freeEnd(at) : undefined);
    if (finished.reconnect) {
      clearConnection();
      hovered = target?.id ?? nodeId(hitElement);
      const { id, end } = finished.reconnect;
      const line = diagram.connectors.find(item => item.id === id);
      if (finished.moved && line && target && !samePort(finished.from, target) && !samePort(line[end], target)) {
        change(() => { line[end] = target; });
      } else refresh();
      return;
    }
    if (finished.moved && target && !samePort(finished.from, target)) {
      clearConnection();
      hovered = target.id || undefined;
      connect(finished.from, target);
    } else if (finished.moved) {
      clearConnection();
      hovered = nodeId(hitElement);
    }
  } else if (finished.moved) {
    lastEdgeClick = undefined;
    if (finished.kind === "rotate") finishRotation(finished.previous);
    else remember(finished.previous);
    lastClick = undefined;
  } else if (finished.kind === "move") {
    const { shape, region } = finished;
    const { id } = shape;
    if (nodeSelection.size > 1) {
      setSelection([id]);
      selectedRegion = region ? { id, key: region } : undefined;
    }
    if (lastClick?.id === id && lastClick.region === region && event.timeStamp - lastClick.time < 440) {
      lastClick = undefined;
      beginText(shape);
    } else {
      lastClick = { id, time: event.timeStamp, region };
    }
  }
  refresh();
});

paper.addEventListener("pointercancel", event => {
  if (gesture?.pointer !== event.pointerId) return;
  if (gesture.kind === "pan") paper.classList.remove("panning");
  else if (gesture.kind === "marquee") {
    setSelection(gesture.nodes, gesture.line);
    selectedRegion = gesture.region;
  }
  else if (gesture.kind !== "link") diagram = gesture.previous;
  gesture = undefined;
  clearConnection();
  hovered = undefined;
  refresh();
});

inlineEditor.addEventListener("blur", () => finishText(true));
inlineEditor.addEventListener("keydown", event => {
  if (event.isComposing || (event.key !== "Escape" && (event.key !== "Enter" || event.shiftKey))) return;
  event.preventDefault();
  event.stopPropagation();
  finishText(event.key === "Enter");
  viewport.focus({ preventScroll: true });
});

document.addEventListener("keydown", event => {
  if (event.isComposing || (event.target as Element).closest("dialog, .context-menu, .color-palette")) return;
  const modifier = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if ((gesture?.kind === "resize" || gesture?.kind === "rotate" || gesture?.kind === "line-drag" || gesture?.kind === "route-edit") && key !== "escape") {
    if (modifier) event.preventDefault();
    return;
  }
  if (!gesture && modifier && key === "f") {
    event.preventDefault();
    openFind();
    return;
  }
  if (!findPanel.hidden && key === "escape" && !gesture && inlineId === undefined) {
    event.preventDefault();
    closeFind();
    return;
  }
  if (modifier && key === "s") {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    void saveFile();
    return;
  }
  if ((event.target as Element).closest("input, select, textarea, [contenteditable=true]")) return;
  const direction = keyboardDirections.get(key);
  if (direction && event.target === viewport && event.altKey && !modifier && !event.shiftKey &&
      tool === "select" && !gesture && !pending && !placingPort) {
    const source = selectedShape();
    const side = sides.find(item => {
      const vector = anchorDirection(item);
      return vector.x === direction.x && vector.y === direction.y;
    });
    if (source && side) {
      event.preventDefault();
      if (!event.repeat) quickAdd(source, side);
      return;
    }
  }
  if (direction && event.target === viewport && !modifier && !event.altKey && nodeSelection.size &&
    tool === "select" && !gesture && !pending && !placingPort) {
    event.preventDefault();
    moveWithKeyboard(key, direction, event.shiftKey ? 10 : 1, event.repeat);
    return;
  }
  let action: string | undefined;
  if (event.target === viewport && (key === "contextmenu" || (event.shiftKey && key === "f10"))) {
    event.preventDefault();
    const id = lineSelection ?? nodeSelection.values().next().value;
    const selected = layer.querySelector(`[data-node="${id}"], [data-edge="${id}"]`);
    const bounds = (selected ?? viewport).getBoundingClientRect();
    openContextMenu({ x: bounds.x + Math.min(24, bounds.width / 2), y: bounds.y + Math.min(24, bounds.height / 2) });
    return;
  }
  if (modifier) {
    if (key === "a" && event.target === viewport) action = "select-all";
    if (key === "z") action = event.shiftKey ? "redo" : "undo";
    if (key === "y") action = "redo";
    if (key === "c" && !event.altKey && !event.shiftKey && nodeSelection.size) action = "copy";
    if ((event.shiftKey || event.altKey) && key === "c" && (selectedShape() || selectedLine())) action = "copy-style";
    if ((event.shiftKey || event.altKey) && key === "v" && (clipboardStyle || linePaint)) action = "paste-style";
    if (!gesture && key === "x" && nodeSelection.size) action = "cut";
    if (!gesture && key === "0") action = "fit";
    if (key === "g" && !event.altKey && !gesture && nodeSelection.size > 1) action = event.shiftKey ? "ungroup" : "group";
    if (!event.altKey && !event.shiftKey && !gesture) {
      if (key === "d" && nodeSelection.size) action = "duplicate";
      if (key === "b" && (nodeSelection.size || lineSelection)) action = "bold";
      if (key === "i" && (nodeSelection.size || lineSelection)) action = "italic";
      if (key === "u" && nodeSelection.size) action = "underline";
    }
    if (key === "v" && !event.altKey && !event.shiftKey && clipboard) action = "paste";
  } else {
    if (!event.altKey && !gesture) {
      if (key === "?") action = "shortcuts";
      if (key === "l") action = "layers";
      if (key === "m") action = "map";
      if (key === "r" && nodeSelection.size) action = event.shiftKey ? "rotate-left" : "rotate";
    }
    if (key === "escape") {
      if (painting) return setTool("select");
      if (gesture?.kind === "move" || gesture?.kind === "resize" || gesture?.kind === "rotate" || gesture?.kind === "line-drag" || gesture?.kind === "route-edit") {
        diagram = gesture.previous;
        if (paper.hasPointerCapture(gesture.pointer)) paper.releasePointerCapture(gesture.pointer);
        gesture = undefined;
        refresh();
      } else if (cancelMarquee()) refresh();
      else { setSelection(); setTool("select"); }
    }
    if (key === "delete" || key === "backspace") action = "delete";
    if (key === "v") action = "select";
    if (key === "c") action = "connect";
    if (event.target === viewport) {
      if ((key === "f2" || key === "enter") && (nodeSelection.size === 1 || lineSelection !== undefined)) action = "edit-text";
      if (key === "/") action = "properties";
    }
  }
  if (action) {
    event.preventDefault();
    runAction(action);
  }
});

document.addEventListener("keyup", event => {
  if (event.key.toLowerCase() === keyboardMove?.key) keyboardMove = undefined;
});
viewport.addEventListener("blur", () => { keyboardMove = undefined; });
window.addEventListener("blur", () => { keyboardMove = undefined; });
window.addEventListener("beforeunload", event => { if (dirty()) event.preventDefault(); });
new ResizeObserver(() => { if (fit) fitPage(); else renderView(); }).observe(viewport);

renderPalette();
fitPage();
refresh();
