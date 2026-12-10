import "./style.css";
import {
  absolutePort, annotationTextInset, clamp, colors, connectorLabel, connectorLabels, connectorPath, connectorPoints, connectorStyle, createShape, escapeText,
  defaultAnchors, drawingBounds, drawsBelowConnectors, fillsShape, gridStep, isArrowShape, mailSymbol, newDiagram, nextId, outline, outlineConnector, outlinePort, pathData, readConnectorStyle,
  rotateArrow, routedConnector, shapeCategories, shapeDetails, shapeHeaderHeight, shapeHeadingSize, shapeHoles, shapeLabel,
  shapeOutlineVisible, shapeStencil, shapeTypes, strokesShape, supportsShapeFill, supportsShapeStroke,
  shiftConnectorBend, shiftConnectorSegment,
  type Connector, type ConnectorStyle, type Diagram, type Endpoint, type Point, type Shape, type ShapeKind,
} from "./diagram";
import { icon, type Icon } from "./icons";
import { importedShapePaths, shapeTextLines } from "./imported-shape";
import { applyShapeTextStyle, isShapeFont, setShapeTextAlignment, shapeFontFamily, shapeFontGroups, shapeHeaderBold, shapeTextAlignment, textAnchor, type TextAlignment } from "./shape-text";
import {
  compoundData, compoundHeaderFill, compoundLayout, compoundLimits, isCompound, isSwimlane,
  resizeLanes, resizeTable, setCompoundText, type CompoundRegionKey, type Region,
} from "./compound";
import { readVsdx, vsdxMime, writeVsdx } from "./vsdx";
import { createContextMenu, type MenuAction } from "./context-menu";
import { copyDrawingImage } from "./clipboard-image";
import { createColorPalette, type ColorField } from "./color-palette";
import { editShapeDetails } from "./shape-dialog";
import { renderConnectorInspector, type ConnectorTab } from "./connector-inspector";
import { linePresets } from "./connector-presets";
import { demos } from "./demos";
import { bindTranslations, initialLanguage, isLanguage, matchesTranslation, setLanguage, t } from "./i18n";

const app = document.querySelector<HTMLDivElement>("#app")!;
const arrangementActions = [
  { action: "align-left", label: "靠左", icon: "left" },
  { action: "align-center", label: "水平居中", icon: "center" },
  { action: "align-middle", label: "垂直居中", icon: "middle" },
  { action: "front", label: "置于顶层", icon: "front" },
  { action: "back", label: "置于底层", icon: "back" },
] satisfies MenuAction[];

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
      <select id="language-picker" class="language-picker" aria-label="语言" title="语言">
        <option value="zh-CN" lang="zh-CN">中文</option>
        <option value="en" lang="en">English</option>
      </select>
      <input type="file" id="file-input" accept=".vsdx,${vsdxMime}" hidden>
    </div>
  </header>
  <section class="ribbon" id="ribbon" aria-label="编辑工具">
    ${group("工具", button("select", "选择", "cursor") + button("connect", "连接线", "connector"))}
    ${group("编辑", button("copy", "复制", "copy") + button("paste", "粘贴", "paste") + button("delete", "删除", "delete"))}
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
          <g id="edge-controls"></g>
          <rect id="selection-range" class="selection-range" vector-effect="non-scaling-stroke" hidden />
        </svg>
        <textarea id="inline-editor" class="inline-editor" aria-label="编辑图形文字" rows="2" hidden></textarea>
      </div>
      <div class="empty-message" id="empty-message" hidden>${icon("palette", 26)}<span>从左侧添加图形</span></div>
    </section>
    <aside id="inspector" class="inspector" aria-label="属性面板"></aside>
  </main>
  <footer class="statusbar">
    <div class="status-left"><span id="file-state" class="file-state"></span><span class="status-divider"></span><span id="object-count"></span></div>
    <div id="tool-status" class="tool-status" aria-live="polite"></div>
    <div class="status-right">
      ${button("zoom-out", "缩小", "minus", "status-button compact", false)}
      <input id="zoom-slider" type="range" min="1" max="200" step="1" aria-label="缩放比例">
      ${button("zoom-in", "放大", "plus", "status-button compact", false)}
      <button type="button" id="zoom-label" class="status-button zoom-label" data-action="zoom-reset" title="实际大小（100%）"></button>
      ${button("fit", "适应全部图形", "fit", "status-button compact", false)}
      <span class="status-divider"></span>
      ${button("inspector", "属性面板", "pane", "status-button compact", false)}
    </div>
  </footer>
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
let saved = JSON.stringify(diagram);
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
let clipboardStyle: Pick<Shape, "fill" | "stroke" | "textColor" | "fontSize" | "bold" | "italic" | "underline" | "fontFamily"> &
  { textAlign: TextAlignment } | undefined;
let placingPort = false;
let showGrid = true;
let snapGrid = true;
let showInspector = true;
let zoom = 1;
let viewOrigin: Point = { x: 0, y: 0 };
let fit = true;
let undo: Diagram[] = [];
let redo: Diagram[] = [];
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
  | { kind: "move" | "resize"; pointer: number; position: Point; shape: Shape; previous: Diagram; moved: boolean;
    targets?: MoveTargets; region?: CompoundRegionKey }
  | { kind: "link"; pointer: number; from: Endpoint; position: Point; moved: boolean; reconnect?: { id: number; end: EdgeEnd } }
  | { kind: "route-edit"; handle: "segment" | "bend"; pointer: number; position: Point; id: number; index: number;
    points: Point[]; previous: Diagram; moved: boolean };

let gesture: Gesture | undefined;
let lastClick: { id: number; time: number; region?: CompoundRegionKey } | undefined;

const selectedShapes = () => diagram.shapes.filter(shape => nodeSelection.has(shape.id));
const selectedShape = () => nodeSelection.size === 1 ? diagram.shapes.find(shape => nodeSelection.has(shape.id)) : undefined;
const selectedLine = () => diagram.connectors.find(line => line.id === lineSelection);
const dirty = () => saved !== JSON.stringify(diagram);

function setSelection(nodes: Iterable<number> = [], line?: number) {
  keyboardMove = undefined;
  nodeSelection = new Set(nodes);
  lineSelection = line;
  if (selectedRegion && (nodeSelection.size !== 1 || !nodeSelection.has(selectedRegion.id))) selectedRegion = undefined;
}

function toggleNode(id: number, region?: CompoundRegionKey) {
  const nodes = new Set(nodeSelection);
  if (nodes.has(id)) nodes.delete(id);
  else nodes.add(id);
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
  const stencil = shapeStencil(kind);
  const fitted = stencil || isArrowShape(kind);
  const ratio = fitted ? (turn && turn !== 2 ? type.height / type.width : type.width / type.height) : undefined;
  const iconWidth = ratio ? Math.min(w, h * ratio)
    : squareShapeIcons.has(kind) ? Math.min(w, h) : kind === "sequentialstorage" ? Math.min(w, h / .84) : w;
  const iconHeight = ratio ? iconWidth / ratio : h;
  const label = stencil?.initialText;
  const headers = isCompound(kind) ? compoundLayout({ kind, width: iconWidth, height: iconHeight, text: "" }).regions
    .filter(region => region.header).map(region => `<rect x="${region.x}" y="${region.y}" width="${region.width}"
      height="${region.height}" fill="${compoundHeaderFill(type.stroke, type.fill, region.key === "title")}" stroke="none"/>`).join("") : "";
  const graphic = kind === "text" ?
    `<path d="M${w / 2 - 8} 8V5h16v3m-8-3v${h - 7}m-4 0h8" fill="none" stroke="#56718c" stroke-width="1.4" stroke-linecap="round"/>` :
    kind === "heading" ? `<text x="4" y="9" font-size="6.5" font-weight="700" fill="#3f5369">${t("标题")}</text>
      <path d="M4 13H${w - 3}m-${w - 7} 3.5H${w - 3} M4 20H${w * .62}" fill="none" stroke="#668096" stroke-width="1.15" stroke-linecap="round"/>` :
    `<g transform="translate(${2 + (w - iconWidth) / 2} ${2 + (h - iconHeight) / 2})" stroke="${type.stroke}" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round">
        ${shapeOutlineVisible(kind) ? `<path d="${shapeBorderPath(kind, iconWidth, iconHeight, turn)}" fill="${type.fill}" fill-rule="evenodd"/>` : ""}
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

function updateControls() {
  const shape = selectedShape();
  const editable = Boolean(shape && !shape.locked);
  const line = selectedLine();
  const labelStyle = line && connectorStyle(line);
  const disabled: Record<string, boolean> = {
    undo: !undo.length, redo: !redo.length, copy: !nodeSelection.size, paste: !clipboard,
    delete: !line && !selectedShapes().some(shape => !shape.locked),
    bold: !editable && !line, italic: !editable && !line, underline: !editable,
    "text-align-left": !editable, "text-align-center": !editable, "text-align-right": !editable,
    "align-left": !editable, "align-center": !editable, "align-middle": !editable, front: !editable, back: !editable,
    "rotate-arrow": !editable,
    save: busy, open: busy, new: busy, demos: busy, "reset-route": !line?.waypoints?.length, "line-front": !line, "line-back": !line,
  };
  const toggle: Record<string, boolean> = {
    select: tool === "select", connect: tool === "connect", bold: shape ? selectedTextBold(shape) : Boolean(labelStyle?.labelBold),
    italic: Boolean(shape?.italic ?? labelStyle?.labelItalic), underline: Boolean(shape?.underline),
    snap: snapGrid, grid: showGrid, inspector: showInspector,
  };
  for (const { alignment } of textAlignmentActions) toggle[`text-align-${alignment}`] = Boolean(shape && shapeTextAlignment(shape) === alignment);
  for (const item of app.querySelectorAll<HTMLButtonElement>("button[data-action]")) {
    const action = item.dataset.action!;
    if (action in disabled) item.disabled = disabled[action];
    if (action in toggle) {
      item.classList.toggle("active", toggle[action]);
      item.setAttribute("aria-pressed", String(toggle[action]));
    }
    if (action.startsWith("color-")) {
      item.disabled = !editable || !shape || !supportsShapeFill(shape);
      const selected = Boolean(!item.disabled && shape && !shape.fillHidden && shape.fill === colors[Number(action.slice(6))]?.fill);
      item.classList.toggle("chosen", selected);
      item.setAttribute("aria-pressed", String(selected));
    }
  }
  ribbonFont.disabled = !editable;
  ribbonFont.value = shape?.fontFamily ?? "";
  ribbonFont.title = ribbonFont.selectedOptions[0]?.text ?? t("字体");
  ribbonSize.disabled = !editable && !line;
  updateRibbonSize(shape?.fontSize ?? labelStyle?.labelSize);
  updateRibbonColor(ribbonTextColor, shape?.textColor ?? labelStyle?.labelColor, editable || Boolean(line));
  updateRibbonColor(ribbonFill, shape && fillsShape(shape) ? shape.fill : undefined, editable && Boolean(shape && supportsShapeFill(shape)), Boolean(shape?.fillHidden));
  updateRibbonColor(ribbonStroke, shape && strokesShape(shape) ? shape.stroke : labelStyle?.visible ? line?.stroke : undefined,
    Boolean((editable && shape && supportsShapeStroke(shape)) || line), Boolean(shape?.strokeHidden || (line && !labelStyle?.visible)));
  const strokeLabel = t(line ? "线条" : "边框");
  ribbonStroke.querySelector(".ribbon-color-label")!.textContent = strokeLabel;
  ribbonStroke.title = t(line ? "连线颜色" : "边框颜色");
  ribbonStroke.setAttribute("aria-label", ribbonStroke.title);
  get("file-state").textContent = t(dirty() ? "有未保存的更改" : hasFile ? "本地 VSDX" : "本地编辑");
  get("file-state").classList.toggle("unsaved", dirty());
  get("object-count").textContent = t("{shapes} 个图形 · {lines} 条连线", { shapes: diagram.shapes.length, lines: diagram.connectors.length });
  updateConnectionStatus();
}

function updateRibbonColor(button: HTMLButtonElement, value: string | undefined, editable: boolean, empty = false) {
  button.disabled = !editable;
  button.classList.toggle("no-color", empty);
  button.style.setProperty("--current-color", value ?? "#a1adba");
}

function openRibbonColor(trigger: HTMLButtonElement, field: ColorField) {
  const shape = selectedShape();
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
  changeShape(shape => {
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
  else changeShape(shape => applyShapeTextStyle(shape, { fontSize }));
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
  if (placingPort) message = "点击图形轮廓添加连接点，按 Esc 退出";
  else if (pending) {
    message = candidate
      ? gesture?.kind === "link" ? "松开鼠标完成连接" : "点击完成连接"
      : "将鼠标移到目标图形，按 Esc 取消";
  } else if (tool === "connect") message = "点击起始图形，或从锚点拖出连线";
  else if (selectedLine() && connectorStyle(selectedLine()!).route === "polyline") message = "拖动方块调整拐角，拖动端点重新连接";
  else if (selectedLine() && connectorStyle(selectedLine()!).route !== "orthogonal") message = "拖动端点重新连接";
  else if (selectedLine()) message = "拖动蓝点调整线段，拖动方块调整拐角";
  else if (nodeSelection.size > 1) message = t("已选 {count} 个图形 · 方向键移动", { count: nodeSelection.size });
  else if (nodeSelection.size === 1) message = "方向键微移 · Shift + 方向键移动 10 px";
  const label = t(message);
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
  return panelPart("复合布局", `<div class="fields">${counts}</div>`) +
    panelPart(region.label, `<textarea data-field="compoundText" aria-label="${region.label}" rows="2"
      placeholder="${t("输入文字")}">${escapeText(region.text)}</textarea><div class="fields">${numberField("fontSize", "字号", shape.fontSize, 8, 48)}
      ${button("bold", "加粗", "bold", "small-button compact", true)}</div>`);
}

function renderInspector() {
  const shape = selectedShape();
  const line = selectedLine();
  const name = nodeSelection.size > 1 ? t("已选 {count} 个图形", { count: nodeSelection.size }) : t(shape ? "图形属性" : line ? "连线属性" : "页面设置");
  const heading = `<div class="inspector-heading"><h2 class="panel-title">${icon(nodeSelection.size ? "palette" : line ? "connector" : "page", 18)} ${name}</h2>${button("inspector", "关闭属性面板", "close", "small-button compact close-panel", false)}</div>`;
  if (nodeSelection.size > 1) {
    inspector.innerHTML = heading;
  } else if (shape) {
    const region = activeRegion(shape);
    const textPanel = region ? compoundInspector(shape, region) : panelPart("文字", textField(shape.text) + `<div class="fields">${numberField("fontSize", "字号", shape.fontSize, 8, 48)}${button("bold", "加粗", "bold", "small-button compact", true)}</div>`);
    inspector.innerHTML = heading + textPanel +
      panelPart("位置与大小", `<div class="fields">${numberField("x", "横向位置", shape.x)}${numberField("y", "纵向位置", shape.y)}
      ${numberField("width", "宽度", shape.width, 30)}${numberField("height", "高度", shape.height, 24)}</div>`) +
      panelPart("排列", `<div class="property-actions">${arrangementActions.map(({ action, label, icon }) =>
        button(action, label, icon, "small-button compact")).join("")}${isArrowShape(shape.kind)
          ? button("rotate-arrow", "顺时针转 90°", "rotate", "small-button compact") : ""}</div>`) +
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
    const attributes = ["data-connector-style", "data-connector-tab", "data-connector-color", "data-connector-preset", "data-field"];
    const binding = active && inspector.contains(active) && attributes.find(attribute => active.hasAttribute(attribute));
    const value = binding && active.getAttribute(binding);
    inspector.innerHTML = heading + renderConnectorInspector(line, connectorTab);
    if (binding && value) inspector.querySelector<HTMLElement>(`[${binding}="${CSS.escape(value)}"]`)?.focus({ preventScroll: true });
  } else {
    inspector.innerHTML = heading + panelPart("VSDX 最小页面尺寸", `<div class="fields">
      ${numberField("pageWidth", "宽度", diagram.width, 30)}${numberField("pageHeight", "高度", diagram.height, 24)}</div>`) +
      panelPart("画板显示", option("showGrid", "显示网格", showGrid) + option("snapGrid", "吸附到网格", snapGrid));
  }
}

function shapeTextAttributes(shape: Shape) {
  const family = shapeFontFamily(shape.fontFamily);
  return (family ? ` font-family="${escapeText(family)}"` : "") +
    (shape.italic ? ' font-style="italic"' : "") + (shape.underline ? ' text-decoration="underline"' : "");
}

function drawCompoundRegions(shape: Shape, regions: Region[], selected: boolean) {
  const active = selected && activeRegion(shape)?.key;
  const alignment = shapeTextAlignment(shape);
  return regions.map(region => {
    const { x, y, width, height, key } = region;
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
  const left = block.x * shape.width + block.margins.left;
  const right = (block.x + block.width) * shape.width - block.margins.right;
  const top = block.y * shape.height + block.margins.top;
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
  const outlinePath = shape.imported ? importedOutline(shape) : !shapeOutlineVisible(kind)
    ? `<rect class="node-outline" width="${w}" height="${h}" fill="transparent"/>`
    : `<path class="node-outline" d="${shapeBorderPath(kind, w, h, shape.turn)}" fill="${shape.fillHidden ? "transparent" : shape.fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="1.35"/>`;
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
  const center = h * (kind === "document" ? .43 : kind === "actor" ? .94 : .5);
  const textMarkup = renderedLines.map((line, index) => {
    const first = index === 0;
    let y = center + (index - (renderedLines.length - 1) / 2) * fontHeight;
    if (heading) y = shapeHeadingSize(shape.fontSize) * .65 + 6 + index * fontHeight + (first ? 0 : 5);
    if (frame) y = first ? h * shapeHeaderHeight(kind) / 2
      : h * .61 + (index - renderedLines.length / 2) * fontHeight;
    const title = heading && first ? ` font-weight="${shapeHeaderBold(shape) ? 700 : 400}" font-size="${shapeHeadingSize(shape.fontSize)}"` : "";
    return `<tspan x="${textStart}" y="${y}"${title}>${escapeText(line)}</tspan>`;
  }).join("");
  const box = isSelected ? `<rect class="selection-box" x="-4" y="-4" width="${w + 8}" height="${h + 8}" rx="3" vector-effect="non-scaling-stroke"/>` : "";
  const handleSize = 8 * scale;
  const handleOffset = 8 * scale - handleSize / 2;
  const linking = Boolean(pending) || tool === "connect";
  const handle = single && !linking && !shape.locked && !placingPort ?
    `<rect class="resize-handle" data-resize="${id}" x="${w + handleOffset}" y="${h + handleOffset}" width="${handleSize}" height="${handleSize}" rx="1.5" vector-effect="non-scaling-stroke"/>` : "";
  const showPorts = (hovered === id && (linking || !isSelected || single)) || pending?.id === id || (single && !linking);
  const connectionDots = showPorts ? shapeEndpoints(shape).map(anchor => {
    const { side, port } = anchor;
    const point = absolutePort(shape, side, port);
    const source = samePort(pending, anchor);
    const snap = samePort(candidate, anchor);
    const halo = snap ? `<circle class="port-halo" cx="${point.x - x}" cy="${point.y - y}" r="${9 * scale}" vector-effect="non-scaling-stroke"/>` : "";
    return halo + `<circle class="port${source ? " port-active" : ""}${snap ? " port-snap" : ""}" data-port="${side}" ${port === undefined ? "" : `data-custom-port="${port}"`} cx="${point.x - x}" cy="${point.y - y}" r="${(snap ? 5.5 : 4.5) * scale}" vector-effect="non-scaling-stroke"/>`;
  }).join("") : "";
  const target = pending && candidate?.id === id;
  const content = compound ? drawCompoundRegions(shape, compound.regions, single) + detail +
    `<rect class="compound-border" width="${w}" height="${h}" fill="none" stroke="${stroke}" stroke-width="1.35"/>` :
    shape.imported?.text ? detail + drawImportedText(shape, text) :
    detail + `<text fill="${shape.textColor}" font-size="${shape.fontSize}" font-weight="${shape.bold ? 700 : 400}"${shapeTextAttributes(shape)} text-anchor="${textAnchor[alignment]}" dominant-baseline="central"
      ${inlineId === id ? 'visibility="hidden"' : ""}>${textMarkup}</text>`;
  return `<g data-node="${id}" class="graph-node${shape.locked ? " graph-locked" : ""}${target ? " graph-connection-target" : ""}" transform="translate(${x} ${y})" aria-label="${escapeText(text || (kind === "tablegrid" ? t("表格") : kind))}">${outlinePath}${content}${box}${handle}${connectionDots}</g>`;
}

function arrowMarker(arrow: ConnectorStyle["endArrow"]) {
  if (arrow === "none") return null;
  return arrow === "triangle" ? "url(#arrow)" : `url(#arrow-${arrow})`;
}

function drawLine(line: Connector, shapes: Map<number, Shape>) {
  const points = connectorPoints(line, shapes);
  if (points.length < 2) return "";
  const style = connectorStyle(line);
  const path = connectorPath(points, style.route === "orthogonal" || style.route === "polyline" ? style.radius : 0);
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
    return `<text class="edge-label" fill="${style.labelColor}" font-size="${style.labelSize}" font-weight="${style.labelBold ? 700 : 400}" font-style="${style.labelItalic ? "italic" : "normal"}"
      text-anchor="middle" dominant-baseline="central" ${label.angle ? `transform="rotate(${label.angle} ${label.x} ${label.y})"` : ""}>${labelText}</text>`;
  }).join("");
  const mail = style.symbol === "mail" && style.visible ? mailSymbol(connectorLabel(line, points, "center", true)) : undefined;
  const symbol = mail ? `<g class="edge-symbol" stroke="${line.stroke}" stroke-width="1.3">
    <path d="${pathData(mail.border, true)}" fill="white"/><path d="${pathData(mail.fold)}" fill="none"/></g>` : "";
  const stroke = `<path class="edge-path${style.flow ? " edge-flow" : ""}" d="${silhouette || path}" fill="${hollow ? "white" : "none"}" stroke="${line.stroke}"
    stroke-width="${hollow ? 1.4 : style.width}" stroke-linecap="round" stroke-linejoin="round"${attributes}${hollow ? "" : marks} style="${inlineStyle}"/>`;
  const extraMarks = hollow && marks && style.visible ?
    `<path class="edge-aux-markers" d="${path}" fill="none" stroke="${line.stroke}" stroke-opacity="0" stroke-width="1.8"${marks}/>` : "";
  return `<g class="graph-edge${selected ? " edge-selected" : ""}${style.visible ? "" : " edge-hidden"}" data-edge="${line.id}" aria-label="${escapeText(line.text || t("连接线"))}">
    <path class="edge-hit" d="${path}" fill="none" stroke="transparent" stroke-width="${hollow ? Math.max(18, style.width * 2.5) : 15}" vector-effect="non-scaling-stroke"/>
    ${selected || !style.visible ? `<path class="edge-selection" d="${silhouette || path}" stroke-width="${hollow ? 5 : style.width + 4}" vector-effect="non-scaling-stroke"/>` : ""}
    ${stroke}${extraMarks}${symbol}${labels}
  </g>`;
}

function drawEdgeControls(line: Connector, shapes: Map<number, Shape>) {
  const points = connectorPoints(line, shapes);
  if (points.length < 2) return "";
  const scale = 1 / zoom;
  const occupied = [points[0], points[points.length - 1]].map(point => ({ ...point, radius: 10 * scale }));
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
    `<g class="edge-end" data-edge-end="${end}" transform="translate(${point.x} ${point.y})">
      <circle class="edge-control-hit" r="${10 * scale}"/>
      <circle class="edge-end-dot" r="${6 * scale}" vector-effect="non-scaling-stroke"/>
      <circle class="edge-end-center" r="${2 * scale}"/>
    </g>`;
  return `<g data-edited-edge="${line.id}">${segments}${bends}${endControl(points[0], "from")}${endControl(points[points.length - 1], "to")}</g>`;
}

function renderView() {
  const { width, height } = paper.getBoundingClientRect();
  const { x, y } = viewOrigin;
  paper.setAttribute("viewBox", `${x} ${y} ${Math.max(1, width) / zoom} ${Math.max(1, height) / zoom}`);
  grid.setAttribute("x", String(x));
  grid.setAttribute("y", String(y));
  if (inlineId !== undefined) placeInlineEditor();
}

function renderCanvas() {
  const { shapes, connectors } = diagram;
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
  layer.innerHTML = shapes.filter(drawsBelowConnectors).map(drawShape).join("") +
    connectors.map(line => line.id === reconnecting ? "" : drawLine(line, map)).join("") +
    shapes.filter(shape => !drawsBelowConnectors(shape)).map(drawShape).join("");
  const activeLine = selectedLine();
  edgeControls.innerHTML = activeLine && !pending && !placingPort ? drawEdgeControls(activeLine, map) : "";
  selectionRange.toggleAttribute("hidden", gesture?.kind !== "marquee" || !gesture.moved);
  renderPreview();
  get("empty-message").hidden = shapes.length > 0;
  const percent = zoom < .01 ? Number((zoom * 100).toPrecision(2)) : Math.round(zoom * 100);
  zoomLabel.textContent = `${percent}%`;
  zoomLabel.setAttribute("aria-label", t("当前缩放 {percent}%，点击恢复实际大小", { percent }));
  slider.value = String(zoom * 100);
}

function renderPreview() {
  const from = pending && diagram.shapes.find(shape => shape.id === pending?.id);
  if (!from || !pending || !preview) {
    connectionPreview.toggleAttribute("hidden", true);
    return;
  }
  const to = candidate && diagram.shapes.find(shape => shape.id === candidate?.id);
  const destination = to && candidate ? absolutePort(to, candidate.side, candidate.port) : preview;
  const reconnect = gesture?.kind === "link" ? gesture.reconnect : undefined;
  const line = reconnect && diagram.connectors.find(item => item.id === reconnect.id);
  const adjusted = line?.waypoints;
  const reverse = reconnect?.end === "from";
  const waypoints = reverse ? adjusted?.slice().reverse() : adjusted;
  const origin = absolutePort(from, pending.side, pending.port);
  const mode = line?.style?.route;
  const points = routedConnector(origin, pending.side, destination, to ? candidate?.side : undefined, mode, waypoints);
  if (reverse) points.reverse();
  connectionPreview.setAttribute("d", connectorPath(points, mode === "orthogonal" || mode === "polyline" ? line?.style?.radius ?? 0 : 0));
  const ends = line && connectorStyle(line);
  for (const [attribute, marker] of [["marker-start", ends && arrowMarker(ends.startArrow)],
    ["marker-end", ends ? arrowMarker(ends.endArrow) : "url(#arrow)"]]) {
    if (marker) connectionPreview.setAttribute(attribute!, marker);
    else connectionPreview.removeAttribute(attribute!);
  }
  connectionPreview.toggleAttribute("hidden", false);
  connectionPreview.classList.toggle("connector-preview-snapped", Boolean(to));
}

function refresh(withInspector = true) {
  if (document.activeElement !== title) title.value = vsdxFilename(diagram.title);
  renderCanvas();
  if (withInspector) renderInspector();
  updateControls();
}

function snapshot() {
  return structuredClone(diagram);
}

function remember(previous: Diagram) {
  if (JSON.stringify(previous) === JSON.stringify(diagram)) return;
  undo.push(previous);
  if (undo.length > 100) undo.shift();
  redo = [];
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
  (reverse ? redo : undo).push(diagram);
  diagram = next;
  setSelection();
  clearConnection();
  hovered = undefined;
  placingPort = false;
  if (fit) fitPage();
  refresh();
}

function replaceDiagram(next: Diagram, fromFile: boolean) {
  cancelRouteEdit();
  cancelMarquee();
  if (gesture?.kind === "pan") {
    if (paper.hasPointerCapture(gesture.pointer)) paper.releasePointerCapture(gesture.pointer);
    gesture = undefined;
    paper.classList.remove("panning");
  }
  diagram = next;
  saved = JSON.stringify(next);
  hasFile = fromFile;
  setSelection();
  clearConnection();
  hovered = undefined;
  placingPort = false;
  tool = "select";
  undo = [];
  redo = [];
  fitPage();
  refresh();
}

function allowReplace() {
  return !dirty() || window.confirm(t("当前图形有未保存的更改。要继续吗？"));
}

function fitPage() {
  fit = true;
  const { width, height } = paper.getBoundingClientRect();
  const bounds = drawingBounds(diagram);
  if (bounds) {
    zoom = Math.min(1, Math.max(width - 72, width * .65, 1) / Math.max(bounds.width, 1),
      Math.max(height - 72, height * .65, 1) / Math.max(bounds.height, 1));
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
  const toSave = snapshot();
  try {
    const bytes = await writeVsdx(toSave);
    const blob = new Blob([Uint8Array.from(bytes)], { type: vsdxMime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = vsdxFilename(safeFilename(toSave.title));
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    saved = JSON.stringify(toSave);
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
  const openingFrom = JSON.stringify(diagram);
  busy = true;
  updateControls();
  try {
    const next = await readVsdx(await file.arrayBuffer(), filenameStem(file.name));
    if (openingFrom !== JSON.stringify(diagram) && !allowReplace()) return;
    replaceDiagram(next, true);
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

function insertObjects({ shapes, connectors }: Objects) {
  change(() => {
    tool = "select";
    clearConnection();
    placingPort = false;
    for (const shape of shapes) {
      const foreground = isSwimlane(shape.kind) ? diagram.shapes.findIndex(item => !isSwimlane(item.kind)) : -1;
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
  return diagram.connectors.filter(line => ids.has(line.from.id) && ids.has(line.to.id));
}

function captureMove(shapes: Shape[]): MoveTargets {
  const unlocked = shapes.filter(shape => !shape.locked);
  const ids = new Set(unlocked.map(shape => shape.id));
  for (const lane of unlocked.filter(shape => isSwimlane(shape.kind))) {
    const { body } = compoundLayout(lane);
    if (!body) continue;
    for (const item of diagram.shapes) {
      if (!item.locked && item.x >= lane.x + body.x && item.y >= lane.y + body.y &&
        item.x + item.width <= lane.x + lane.width && item.y + item.height <= lane.y + lane.height) ids.add(item.id);
    }
  }
  return {
    shapes: diagram.shapes.filter(shape => ids.has(shape.id)).map(shape => ({ shape, origin: { x: shape.x, y: shape.y } })),
    routes: internalConnectors(ids).flatMap(line => line.waypoints?.length ? [{ line, points: line.waypoints }] : []),
  };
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

function changeShape(edit: (shape: Shape) => void, withInspector = true) {
  const shape = selectedShape();
  if (shape && !shape.locked) change(() => edit(shape), withInspector);
}

function connect(from: Endpoint, to: Endpoint) {
  if (from.id === to.id) return;
  const duplicate = diagram.connectors.find(line => samePort(line.from, from) && samePort(line.to, to));
  if (duplicate) {
    setSelection([], duplicate.id);
    refresh();
    return;
  }
  const id = nextId(diagram);
  change(() => {
    diagram.connectors.push({ id, from, to, text: "", stroke: "#647489" });
    setSelection([], id);
  });
}

function hit(event: { clientX: number; clientY: number }) {
  return document.elementFromPoint(event.clientX, event.clientY);
}

function samePort(a: Endpoint | undefined, b: Endpoint | undefined) {
  return a?.id === b?.id && a?.side === b?.side && a?.port === b?.port;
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
  let distance = direct ? Infinity : 11 / zoom;
  let nearest: Endpoint | undefined;
  for (const anchor of shapeEndpoints(shape)) {
    const position = absolutePort(shape, anchor.side, anchor.port);
    const nextDistance = Math.hypot(point.x - position.x, point.y - position.y);
    if (nextDistance < distance) {
      nearest = anchor;
      distance = nextDistance;
    }
  }
  return nearest;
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
  if (gesture?.kind !== "route-edit") return;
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

function trackPointer(target: Element | null, point: Point, repaint = false) {
  const linking = Boolean(pending) || tool === "connect";
  const anchor = linking ? endpoint(target, point) : undefined;
  const nextHover = anchor?.id ?? nodeId(target);
  const nextCandidate = anchor && anchor.id !== pending?.id ? anchor : undefined;
  const changed = hovered !== nextHover || !samePort(candidate, nextCandidate);
  hovered = nextHover;
  candidate = nextCandidate;
  preview = pending && target && viewport.contains(target) ? point : undefined;
  if (changed || repaint) renderCanvas();
  else if (pending) renderPreview();
  updateConnectionStatus();
}

function setTool(next: typeof tool) {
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
  const bounds = region ?? (block ? {
    x: block.x * shape.width, y: block.y * shape.height, width: block.width * shape.width, height: block.height * shape.height,
  } : { x: 0, y: 0, width: shape.width, height: shape.height });
  const offset = block?.vertical === "top" ? block.margins.top : Math.max(0, bounds.height / 2 - shape.fontSize - 7);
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
  if (commit && shape) change(() => {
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
  insertShape(clone);
}

function selectionObjects(): Objects {
  return { shapes: selectedShapes(), connectors: internalConnectors(nodeSelection) };
}

function cloneObjects(source: Objects, center?: Point) {
  if (!source.shapes.length) return;
  if (source.shapes.length === 1) {
    cloneShape(source.shapes[0], center);
    return;
  }
  const left = Math.min(...source.shapes.map(shape => shape.x));
  const top = Math.min(...source.shapes.map(shape => shape.y));
  const right = Math.max(...source.shapes.map(shape => shape.x + shape.width));
  const bottom = Math.max(...source.shapes.map(shape => shape.y + shape.height));
  const dx = center ? snap(center.x - (right - left) / 2) - left : gridStep * 2;
  const dy = center ? snap(center.y - (bottom - top) / 2) - top : gridStep * 2;
  const { shapes, connectors } = structuredClone(source);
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
}

function removeSelection() {
  cancelRouteEdit();
  const removed = new Set(selectedShapes().filter(shape => !shape.locked).map(shape => shape.id));
  if (!removed.size && lineSelection === undefined) return;
  change(() => {
    diagram.shapes = diagram.shapes.filter(shape => !removed.has(shape.id));
    diagram.connectors = diagram.connectors.filter(line => line.id !== lineSelection && !removed.has(line.from.id) && !removed.has(line.to.id));
    setSelection([...nodeSelection].filter(id => !removed.has(id)));
  });
}

function switchOption(field: "showGrid" | "snapGrid", value: boolean) {
  if (field === "showGrid") showGrid = value;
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

function runAction(action: string, point?: Point) {
  const shape = selectedShape();
  const line = selectedLine();
  if (action.startsWith("color-") && shape) {
    const color = colors[Number(action.slice(6))];
    if (color) changeShape(shape => {
      shape.fill = color.fill;
      shape.stroke = color.stroke;
      delete shape.fillHidden;
      delete shape.strokeHidden;
    });
    return;
  }
  switch (action) {
    case "demos": demoDialog.showModal(); break;
    case "close-demos": demoDialog.close(); break;
    case "new": if (allowReplace()) replaceDiagram(newDiagram(), false); break;
    case "open": fileInput.click(); break;
    case "save": void saveFile(); break;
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
    case "paste": if (clipboard) cloneObjects(clipboard, point ?? (shape ? insertionPoint() : undefined)); break;
    case "duplicate": cloneObjects(selectionObjects()); break;
    case "delete": removeSelection(); break;
    case "bold":
      if (line) change(() => { applyConnectorStyle(line, { labelBold: !connectorStyle(line).labelBold }); });
      else changeShape(shape => applyShapeTextStyle(shape, { bold: !selectedTextBold(shape) }));
      break;
    case "italic":
      if (line) change(() => { applyConnectorStyle(line, { labelItalic: !connectorStyle(line).labelItalic }); });
      else changeShape(shape => applyShapeTextStyle(shape, { italic: !shape.italic }));
      break;
    case "underline": changeShape(shape => applyShapeTextStyle(shape, { underline: !shape.underline })); break;
    case "text-align-left": changeShape(shape => setShapeTextAlignment(shape, "left")); break;
    case "text-align-center": changeShape(shape => setShapeTextAlignment(shape, "center")); break;
    case "text-align-right": changeShape(shape => setShapeTextAlignment(shape, "right")); break;
    case "align-left": changeShape(shape => moveShape(shape, { x: Math.round(viewOrigin.x + 24 / zoom), y: shape.y })); break;
    case "align-center": changeShape(shape => moveShape(shape, { x: Math.round(viewOrigin.x + (paper.clientWidth / zoom - shape.width) / 2), y: shape.y })); break;
    case "align-middle": changeShape(shape => moveShape(shape, { x: shape.x, y: Math.round(viewOrigin.y + (paper.clientHeight / zoom - shape.height) / 2) })); break;
    case "rotate-arrow": changeShape(shape => {
      rotateArrow(shape, diagram);
      clearConnection();
    }); break;
    case "front":
    case "back":
      if (shape && !shape.locked) change(() => {
        diagram.shapes = diagram.shapes.filter(item => item !== shape);
        if (action === "front") diagram.shapes.push(shape);
        else diagram.shapes.unshift(shape);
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
        changeShape(target => Object.assign(target, details));
      });
      break;
    case "open-link":
      if (shape?.link) window.open(shape.link, "_blank", "noopener,noreferrer");
      break;
    case "copy-style":
      if (shape) {
        const { fill, stroke, textColor, fontSize, bold, italic, underline, fontFamily } = shape;
        clipboardStyle = { fill, stroke, textColor, fontSize, bold, italic, underline, fontFamily, textAlign: shapeTextAlignment(shape) };
        showNotice("已复制样式");
      }
      break;
    case "paste-style":
      if (clipboardStyle) {
        const { fill, stroke, fontFamily, textAlign, italic, underline, ...characters } = clipboardStyle;
        changeShape(target => {
          target.fill = fill;
          target.stroke = stroke;
          if (fontFamily) target.fontFamily = fontFamily;
          else delete target.fontFamily;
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
        line.waypoints?.reverse();
        if (line.importedLabel) {
          line.importedLabel.along = 1 - line.importedLabel.along;
          line.importedLabel.offset *= -1;
        }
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

async function copyImage() {
  if (nodeSelection.size > 1) return;
  const id = selectedShape()?.id ?? lineSelection;
  const content = id === undefined ? layer :
    layer.querySelector<SVGGElement>(`[data-node="${id}"], [data-edge="${id}"]`);
  if (!content?.childElementCount) return;
  try {
    await copyDrawingImage(paper, content);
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
  const image = item("copy-image", "复制为图像", "image", !diagram.shapes.length);
  const remove = item("delete", "删除", "delete", locked || (nodeSelection.size > 1 && !selectedShapes().some(shape => !shape.locked)), "Del");
  const text = item("edit-text", "编辑文字", "line", locked, "F2 / Enter");
  const properties = item("properties", "更多设置", "pane", false, "/");
  if (nodeSelection.size > 1) {
    contextMenu.show([
      [item("copy", "复制", "copy", false, shortcut + "C"), paste, item("duplicate", "创建副本", "duplicate"), remove],
      [properties],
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
        { ...item("arrange", "排列", "front", locked), children: arrangementActions },
        item("lock", locked ? "解锁" : "锁定", locked ? "unlock" : "lock")],
      [item("scratchpad", "添加到便签本", "library"), properties],
    ], point);
  } else if (line) {
    contextMenu.show([[remove], [image, text, item("reverse", "反转方向", "reverse"),
      item("reset-route", "恢复自动走线", "connector", !line.waypoints?.length)], [properties]], point);
  } else {
    contextMenu.show([[paste, item("undo", "撤销", "undo", !undo.length), item("redo", "重做", "redo", !redo.length)],
      [item("select-all", "全选图形", "cursor", !diagram.shapes.length, shortcut + "A")],
      [image, item("fit", "适应全部图形", "fit"), item("grid", showGrid ? "隐藏网格" : "显示网格", "grid")], [properties]], point);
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
    const filename = filenameStem(title.value).slice(0, 100) || t("未命名流程图");
    change(() => { diagram.title = filename; }, false);
    title.value = vsdxFilename(filename);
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
  if (field === "showGrid" || field === "snapGrid") {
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
    changeShape(shape => {
      if (isShapeFont(value)) shape.fontFamily = value;
      else delete shape.fontFamily;
    });
  } else if (input.value !== "" && Number.isFinite(input.valueAsNumber)) {
    const value = clamp(input.valueAsNumber, input.min ? Number(input.min) : -Infinity, input.max ? Number(input.max) : Infinity);
    if (shape && (field === "tableRows" || field === "tableColumns" || field === "laneCount")) {
      const data = compoundData(shape);
      const count = Math.round(value);
      if (data && "cells" in data && field !== "laneCount") changeShape(shape => {
        shape.compound = resizeTable(data.cells, field === "tableRows" ? count : data.cells.length,
          field === "tableColumns" ? count : data.cells[0].length);
      });
      else if (data && "lanes" in data && field === "laneCount") changeShape(shape => { shape.compound = resizeLanes(data.lanes, count); });
    } else if (field === "pageWidth" || field === "pageHeight") {
      change(() => {
        if (field === "pageWidth") diagram.width = value;
        else diagram.height = value;
      });
    }
    else if (shape && (field === "x" || field === "y")) {
      changeShape(shape => moveShape(shape, { ...shape, [field]: value }));
    } else if (field === "fontSize") {
      applySelectedFontSize(value);
      input.value = String(value);
    } else if (shape && (field === "width" || field === "height")) {
      changeShape(shape => { shape[field] = value; });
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
shapeLibrary.addEventListener("dragend", () => viewport.classList.remove("drag-ready"));
viewport.addEventListener("dragover", event => {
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
    addShape(kind as ShapeKind, logicalPoint(event));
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
  if (target.closest("textarea")) return;
  event.preventDefault();
  if (gesture?.kind === "marquee") return;
  const object = target.closest<SVGElement>("[data-node], [data-edge], [data-edited-edge]");
  finishText(true);
  cancelRouteEdit();
  clearConnection();
  placingPort = false;
  const id = Number(object?.dataset.node) || undefined;
  const edge = Number(object?.dataset.edge ?? object?.dataset.editedEdge) || undefined;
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
    const points = connectorPoints(line, new Map(diagram.shapes.map(shape => [shape.id, shape])));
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
  for (const shape of diagram.shapes) {
    const x = shape.x + shape.width;
    const y = shape.y + shape.height;
    const inside = isSwimlane(shape.kind)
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
  const edgeControl = target.closest<SVGElement>("[data-edge-segment], [data-edge-bend], [data-edge-end]");
  if (edgeControl) {
    event.preventDefault();
    viewport.focus({ preventScroll: true });
    startEdgeEdit(edgeControl, event.pointerId, point);
    return;
  }
  const shape = diagram.shapes.find(item => item.id === nodeId(target));
  const linking = Boolean(pending) || tool === "connect" || Boolean(target.closest("[data-port]"));
  const port = linking ? endpoint(target, point) : undefined;
  const edgeId = Number(target.closest<SVGGElement>("[data-edge]")?.dataset.edge);
  const modifier = event.ctrlKey || event.metaKey;
  const selecting = tool === "select" && !pending;
  const laneBody = selecting && modifier && shape && isSwimlane(shape.kind) ? compoundLayout(shape).body : undefined;
  const inLaneBody = Boolean(shape && laneBody && point.x >= shape.x + laneBody.x && point.y >= shape.y + laneBody.y);
  if (placingPort) {
    if (shape && selectedShape()?.id === shape.id) {
      const anchor = outlinePort(shape, point);
      const absolute = { x: shape.x + anchor.x * shape.width, y: shape.y + anchor.y * shape.height };
      const locations = shapeEndpoints(shape).map(({ side, port }) => absolutePort(shape, side, port));
      if (locations.some(other => Math.hypot(absolute.x - other.x, absolute.y - other.y) < 6 / zoom)) {
        showNotice("这个位置已有连接点");
      } else {
        placingPort = false;
        changeShape(target => { (target.customPorts ??= []).push(anchor); });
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
    if (pending && pending.id !== port.id) {
      const from = pending;
      clearConnection();
      connect(from, port);
      return;
    }
    pending = port;
    hovered = port.id;
    candidate = undefined;
    preview = undefined;
    gesture = { kind: "link", pointer: event.pointerId, from: port, position: point, moved: false };
    renderCanvas();
    updateConnectionStatus();
  } else if (shape) {
    const kind = target.closest("[data-resize]") ? "resize" : "move";
    const region = regionOnTarget(target);
    if (!nodeSelection.has(shape.id)) setSelection([shape.id]);
    const targets = kind === "move" ? captureMove(selectedShapes()) : undefined;
    if (targets?.shapes.length || (kind === "resize" && !shape.locked)) {
      gesture = { kind, pointer: event.pointerId, shape: { ...shape }, position: point, previous: snapshot(), moved: false, region, targets };
    } else setSelection([shape.id]);
    if (kind === "move" && nodeSelection.size === 1) selectedRegion = region ? { id: shape.id, key: region } : undefined;
    refresh();
  } else if (edgeId) {
    clearConnection();
    tool = "select";
    setSelection([], edgeId);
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
      const shape = diagram.shapes.find(item => item.id === active.shape.id)!;
      const dx = point.x - active.position.x;
      const dy = point.y - active.position.y;
      if (!active.moved && Math.hypot(dx, dy) < 4 / zoom) return;
      active.moved = true;
      if (active.kind === "move" && active.targets) {
        moveTargets(active.targets, dx ? snap(active.shape.x + dx) - active.shape.x : 0,
          dy ? snap(active.shape.y + dy) - active.shape.y : 0);
      } else {
        shape.width = Math.max(30, snap(active.shape.width + dx));
        shape.height = Math.max(24, snap(active.shape.height + dy));
      }
    }
    renderCanvas();
    return;
  }
  trackPointer(event.target as Element, point);
});

paper.addEventListener("pointerleave", () => {
  if (gesture) return;
  hovered = undefined;
  candidate = undefined;
  preview = undefined;
  renderCanvas();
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
    const target = endpoint(hitElement, logicalPoint(event));
    if (finished.reconnect) {
      clearConnection();
      hovered = target?.id ?? nodeId(hitElement);
      const { id, end } = finished.reconnect;
      const line = diagram.connectors.find(item => item.id === id);
      if (finished.moved && line && target && target.id !== finished.from.id && !samePort(line[end], target)) {
        change(() => { line[end] = target; });
      } else refresh();
      return;
    }
    if (target && target.id !== finished.from.id) {
      clearConnection();
      hovered = target.id;
      connect(finished.from, target);
    } else if (finished.moved) {
      clearConnection();
      hovered = nodeId(hitElement);
    }
  } else if (finished.moved) {
    remember(finished.previous);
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
  if (modifier && key === "s") {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    void saveFile();
    return;
  }
  if ((event.target as Element).closest("input, select, textarea, [contenteditable=true]")) return;
  const direction = keyboardDirections.get(key);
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
    if (key === "c" && nodeSelection.size) action = "copy";
    if (key === "v" && clipboard) action = "paste";
  } else {
    if (key === "escape") {
      if (cancelMarquee()) refresh();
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
