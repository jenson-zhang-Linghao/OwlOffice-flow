import { isArchitecture } from "./architecture";
import { members, rotate, rotatedBox, rotateOnShape } from "./drawing-tools";
import { t } from "./i18n";
import { groupPath, setGroupPath } from "./groups";
import { bounds } from "./layout";
import JSZip from "jszip";
import { compoundData, compoundHeaderFill, compoundLayout, compoundLimits, isCompound,
  type CompoundKind } from "./compound";
import { importedShapePaths, shapeTextLines, type ImportedShapeFormat, type ShapeGeometry, type ShapeTextBlock } from "./imported-shape";
import { isShapeFont, shapeFontNames, shapeHeaderBold, shapeTextAlignment, type TextAlignment } from "./shape-text";
import {
  absolutePort, freeEnd, resolveEnds, anchorDirection, annotationTextInset, clamp, closestSide, connectorLabel, connectorPoints, connectorStyle, createShape,
  defaultAnchors, drawingBounds, drawsBelowConnectors, frameOrder, escapeText, isArrowShape, mailSymbol, nextId, outline, outlineConnector, readConnectorStyle, shapeDetails,
  shapeHeadingSize, shapeHoles, shapeLabel, shapeOutlineVisible, outlineWeight, shapeStrokeVisible, shapeTypes, sides, webLink,
  type Anchor, type Connector, type ConnectorStyle, type Diagram, type Endpoint, type Point, type Shape, type ShapeKind, type Side,
} from "./diagram";

const visioNs = "http://schemas.microsoft.com/office/visio/2012/main";
const officeRelationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const visioRelationships = "http://schemas.microsoft.com/visio/2010/relationships";
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const inches = 96;
const dimension = (px: number) => px / inches;
const px = (inch: number) => Number((inch * inches).toFixed(3));
const numberText = (number: number) => String(Number(number.toFixed(10)));
const xmlAttribute = (value: string) => escapeText(value).replaceAll("\n", "&#10;").replaceAll("\r", "&#13;").replaceAll("\t", "&#9;");

function cel(name: string, value: number | string, formula?: string) {
  return `<Cell N="${name}" V="${xmlAttribute(typeof value === "number" ? numberText(value) : value)}"${formula ? ` F="${xmlAttribute(formula)}"` : ""}/>`;
}

function section(name: string, cells: string, index = 0) {
  return `<Section N="${name}" IX="${index}">${cells}</Section>`;
}

function row(index: number, cells: string, type?: string) {
  return `<Row IX="${index}"${type ? ` T="${type}"` : ""}>${cells}</Row>`;
}

const visioFonts = shapeFontNames;
const horizontalAlign = { left: 0, center: 1, right: 2 } as const;

function characterFlags(bold: boolean, italic = false, underline = false) {
  return Number(bold) + 2 * Number(italic) + 4 * Number(underline);
}

function shapeTextOptions(shape: Shape) {
  return { font: shape.fontFamily && isShapeFont(shape.fontFamily) ? visioFonts.indexOf(shape.fontFamily) : 0,
    alignment: shapeTextAlignment(shape), italic: shape.italic, underline: shape.underline, headingBold: shapeHeaderBold(shape) };
}

function textStyle(size: number, color: string, bold: boolean,
  { heading = false, headingBold = true, alignment = "center", font = 0, italic = false, underline = false }:
  { heading?: boolean; headingBold?: boolean; alignment?: TextAlignment; font?: number; italic?: boolean; underline?: boolean } = {}) {
  const character = (fontSize: number, emphasized: boolean) =>
    cel("Font", font) + cel("Color", color) + cel("Size", dimension(fontSize)) + cel("Style", characterFlags(emphasized, italic, underline));
  return section("Character", row(0, character(size, bold)) + (heading ? row(1, character(shapeHeadingSize(size), headingBold)) : "")) +
    section("Paragraph", row(0, cel("HorzAlign", horizontalAlign[alignment])));
}

function textContent(text: string, heading = false) {
  const value = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  if (!value) return "";
  if (!heading) return `<Text xml:space="preserve"><cp IX="0"/><pp IX="0"/>${escapeText(value)}</Text>`;
  const split = value.indexOf("\n");
  const title = split >= 0 ? value.slice(0, split) : value;
  const body = split >= 0 ? `<cp IX="0"/>${escapeText(value.slice(split))}` : "";
  return `<Text xml:space="preserve"><cp IX="1"/><pp IX="0"/>${escapeText(title)}${body}</Text>`;
}

function importedTextXml(shape: Shape) {
  const block = shape.imported!.text!;
  const { width, height } = shape;
  const boxWidth = block.width * width;
  const boxHeight = block.height * height;
  const pin = block.localPin ?? { x: .5, y: .5 };
  const transform = cel("TxtPinX", dimension(block.x * width + boxWidth * pin.x)) +
    cel("TxtPinY", dimension(height - block.y * height - boxHeight * (1 - pin.y))) +
    cel("TxtWidth", dimension(boxWidth)) + cel("TxtHeight", dimension(boxHeight)) +
    cel("TxtLocPinX", dimension(boxWidth * pin.x), "TxtWidth*" + numberText(pin.x)) +
    cel("TxtLocPinY", dimension(boxHeight * pin.y), "TxtHeight*" + numberText(pin.y)) +
    cel("VerticalAlign", { top: 0, middle: 1, bottom: 2 }[block.vertical]) +
    cel("LeftMargin", dimension(block.margins.left)) + cel("RightMargin", dimension(block.margins.right)) +
    cel("TopMargin", dimension(block.margins.top)) + cel("BottomMargin", dimension(block.margins.bottom));
  const text = shapeLabel(shape);
  const lines = shapeTextLines(shape, text);
  const { font, alignment } = shapeTextOptions(shape);
  const characters = lines.map((line, index) => row(index, cel("Font", font) + cel("Size", dimension(line.size)) +
    cel("Color", line.color) + cel("Style", characterFlags(line.bold, line.italic, line.underline)))).join("");
  const paragraph = row(0, cel("HorzAlign", horizontalAlign[alignment]) + cel("SpLine", -block.spacing));
  const content = text ? `<Text xml:space="preserve">${lines.map((line, index) => `<cp IX="${index}"/>${index === 0 ? '<pp IX="0"/>' : ""}${escapeText(line.text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""))}`).join("\n")}</Text>` : "";
  return { transform, formatting: section("Character", characters) + section("Paragraph", paragraph), content };
}

function geometry(points: Point[], index: number, options: { open?: boolean; noLine?: boolean; width?: number; height?: number; subpaths?: Point[][] } = {}) {
  const cells = cel("NoFill", options.open ? 1 : 0) + cel("NoLine", options.noLine ? 1 : 0);
  let rowIndex = 0;
  const rows = [points, ...(options.subpaths ?? [])].flatMap(path => path.map((point, i) => {
    const x = options.width ? `Width*${numberText(point.x / options.width)}` : undefined;
    const y = options.height ? `Height*${numberText(point.y / options.height)}` : undefined;
    return row(++rowIndex, cel("X", dimension(point.x), x) + cel("Y", dimension(point.y), y), i ? "LineTo" : "MoveTo");
  })).join("");
  return section("Geometry", cells + rows, index);
}

function shapeTransform(x: number, y: number, width: number, height: number, pageHeight: number) {
  return cel("PinX", dimension(x + width / 2)) + cel("PinY", dimension(pageHeight - y - height / 2)) +
    cel("Width", dimension(width)) + cel("Height", dimension(height)) +
    cel("LocPinX", dimension(width / 2), "Width*0.5") + cel("LocPinY", dimension(height / 2), "Height*0.5");
}

function compoundChildren(shape: Shape, allocateId: () => number) {
  const { width, height, fill, stroke } = shape;
  const { regions, lines } = compoundLayout({ ...shape, text: shapeLabel(shape) });
  const frame = (w: number, h: number) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }, { x: 0, y: 0 }];
  const part = (name: string, transform: string, style: string, paths: string, text = "") =>
    `<Shape ID="${allocateId()}" Type="Shape" NameU="${name}" LineStyle="0" FillStyle="0" TextStyle="0">${transform}${style}${paths}${text}</Shape>`;
  const transform = shapeTransform(0, 0, width, height, height);
  const paper = part("Frame", transform, cel("FillForegnd", fill) + cel("FillPattern", shape.fillHidden ? 0 : 1) + cel("LinePattern", 0),
    geometry(frame(width, height), 0, { width, height, noLine: true }));
  const labels = regions.map(region => {
    const { x, y, width: w, height: h, key } = region;
    const background = region.header ? compoundHeaderFill(stroke, fill, key === "title") : fill;
    const style = cel("FillForegnd", background) + cel("FillPattern", region.header && !shape.fillHidden ? 1 : 0) +
      cel("LinePattern", 0) + cel("VerticalAlign", 1);
    const font = Math.min(shape.fontSize, Math.max(6, h - 4));
    return part(`FlowRegion.${key}`, shapeTransform(x, y, w, h, height), style,
      geometry(frame(w, h), 0, { width: w, height: h, open: !region.header, noLine: true }),
      textStyle(font, shape.textColor, region.header ? shapeHeaderBold(shape) : shape.bold, shapeTextOptions(shape)) + textContent(region.text));
  }).join("");
  const dividers = part("Dividers", transform,
    cel("FillPattern", 0) + cel("LineColor", stroke) + cel("LineWeight", dimension(1.35)) + cel("LinePattern", shape.strokeHidden ? 0 : 1),
    geometry(frame(width, height), 0, { width, height, open: true,
      subpaths: lines.map(path => path.map(point => ({ x: point.x, y: height - point.y }))),
    }));
  return `<Shapes>${paper}${labels}${dividers}</Shapes>`;
}

function layerXml(page: Diagram) {
  return page.layers?.length ? section("Layer", page.layers.map((layer, i) =>
    row(i, textCell("Name", layer.name) + textCell("NameUniv", layer.name) +
      cel("Visible", Number(layer.visible)) + cel("Print", Number(layer.visible)) +
      cel("Lock", Number(layer.locked)) + cel("Snap", 1) + cel("Glue", 1))).join("")) : "";
}

function layerCell(page: Diagram, item: Shape | Connector) {
  return page.layers?.length ? textCell("LayerMember", members(item).join(";")) : "";
}

function shapeXml(shape: Shape, diagram: Diagram, allocateId: () => number) {
  const { id, kind, x, y, width, height } = shape;
  const outlinePoints = outline(kind, width, height, shape.turn).map(point => ({ x: point.x, y: height - point.y }));
  const anchors = defaultAnchors.map(side => {
    const point = absolutePort({ ...shape, rotation: 0, flipX: false, flipY: false }, side);
    return { side, x: point.x - x, y: point.y - y };
  })
    .concat((shape.customPorts ?? []).map(point => ({ side: point.side, x: point.x * width, y: point.y * height })));
  const connectionPoints = section("Connection", anchors.map(({ side, ...point }, index) => {
    const direction = anchorDirection(side);
    return row(index, cel("X", dimension(point.x), `Width*${numberText(point.x / width)}`) +
      cel("Y", dimension(height - point.y), `Height*${numberText((height - point.y) / height)}`) +
      cel("DirX", direction.x) + cel("DirY", -direction.y) + cel("Type", 0), "Connection");
  }).join(""));
  const imported = shape.imported;
  const transform = shapeTransform(x, y, width, height, diagram.height) + layerCell(diagram, shape) +
    (shape.rotation || imported ? cel("Angle", -(shape.rotation ?? 0) * Math.PI / 180) : "") +
    (shape.flipX || imported ? cel("FlipX", shape.flipX ? 1 : 0) : "") +
    (shape.flipY || imported ? cel("FlipY", shape.flipY ? 1 : 0) : "") +
    (imported?.resizeMode !== undefined ? cel("ResizeMode", imported.resizeMode) : "");
  const visible = shapeOutlineVisible(kind);
  const importedText = imported?.text ? importedTextXml(shape) : undefined;
  const heading = kind === "heading";
  const annotationInset = annotationTextInset(kind);
  const topText = heading || kind === "window" || kind === "table";
  const style = cel("FillForegnd", shape.fill) + (imported?.fillBackground ? cel("FillBkgnd", imported.fillBackground) : "") +
    cel("FillPattern", shape.fillHidden ? 0 : imported?.fillPattern ?? (visible ? 1 : 0)) +
    cel("LineColor", shape.stroke) + cel("LineWeight", dimension(imported?.lineWeight ?? outlineWeight(kind))) +
    cel("LinePattern", shape.strokeHidden ? 0 : imported?.linePattern ?? (shapeStrokeVisible(kind) ? 1 : 0)) +
    (imported ? cel("Rounding", dimension(imported.rounding)) : "") +
    (importedText?.transform ?? (cel("VerticalAlign", topText ? 0 : kind === "actor" ? 2 : 1) +
      (isArchitecture(kind) ? cel("TopMargin", dimension(height * .6), "Height*0.6") + cel("BottomMargin", 0) : "") +
      (annotationInset ? cel("LeftMargin", dimension(width * annotationInset), `Width*${annotationInset}`) : "")));
  const protection = shape.locked ? shapeLocks.map(name => cel(name, 1)).join("") : "";
  const name = `NameU="Flow.${kind}.${id}" LineStyle="0" FillStyle="0" TextStyle="0"`;
  if (isCompound(kind)) {
    return `<Shape ID="${id}" Type="Group" ${name}>${transform}${style}${protection}${connectionPoints}${textStyle(shape.fontSize, shape.textColor, shape.bold, shapeTextOptions(shape))}${shapeMetadata(shape)}${compoundChildren(shape, allocateId)}</Shape>`;
  }
  const subpaths = shapeHoles(kind, width, height).map(points => {
    const hole = points.reverse().map(point => ({ x: point.x, y: height - point.y }));
    return [...hole, hole[0]];
  });
  const border = geometry([...outlinePoints, outlinePoints[0]], 0, { width, height, noLine: !visible, open: !visible, subpaths });
  const inner = shapeDetails(kind, width, height, shape.turn).map((points, index) =>
    geometry(points.map(point => ({ x: point.x, y: height - point.y })), index + 1, { open: true, width, height })).join("");
  const importedGeometry = importedShapePaths(shape)?.map((item, index) => {
    const [points, ...subpaths] = item.paths.map(path => path.map(point => ({ x: point.x, y: height - point.y })));
    return geometry(points, index, { width, height, open: item.noFill, noLine: item.noLine, subpaths });
  }).join("");
  const formatting = importedText?.formatting ?? textStyle(shape.fontSize, shape.textColor, shape.bold, { ...shapeTextOptions(shape), heading });
  const content = importedText?.content ?? textContent(shapeLabel(shape), heading);
  return `<Shape ID="${id}" Type="Shape" ${name}>${transform}${style}${protection}${importedGeometry ?? border + inner}${connectionPoints}${formatting}${shapeMetadata(shape)}${content}</Shape>`;
}

const shapeLocks = ["LockMoveX", "LockMoveY", "LockWidth", "LockHeight", "LockTextEdit", "LockFormat", "LockDelete"];

function textCell(name: string, value: string) {
  const safe = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  return cel(name, safe, '"' + safe.replaceAll('"', '""') + '"');
}

function shapeMetadata(shape: Shape) {
  const namedRow = (name: string, cells: string) => `<Row N="${name}">${cells}</Row>`;
  const fields = shape.fields?.length ? section("Property", shape.fields.map((field, index) =>
    namedRow(`FlowData${index + 1}`, textCell("Label", field.name) + cel("Type", 0) + textCell("Value", field.value))).join("")) : "";
  const template = shapeLabel(shape) !== shape.text
    ? namedRow("FlowLabel", textCell("Value", shape.text)) : "";
  const turn = shape.turn ? namedRow("FlowTurn", cel("Value", shape.turn)) : "";
  const font = shape.fontFamily ? namedRow("FlowFontFamily", textCell("Value", shape.fontFamily)) : "";
  const alignment = shape.textAlign ? namedRow("FlowTextAlign", textCell("Value", shape.textAlign)) : "";
  const visibility = (shape.fillHidden ? namedRow("FlowNoFill", cel("Value", shape.imported?.fillPattern ?? 1)) : "") +
    (shape.strokeHidden ? namedRow("FlowNoLine", cel("Value", shape.imported?.linePattern ?? 1)) : "");
  const header = shape.headerBold === false ? namedRow("FlowHeaderBold", cel("Value", 0)) : "";
  const imported = shape.imported ? namedRow("FlowImported", cel("Value", shape.imported.background ? 2 : 1)) : "";
  const data = compoundData(shape);
  const counts = !data ? "" : "cells" in data
    ? namedRow("FlowRows", cel("Value", data.cells.length)) + namedRow("FlowColumns", cel("Value", data.cells[0].length))
    : namedRow("FlowLanes", cel("Value", data.lanes.length));
  const user = section("User", namedRow("FlowAnchors", cel("Value", defaultAnchors.length)) + template + turn + counts + imported + font + alignment + visibility + header);
  const hyperlink = shape.link
    ? section("Hyperlink", namedRow("FlowLink", textCell("Address", shape.link) + cel("Default", 1))) : "";
  return fields + user + hyperlink;
}

function portIndex(endpoint: Endpoint) {
  return endpoint.port === undefined ? defaultAnchors.indexOf(endpoint.side) : defaultAnchors.length + endpoint.port;
}

function glueFormula(endpoint: Endpoint, shapes: Map<number, Shape>) {
  if (endpoint.point) return;
  const index = portIndex(endpoint) + 1;
  const ref = `Sheet.${endpoint.id}!`;
  const point = `PNT(${ref}Connections.X${index},${ref}Connections.Y${index})`;
  return shapes.get(endpoint.id)?.groupId ? `LOCTOPAR(${point},${ref}Width,Width)` : `PAR(${point})`;
}

function connectorXml(line: Connector, diagram: Diagram, shapes: Map<number, Shape>) {
  const points = connectorPoints(line, shapes);
  const format = connectorStyle(line);
  const hollow = format.body === "outline";
  const hasMail = format.symbol === "mail" && format.visible;
  const begin = { x: points[0].x, y: diagram.height - points[0].y };
  const end = { x: points.at(-1)!.x, y: diagram.height - points.at(-1)!.y };
  const angle = Math.atan2(end.y - begin.y, end.x - begin.x);
  const width = Math.hypot(end.x - begin.x, end.y - begin.y);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  function local({ x, y }: Point) {
    const dx = x - begin.x;
    const dy = diagram.height - y - begin.y;
    return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
  }
  const label = connectorLabel(line, points);
  if (hasMail && (format.labelPlacement === "auto" || format.labelPlacement === "center")) label.y -= format.labelSize;
  const labelPoint = local(label);
  const labelRadians = -label.angle * Math.PI / 180;
  const ends = resolveEnds(line, shapes)!;
  const transform = cel("BeginX", dimension(begin.x), glueFormula(ends.from, shapes)) + cel("BeginY", dimension(begin.y), glueFormula(ends.from, shapes)) +
    cel("EndX", dimension(end.x), glueFormula(ends.to, shapes)) + cel("EndY", dimension(end.y), glueFormula(ends.to, shapes)) +
    (line.from.point ? "" : cel("BegTrigger", 2, `_XFTRIGGER(Sheet.${line.from.id}!EventXFMod)`)) +
    (line.to.point ? "" : cel("EndTrigger", 2, `_XFTRIGGER(Sheet.${line.to.id}!EventXFMod)`)) +
    cel("PinX", dimension((begin.x + end.x) / 2), "(BeginX+EndX)*0.5") +
    cel("PinY", dimension((begin.y + end.y) / 2), "(BeginY+EndY)*0.5") +
    cel("Width", dimension(width), "SQRT((EndX-BeginX)^2+(EndY-BeginY)^2)") + cel("Height", 0) +
    cel("LocPinX", dimension(width / 2), "Width*0.5") + cel("LocPinY", 0) +
    cel("Angle", angle, "ATAN2(EndY-BeginY,EndX-BeginX)");
  const markerCode = (arrow: ConnectorStyle["startArrow"]) => hollow && arrow === "triangle" ? 0 : visioArrows[arrow];
  const style = cel("LineColor", line.stroke) + cel("LineWeight", dimension(hollow ? 1.4 : line.style?.width ?? 1.5)) +
    cel("LinePattern", format.visible ? visioPatterns[format.pattern] : 0) +
    (format.route === "orthogonal" && !hollow ? cel("ConLineJumpCode", format.jump ? 2 : 1) + cel("ConLineJumpStyle", 1) : "") +
    cel("Rounding", dimension(!hollow && format.route !== "curve" ? format.radius : 0)) +
    cel("BeginArrow", markerCode(format.startArrow)) + cel("BeginArrowSize", 2) +
    cel("EndArrow", markerCode(format.endArrow)) + cel("EndArrowSize", 2) +
    cel("FillForegnd", "#ffffff") + cel("FillPattern", format.visible && (hollow || hasMail) ? 1 : 0) + cel("ObjType", 2);
  const labelLines = line.text.split("\n");
  const labelWidth = line.importedLabel?.width ?? Math.max(48, Math.max(...labelLines.map(text => text.length)) * format.labelSize * 1.28);
  const labelHeight = line.importedLabel?.height ?? labelLines.length * format.labelSize * 1.45;
  const labelTransform = (line.labelBackground ? cel("TextBkgnd", line.labelBackground.color) +
    cel("TextBkgndTrans", line.labelBackground.transparency) : "") + cel("TxtPinX", dimension(labelPoint.x)) + cel("TxtPinY", dimension(labelPoint.y)) +
    cel("TxtWidth", dimension(labelWidth)) + cel("TxtHeight", dimension(labelHeight)) +
    cel("TxtLocPinX", dimension(labelWidth / 2), "TxtWidth*0.5") + cel("TxtLocPinY", dimension(labelHeight / 2), "TxtHeight*0.5") +
    cel("TxtAngle", labelRadians - angle, labelRadians ? `${numberText(labelRadians)}-Angle` : "-Angle") +
    cel("LeftMargin", 0) + cel("RightMargin", 0) +
    cel("TopMargin", 0) + cel("BottomMargin", 0) + cel("VerticalAlign", 1);
  const silhouette = hollow ? outlineConnector(points, format) : [];
  const path = silhouette.length ? geometry([...silhouette, silhouette[0]].map(local), 0, { width }) :
    geometry(points.map(local), 0, { open: true, width });
  const mail = hasMail ? mailSymbol(connectorLabel(line, points, "center", true)) : undefined;
  const mark = mail ? [mail.border, mail.fold].map((vertices, index) =>
    geometry([...vertices, vertices[0]].map(local), index + 1, { width })).join("") : "";
  const labels = line.startText || line.endText ? { startText: line.startText, endText: line.endText } : undefined;
  const floating = (line.from.floating ? 1 : 0) + (line.to.floating ? 2 : 0);
  const userRows = (floating ? `<Row N="FlowFloating">${cel("Value", floating)}</Row>` : "") +
    (line.labelOffsets ? `<Row N="FlowLabelOffsets">${textCell("Value", JSON.stringify(line.labelOffsets))}</Row>` : "") +
    (line.waypoints?.length ? `<Row N="FlowWaypoints">${textCell("Value", JSON.stringify(line.waypoints))}</Row>` : "") +
    (line.style ? `<Row N="FlowConnectorStyle">${textCell("Value", JSON.stringify(line.style))}</Row>` : "") +
    (labels ? `<Row N="FlowConnectorLabels">${textCell("Value", JSON.stringify(labels))}</Row>` : "") +
    (line.importedLabel ? `<Row N="FlowImportedLabel">${textCell("Value", JSON.stringify(line.importedLabel))}</Row>` : "");
  const metadata = userRows ? section("User", userRows) : "";
  const labelFormat = textStyle(format.labelSize, format.labelColor, format.labelBold, { italic: format.labelItalic });
  return `<Shape ID="${line.id}" Type="Shape" NameU="Flow.Connector.${line.id}" LineStyle="0" FillStyle="0" TextStyle="0">${transform}${layerCell(diagram, line)}${style}${labelTransform}${path}${mark}${labelFormat}${metadata}${textContent(line.text)}</Shape>`;
}

const visioPatterns = { solid: 1, dash: 2, dot: 3, "sparse-dot": 17 } satisfies Record<ConnectorStyle["pattern"], number>;
const visioArrows = { none: 0, triangle: 4, open: 1, circle: 10, diamond: 22 } satisfies Record<ConnectorStyle["startArrow"], number>;

function connectXml(line: Connector, endpoint: Endpoint, isStart: boolean) {
  if (endpoint.point) return "";
  const side = portIndex(endpoint);
  return `<Connect FromSheet="${line.id}" FromCell="${isStart ? "BeginX" : "EndX"}" FromPart="${isStart ? 9 : 12}" ToSheet="${endpoint.id}" ToCell="Connections.X${side + 1}" ToPart="${100 + side}"/>`;
}

function relationships(type: string, target: string) {
  return `<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${visioRelationships}/${type}" Target="${target}"/></Relationships>`;
}

export const vsdxMime = "application/vnd.ms-visio.drawing";

function translateDrawing(diagram: Diagram, dx: number, dy: number): Diagram {
  if (!dx && !dy) return diagram;
  return { ...diagram,
    shapes: diagram.shapes.map(shape => ({ ...shape, x: shape.x + dx, y: shape.y + dy })),
    connectors: diagram.connectors.map(line => ({
      ...line,
      from: line.from.point ? freeEnd({ x: line.from.point.x + dx, y: line.from.point.y + dy }) : line.from,
      to: line.to.point ? freeEnd({ x: line.to.point.x + dx, y: line.to.point.y + dy }) : line.to,
      waypoints: line.waypoints?.map(point => ({ x: point.x + dx, y: point.y + dy })),
    })),
  };
}

function exportPage(source: Diagram) {
  const bounds = drawingBounds(source);
  if (!bounds) return { diagram: source, metadata: "" };
  const axis = (start: number, length: number, minimum: number) => {
    const end = start + length;
    if (start >= 0 && end <= minimum) return { origin: 0, size: minimum };
    const origin = Math.floor(start) - 36;
    return { origin, size: Math.max(minimum, Math.ceil(end) + 36 - origin) };
  };
  const x = axis(bounds.x, bounds.width, source.width);
  const y = axis(bounds.y, bounds.height, source.height);
  if (!x.origin && !y.origin && x.size === source.width && y.size === source.height) return { diagram: source, metadata: "" };
  const frame = { x: x.origin, y: y.origin, width: source.width, height: source.height };
  return {
    diagram: { ...translateDrawing(source, -frame.x, -frame.y), width: x.size, height: y.size },
    metadata: section("User", `<Row N="FlowCanvas">${textCell("Value", JSON.stringify(frame))}</Row>`),
  };
}

function pageShapes(diagram: Diagram) {
  const shapes = new Map(diagram.shapes.map(shape => [shape.id, shape]));
  let next = nextId(diagram);
  const allocate = () => next++;
  const back: string[] = [], front: string[] = [];
  // Positions in the editor are absolute. Visio stores a child's pin in its immediate parent.
  const paths = new Map(diagram.shapes.map(item => [item, groupPath(item)]));
  function level(items: Shape[], origin: Point, height: number, depth: number): string {
    const groups = new Map<number, Shape[]>();
    for (const item of items) {
      const key = paths.get(item)![depth];
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }
    const result: string[] = [];
    for (const item of items) {
      const key = paths.get(item)![depth];
      const members = key ? groups.get(key) : [item];
      if (!members) continue;
      let xml: string;
      if (key) {
        groups.delete(key);
        const box = bounds(members.map(rotatedBox));
        const id = allocate();
        const transform = shapeTransform(box.x - origin.x, box.y - origin.y, box.width, box.height, height);
        const nested = level(members, box, box.height, depth + 1);
        xml = `<Shape ID="${id}" Type="Group" NameU="Flow.Group.${id}" LineStyle="0" FillStyle="0" TextStyle="0">` +
          transform + cel("FillPattern", 0) + cel("LinePattern", 0) + `<Shapes>${nested}</Shapes></Shape>`;
      } else {
        xml = shapeXml({ ...item, x: item.x - origin.x, y: item.y - origin.y }, { ...diagram, height }, allocate);
      }
      if (depth) result.push(xml);
      else (members.some(drawsBelowConnectors) ? back : front).push(xml);
    }
    return result.join("");
  }
  level([...diagram.shapes].sort(frameOrder), { x: 0, y: 0 }, diagram.height, 0);
  return back.join("") + diagram.connectors.map(line => connectorXml(line, diagram, shapes)).join("") + front.join("");
}

export async function writeVsdx(pages: Diagram[]) {
  if (!pages.length) throw new Error(t("文件中没有可编辑的页面。"));
  const zip = new JSZip();
  const visio = `xmlns="${visioNs}" xmlns:r="${officeRelationships}" xml:space="preserve"`;
  const parts = [
    ["/visio/document.xml", "drawing.main"],
    ["/visio/pages/pages.xml", "pages"],
    ...pages.map((_, i) => [`/visio/pages/page${i+1}.xml`, "page"]),
  ];
  zip.file("[Content_Types].xml", declaration +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    parts.map(([path, type]) => `<Override PartName="${path}" ContentType="application/vnd.ms-visio.${type}+xml"/>`).join("") +
    "</Types>");
  zip.file("_rels/.rels", declaration + relationships("document", "visio/document.xml"));
  zip.file("visio/_rels/document.xml.rels", declaration + relationships("pages", "pages/pages.xml"));
  zip.file("visio/pages/_rels/pages.xml.rels", declaration + `<Relationships xmlns="${packageRelationships}">` +
    pages.map((_, i) => `<Relationship Id="rId${i+1}" Type="${visioRelationships}/page" Target="page${i+1}.xml"/>`).join("") +
    "</Relationships>");
  zip.file("visio/document.xml", declaration +
    `<VisioDocument ${visio}><DocumentSettings TopPage="0" DefaultLineStyle="0" DefaultFillStyle="0" DefaultTextStyle="0"/>` +
    `<FaceNames>${visioFonts.map(name => `<FaceName NameU="${xmlAttribute(name)}"/>`).join("")}</FaceNames>` +
    '<StyleSheets><StyleSheet ID="0" NameU="No Style" Name="No Style">' +
    cel("EnableLineProps", 1) + cel("EnableFillProps", 1) + cel("EnableTextProps", 1) + "</StyleSheet></StyleSheets></VisioDocument>");
  const index = pages.map((source, i) => {
    const { diagram, metadata } = exportPage(source);
    const name = xmlAttribute(diagram.title.replace(/[\u0000-\u001F]/g, "")) || `Page-${i+1}`;
    const shapeMap = new Map(diagram.shapes.map(node => [node.id, node]));
    const connects = diagram.connectors.map(line => {
      const ends = resolveEnds(line, shapeMap)!;
      return connectXml(line, ends.from, true) + connectXml(line, ends.to, false);
    }).join("");
    zip.file(`visio/pages/page${i+1}.xml`, declaration +
      `<PageContents ${visio}><Shapes>${pageShapes(diagram)}</Shapes>` +
      (connects ? `<Connects>${connects}</Connects>` : "") + "</PageContents>");
    return `<Page ID="${i}" Name="${name}" NameU="Page-${i+1}" ViewScale="1" ViewCenterX="${numberText(dimension(diagram.width / 2))}" ViewCenterY="${numberText(dimension(diagram.height / 2))}"><PageSheet>` +
      cel("PageWidth", dimension(diagram.width)) + cel("PageHeight", dimension(diagram.height)) +
      cel("PageScale", 1) + cel("DrawingScale", 1) + cel("DrawingSizeType", 0) + layerXml(diagram) + metadata +
      `</PageSheet><Rel r:id="rId${i+1}"/></Page>`;
  });
  zip.file("visio/pages/pages.xml", declaration + `<Pages ${visio}>${index.join("")}</Pages>`);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

function children(element: Element | undefined, name: string) {
  return Array.from(element?.children ?? []).filter(child => child.localName === name);
}

function child(element: Element | undefined, name: string) {
  return children(element, name)[0];
}

// Keep the elements, not the numeric values: nested groups update their pins in place.
const cellsByElement = new WeakMap<Element, Map<string, Element>>();
function cellIndex(element: Element) {
  let index = cellsByElement.get(element);
  if (!index) {
    index = new Map();
    for (const cell of children(element, "Cell")) {
      const name = cell.getAttribute("N");
      if (name && !index.has(name)) index.set(name, cell);
    }
    cellsByElement.set(element, index);
  }
  return index;
}

function value(element: Element | undefined, name: string) {
  return element ? cellIndex(element).get(name)?.getAttribute("V") ?? undefined : undefined;
}

function sectionAt(element: Element | undefined, name: string) {
  return children(element, "Section").find(item => item.getAttribute("N") === name);
}

function readUserValue(element: Element | undefined, name: string): unknown {
  const entry = children(sectionAt(element, "User"), "Row").find(item => item.getAttribute("N") === name);
  const data = value(entry, "Value");
  if (!data) return undefined;
  try {
    return JSON.parse(data);
  } catch {
    return undefined;
  }
}

function readCanvasFrame(sheet: Element | undefined) {
  const frame = readUserValue(sheet, "FlowCanvas");
  if (!frame || typeof frame !== "object") return undefined;
  const { x, y, width, height } = frame as Record<string, unknown>;
  if (typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y) &&
    typeof width === "number" && Number.isFinite(width) && width >= 30 &&
    typeof height === "number" && Number.isFinite(height) && height >= 24) return { x, y, width, height };
}

function readWaypoints(element: Element): Point[] | undefined {
  const points = readUserValue(element, "FlowWaypoints");
  if (!Array.isArray(points) || !points.length || !points.every(point =>
    point && Number.isFinite(point.x) && Number.isFinite(point.y))) return undefined;
  return points.map(({ x, y }) => ({ x, y }));
}

function connectorFrame(element: Element, height: number) {
  const cell = (name: string, fallback: number) => numeric(value(element, name), fallback);
  const from = { x: cell("BeginX", 0), y: cell("BeginY", 0) };
  const to = { x: cell("EndX", 0), y: cell("EndY", 0) };
  const width = Math.hypot(to.x - from.x, to.y - from.y);
  const angle = cell("Angle", Math.atan2(to.y - from.y, to.x - from.x));
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const pinX = cell("PinX", (from.x + to.x) / 2), pinY = cell("PinY", (from.y + to.y) / 2);
  const locX = cell("LocPinX", width / 2), locY = cell("LocPinY", 0);
  const sx = cell("FlipX", 0) ? -1 : 1, sy = cell("FlipY", 0) ? -1 : 1;
  const world = ({ x, y }: Point) => ({
    x: (pinX + sx * (x - locX) * cos - sy * (y - locY) * sin) * inches,
    y: height - (pinY + sx * (x - locX) * sin + sy * (y - locY) * cos) * inches,
  });
  return { world, width, angle, direction: sx * sy };
}

function importedRoute(element: Element, height: number, from: Point, to: Point): {
  route: ConnectorStyle["route"]; waypoints?: Point[];
} | undefined {
  const geometry = sectionAt(element, "Geometry");
  if (!geometry) return undefined;
  const frame = connectorFrame(element, height);
  const paths = linearPaths(geometry, frame.width, 0);
  if (!paths || paths.length !== 1) return undefined;
  if (paths[0].length === 2) return { route: "straight" };
  const interior = paths[0].slice(1, -1).map(point => {
    const { x, y } = frame.world(point);
    return { x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) };
  });
  const points = [from, ...interior.map(point => ({ ...point })), to];
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    const axis = Math.abs(previous.x - current.x) < .02 ? "x" : Math.abs(previous.y - current.y) < .02 ? "y" : undefined;
    if (!axis) return { route: "polyline", waypoints: interior };
    if (index < points.length - 1) current[axis] = previous[axis];
    else {
      for (let back = index - 1; back > 0 && Math.abs(points[back][axis] - current[axis]) < .02; back--) {
        points[back][axis] = current[axis];
      }
    }
  }
  return { route: "orthogonal", waypoints: points.slice(1, -1) };
}

function readImportedLabel(element: Element, height: number, from: Point, to: Point, exported: boolean): Connector["importedLabel"] {
  const saved = readUserValue(element, "FlowImportedLabel");
  if (saved && typeof saved === "object") {
    const { along, offset, angle, width, height } = saved as Record<string, unknown>;
    if ([along, offset, angle, width, height].every(value => typeof value === "number" && Number.isFinite(value))) {
      return { along, offset, angle, width, height } as NonNullable<Connector["importedLabel"]>;
    }
  }
  if (exported || !child(element, "Text")?.textContent || value(element, "TxtPinX") === undefined ||
    value(element, "TxtPinY") === undefined) return undefined;
  const frame = connectorFrame(element, height);
  const cell = (name: string, fallback: number) => numeric(value(element, name), fallback);
  const width = cell("TxtWidth", 1.2), boxHeight = cell("TxtHeight", .22);
  const angle = cell("TxtAngle", 0);
  const dx = width / 2 - cell("TxtLocPinX", width / 2), dy = boxHeight / 2 - cell("TxtLocPinY", boxHeight / 2);
  const pin = frame.world({ x: cell("TxtPinX", 0) + dx * Math.cos(angle) - dy * Math.sin(angle),
    y: cell("TxtPinY", 0) + dx * Math.sin(angle) + dy * Math.cos(angle) });
  const vx = to.x - from.x, vy = to.y - from.y;
  const length = Math.hypot(vx, vy);
  if (!length) return undefined;
  const x = pin.x - from.x, y = pin.y - from.y;
  return { along: (x * vx + y * vy) / length ** 2, offset: (y * vx - x * vy) / length,
    angle: Number((-(frame.angle + frame.direction * angle) * 180 / Math.PI).toFixed(4)), width: px(width), height: px(boxHeight) };
}

function readConnectorLabels(element: Element): Pick<Connector, "startText" | "endText"> {
  const labels = readUserValue(element, "FlowConnectorLabels");
  if (!labels || typeof labels !== "object") return {};
  const { startText, endText } = labels as Record<string, unknown>;
  return {
    ...(typeof startText === "string" && startText && { startText }),
    ...(typeof endText === "string" && endText && { endText }),
  };
}

function readLineStyle(element: Element, exported: boolean) {
  const saved = readUserValue(element, "FlowConnectorStyle");
  const jumpCode = value(element, "ConLineJumpCode");
  const jump = jumpCode === "2" ? true : ["1", "3", "4"].includes(jumpCode ?? "") ? false : undefined;
  if (saved || exported) {
    const style = readConnectorStyle(saved);
    if (jump === false) style.jump = false;
    else if (jump) delete style.jump;
    return style;
  }
  const pattern = value(element, "LinePattern");
  const weight = value(element, "LineWeight");
  const rounding = value(element, "Rounding");
  const character = child(sectionAt(element, "Character"), "Row");
  const flags = numeric(value(character, "Style"), 0);
  const fontSize = value(character, "Size");
  const arrow = (name: string) => {
    const code = value(element, name);
    return Object.entries(visioArrows).find(([, number]) => String(number) === code)?.[0];
  };
  return readConnectorStyle({
    jump, visible: pattern === undefined ? undefined : pattern !== "0",
    pattern: Object.entries(visioPatterns).find(([, number]) => String(number) === pattern)?.[0],
    width: weight === undefined ? undefined : px(numeric(weight, dimension(1.5))),
    radius: rounding === undefined ? undefined : px(numeric(rounding, 0)),
    startArrow: arrow("BeginArrow"), endArrow: arrow("EndArrow"),
    labelSize: fontSize === undefined ? undefined : px(numeric(fontSize, dimension(12))),
    labelColor: value(character, "Color") ? color(value(character, "Color"), "#4c5d71") : undefined,
    labelBold: character ? (flags & 1) !== 0 : undefined,
    labelItalic: character ? (flags & 2) !== 0 : undefined,
  });
}

function numeric(value: string | undefined, fallback: number) {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function color(value: string | undefined, fallback: string) {
  if (value === "0") return "#000000";
  if (value === "1") return "#ffffff";
  return /^#[0-9a-f]{6}$/i.test(value ?? "") ? value!.toLowerCase() : fallback;
}

function id(element: Element, name = "ID") {
  const result = Number(element.getAttribute(name));
  if (!Number.isSafeInteger(result) || result <= 0 || result >= 4294967295) throw new Error(t("文件中存在无效的图形编号。"));
  return result;
}

async function readXml(zip: JSZip, part: string) {
  const entry = zip.file(part);
  if (!entry) throw new Error(t("文件缺少 Visio 部件 {part}。", { part }));
  const contents = await entry.async("string");
  if (contents.length > 5_000_000 || /<!DOCTYPE/i.test(contents)) throw new Error(t("文件中的 XML 部件超出读取范围。"));
  const xml = new DOMParser().parseFromString(contents, "application/xml");
  if (xml.getElementsByTagName("parsererror").length) throw new Error(t("Visio 文件中的 XML 无法读取。"));
  return xml.documentElement;
}

async function relatedPart(zip: JSZip, source: string, type: string, relationshipId?: string) {
  const slash = source.lastIndexOf("/");
  const directory = source.slice(0, slash + 1);
  const path = source ? `${directory}_rels/${source.slice(slash + 1)}.rels` : "_rels/.rels";
  const root = await readXml(zip, path);
  const entry = children(root, "Relationship").find(item =>
    item.getAttribute("Type")?.endsWith(`/${type}`) &&
    (!relationshipId || item.getAttribute("Id") === relationshipId));
  const target = entry?.getAttribute("Target");
  if (!target || entry?.getAttribute("TargetMode") === "External" || target.includes("\\")) throw new Error(t("文件中的 Visio 部件关系无效。"));
  const resolved = new URL(target, `https://vsdx.local/${directory}`);
  if (resolved.host !== "vsdx.local" || resolved.search || resolved.hash) throw new Error(t("文件引用了外部部件。"));
  return decodeURIComponent(resolved.pathname.slice(1));
}

async function masterShapes(zip: JSZip, documentPart: string, pagePart: string, objects: Element[]) {
  const entries = new Map<string, { name: string; shape?: Element }>();
  const used = new Set(objects.map(item => item.getAttribute("Master")).filter((item): item is string => item !== null));
  if (!used.size) return entries;
  let part: string;
  try {
    part = await relatedPart(zip, pagePart, "masters");
  } catch {
    part = await relatedPart(zip, documentPart, "masters");
  }
  const masters = children(await readXml(zip, part), "Master");
  for (const master of masters) {
    const masterId = master.getAttribute("ID") ?? "";
    if (!used.has(masterId)) continue;
    const rel = child(master, "Rel")?.getAttributeNS(officeRelationships, "id");
    const masterPart = rel ? await relatedPart(zip, part, "master", rel) : undefined;
    const root = masterPart ? await readXml(zip, masterPart) : undefined;
    entries.set(masterId, {
      name: master.getAttribute("NameU") ?? master.getAttribute("Name") ?? "",
      shape: child(child(root, "Shapes"), "Shape"),
    });
  }
  return entries;
}

function linearPaths(geometry: Element, width: number, height: number) {
  const paths: Point[][] = [];
  for (const entry of children(geometry, "Row")) {
    if (entry.getAttribute("Del") === "1") continue;
    const type = entry.getAttribute("T");
    const x = numeric(value(entry, "X"), NaN);
    const y = numeric(value(entry, "Y"), NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    const point = type?.startsWith("Rel") ? { x: x * width, y: y * height } : { x, y };
    if (type === "MoveTo" || type === "RelMoveTo") paths.push([point]);
    else if ((type === "LineTo" || type === "RelLineTo") && paths.length) paths.at(-1)!.push(point);
    else return undefined;
  }
  const drawable = paths.filter(path => path.length >= 2);
  return drawable.length ? drawable : undefined;
}

function readShapeGeometry(element: Element, master: Element | undefined, width: number, height: number): ShapeGeometry[] | undefined {
  const sections = (shape: Element | undefined) => children(shape, "Section").filter(section =>
    section.getAttribute("N") === "Geometry" && section.getAttribute("Del") !== "1" && value(section, "NoShow") !== "1");
  const local = sections(element);
  const source = local.length ? local : sections(master);
  const parsed: ShapeGeometry[] = [];
  for (const section of source) {
    const paths = linearPaths(section, width, height);
    if (!paths) return undefined;
    parsed.push({ paths: paths.map(path => path.map(point => ({
      x: Number((point.x / width).toFixed(8)), y: Number((1 - point.y / height).toFixed(8)),
    }))), noFill: value(section, "NoFill") === "1", noLine: value(section, "NoLine") === "1" });
  }
  return parsed.length ? parsed : undefined;
}

function rectangleGeometry(geometry: ShapeGeometry[] | undefined) {
  const sides = geometry?.[0]?.paths[0];
  if (geometry?.length !== 1 || geometry[0].paths.length !== 1 || sides?.length !== 5) return false;
  const corners = sides.slice(0, -1);
  const first = corners[0], last = sides[4];
  return first.x === last.x && first.y === last.y && corners.every(({ x, y }, i) => {
    const next = sides[i + 1];
    return (x === 0 || x === 1) && (y === 0 || y === 1) && ((x === next.x) !== (y === next.y));
  }) && new Set(corners.map(point => `${point.x},${point.y}`)).size === 4;
}

function shapeKind(name: string, element: Element, master: Element | undefined, paths: ShapeGeometry[] | undefined): ShapeKind {
  const exported = /^Flow\.([a-z]+)\./.exec(name)?.[1];
  if (exported && shapeTypes.some(item => item.kind === exported)) return exported as ShapeKind;
  const flowNames: [RegExp, ShapeKind][] = [
    [/terminator|start\/end|start end|开始|结束/i, "terminal"],
    [/decision|判断|决策|diamond/i, "decision"],
    [/subprocess|predefined process|预定义过程/i, "subprocess"],
    [/document|文档/i, "document"],
    [/input.*output|^data\b|parallelogram|输入/i, "data"],
    [/cylinder|database|数据库|圆柱/i, "cylinder"],
    [/cube|3d box|立方体|立体框/i, "cube"],
    [/callout|speech bubble|对话框/i, "callout"],
    [/^note\b|sticky note|便签/i, "note"],
    [/rounded rectangle|圆角矩形/i, "rounded"],
    [/triangle|三角形/i, "triangle"],
    [/hexagon|六边形/i, "hexagon"],
    [/trapezoid|trapezium|梯形/i, "trapezoid"],
    [/ellipse|oval|椭圆/i, "ellipse"],
    [/^circle\b|^圆形/i, "circle"],
    [/^square\b|正方形/i, "square"],
    [/^process\b|处理|流程/i, "process"],
    [/rectangle|矩形/i, "rectangle"],
    [/^text|^文本/i, "text"],
  ];
  const known = flowNames.find(([pattern]) => pattern.test(name));
  if (known) return known[1];
  const geometry = sectionAt(element, "Geometry") ?? (master ? sectionAt(master, "Geometry") : undefined);
  const rows = children(geometry, "Row");
  if (rows.some(item => item.getAttribute("T") === "Ellipse")) return "ellipse";
  const fill = value(element, "FillPattern") ?? value(master, "FillPattern");
  const line = value(element, "LinePattern") ?? value(master, "LinePattern");
  if (child(element, "Text") && fill === "0" && (!geometry || line === "0" || paths?.every(section => section.noLine))) return "text";
  if (rectangleGeometry(paths)) return numeric(value(element, "Rounding") ?? value(master, "Rounding"), 0) ? "rounded" : "rectangle";
  if (paths) return "custom";
  throw new Error(t("当前版本无法编辑图形「{name}」。", { name: name || element.getAttribute("ID") || "" }));
}

interface ImportedShape {
  shape: Shape;
  anchors: readonly Anchor[];
}

function readTextBlock(element: Element, master: Element | undefined, width: number, height: number): ShapeTextBlock | undefined {
  const text = child(element, "Text");
  if (!text?.textContent) return undefined;
  const cell = (name: string) => value(element, name) ?? value(master, name);
  const paragraph = child(sectionAt(element, "Paragraph"), "Row") ?? child(sectionAt(master, "Paragraph"), "Row");
  const characters = children(sectionAt(element, "Character") ?? sectionAt(master, "Character"), "Row");
  const formats = new Map(characters.map((item, index) => {
    const flags = numeric(value(item, "Style"), 0);
    return [item.getAttribute("IX") ?? String(index), {
      size: px(numeric(value(item, "Size"), dimension(15))), color: color(value(item, "Color"), "#243449"),
      bold: (flags & 1) !== 0, ...((flags & 2) !== 0 && { italic: true }), ...((flags & 4) !== 0 && { underline: true }),
    }];
  }));
  const primary = formats.get("0");
  const lines: ShapeTextBlock["lines"] = [];
  let index = 0, format = "0";
  for (const node of text.childNodes) {
    if (node.nodeType === 1 && (node as Element).localName === "cp") format = (node as Element).getAttribute("IX") ?? "0";
    if (node.nodeType !== 3 && node.nodeType !== 4) continue;
    const rows = (node.nodeValue ?? "").split("\n");
    rows.forEach((row, offset) => {
      if (!row || lines[index + offset] !== undefined) return;
      const style = formats.get(format);
      lines[index + offset] = style && (style.size !== primary?.size || style.color !== primary?.color || style.bold !== primary?.bold ||
        style.italic !== primary?.italic || style.underline !== primary?.underline)
        ? style : null;
    });
    index += rows.length - 1;
  }
  const w = numeric(cell("TxtWidth"), width);
  const h = numeric(cell("TxtHeight"), height);
  const localX = numeric(cell("TxtLocPinX"), w / 2), localY = numeric(cell("TxtLocPinY"), h / 2);
  const x = numeric(cell("TxtPinX"), width / 2) - localX;
  const y = height - numeric(cell("TxtPinY"), height / 2) - (h - localY);
  const align = value(paragraph, "HorzAlign");
  const vertical = cell("VerticalAlign");
  const spacing = numeric(value(paragraph, "SpLine"), -1.2);
  const fraction = (part: number, whole: number) => Number((part / whole).toFixed(8));
  return { x: fraction(x, width), y: fraction(y, height), width: fraction(w, width), height: fraction(h, height),
    localPin: { x: w ? fraction(localX, w) : .5, y: h ? fraction(localY, h) : .5 },
    horizontal: align === "0" ? "left" : align === "2" ? "right" : "center",
    vertical: vertical === "0" ? "top" : vertical === "2" ? "bottom" : "middle",
    margins: { left: px(numeric(cell("LeftMargin"), 0)), top: px(numeric(cell("TopMargin"), 0)),
      right: px(numeric(cell("RightMargin"), 0)), bottom: px(numeric(cell("BottomMargin"), 0)) },
    spacing: spacing < 0 ? -spacing : 1.2, lines: Array.from(lines, style => style ?? null),
  };
}

function readCompound(kind: CompoundKind, element: Element, userCell: (name: string) => string | undefined) {
  const parts = new Map(children(child(element, "Shapes"), "Shape").map(item => [item.getAttribute("NameU"),
    child(item, "Text")?.textContent ?? ""]));
  const text = (key: string) => parts.get(`FlowRegion.${key}`) ?? "";
  const count = (name: string, max: number) => clamp(Math.trunc(numeric(userCell(name), 3)), 1, max);
  if (kind === "container") return { text: text("title"), compound: { lanes: [] } };
  if (kind === "tablegrid" || kind === "umlclass") {
    const rows = kind === "umlclass" ? 3 : count("FlowRows", compoundLimits.rows);
    const columns = kind === "umlclass" ? 1 : count("FlowColumns", compoundLimits.columns);
    return { compound: { cells: Array.from({ length: rows }, (_, row) =>
      Array.from({ length: columns }, (_, column) => text(`cell-${row}-${column}`))) } };
  }
  const lanes = count("FlowLanes", compoundLimits.lanes);
  return { text: text("title"), compound: { lanes: Array.from({ length: lanes }, (_, lane) => text(`lane-${lane}`)) } };
}

function readShape(element: Element, pageHeight: number, master: { shape?: Element; name: string } | undefined, behindLines: boolean): ImportedShape {
  const ownName = element.getAttribute("NameU") ?? element.getAttribute("Name") ?? "";
  const inherited = (name: string) => value(element, name) ?? value(master?.shape, name);
  const nativeWidth = numeric(inherited("Width"), 1.5);
  const nativeHeight = numeric(inherited("Height"), .6);
  const width = px(nativeWidth);
  const height = px(nativeHeight);
  if (width <= 0 || height <= 0) throw new Error(t("文件中的图形尺寸无效。"));
  const flipX = Boolean(numeric(inherited("FlipX"), 0));
  const flipY = Boolean(numeric(inherited("FlipY"), 0));
  const rotation = Number((-numeric(inherited("Angle"), 0) * 180 / Math.PI % 360).toFixed(6));
  const offset = rotate({
    x: (flipX ? -1 : 1) * (width / 2 - px(numeric(inherited("LocPinX"), dimension(width / 2)))),
    y: (flipY ? -1 : 1) * (px(numeric(inherited("LocPinY"), dimension(height / 2))) - height / 2),
  }, rotation);
  const centerX = px(numeric(inherited("PinX"), dimension(width / 2))) + offset.x;
  const centerY = pageHeight - px(numeric(inherited("PinY"), dimension(height / 2))) + offset.y;
  const userRows = children(sectionAt(element, "User"), "Row");
  const userCell = (name: string) => value(userRows.find(entry => entry.getAttribute("N") === name), "Value");
  const native = !/^Flow\./.test(ownName);
  const marker = userCell("FlowImported");
  const noFill = userCell("FlowNoFill");
  const noLine = userCell("FlowNoLine");
  const geometry = native || marker ? readShapeGeometry(element, master?.shape, nativeWidth, nativeHeight) : undefined;
  const kind = shapeKind(master?.name || ownName, element, master?.shape, geometry);
  const shape = createShape(kind, id(element), { x: centerX, y: centerY }, child(element, "Text")?.textContent ?? "");
  const imported: ImportedShapeFormat | undefined = !isCompound(kind) && (native || marker === "1" || marker === "2") ? {
    fillPattern: numeric(noFill ?? inherited("FillPattern"), shapeOutlineVisible(kind) ? 1 : 0),
    fillBackground: inherited("FillBkgnd"),
    resizeMode: inherited("ResizeMode") === undefined ? undefined : numeric(inherited("ResizeMode"), 0),
    linePattern: numeric(noLine ?? inherited("LinePattern"), shapeStrokeVisible(kind) ? 1 : 0),
    lineWeight: px(numeric(inherited("LineWeight"), dimension(1.35))), rounding: px(numeric(inherited("Rounding"), 0)),
    ...(geometry && { geometry }),
    ...(marker === "2" || (native && behindLines) ? { background: true } : {}),
  } : undefined;
  if (imported) {
    const text = readTextBlock(element, master?.shape, nativeWidth, nativeHeight);
    if (text) imported.text = text;
  }
  const character = child(sectionAt(element, "Character"), "Row") ?? (master?.shape ? child(sectionAt(master.shape, "Character"), "Row") : undefined);
  const fields = children(sectionAt(element, "Property"), "Row").flatMap(entry => {
    const name = value(entry, "Label") || entry.getAttribute("N");
    return name && entry.getAttribute("Del") !== "1" ? [{ name, value: value(entry, "Value") ?? "" }] : [];
  });
  const compound = isCompound(kind) ? readCompound(kind, element, userCell) : undefined;
  const font = userCell("FlowFontFamily");
  const alignment = userCell("FlowTextAlign");
  const textFlags = numeric(value(character, "Style"), 0);
  const turn = Number(userCell("FlowTurn"));
  const groupId = Number(userCell("FlowGroup"));
  // Earlier Flow files have four built-in slots, followed by any custom ports.
  const anchors = Number(userCell("FlowAnchors")) === defaultAnchors.length ? defaultAnchors : sides;
  const link = children(sectionAt(element, "Hyperlink"), "Row").map(entry => webLink(value(entry, "Address") ?? "")).find(Boolean);
  const locked = shapeLocks.every(name => inherited(name) === "1");
  const customPorts = /^Flow\./.test(ownName) ? children(sectionAt(element, "Connection"), "Row")
    .filter(entry => Number(entry.getAttribute("IX")) >= anchors.length)
    .sort((a, b) => Number(a.getAttribute("IX")) - Number(b.getAttribute("IX")))
    .map(entry => {
      const dx = numeric(value(entry, "DirX"), 0);
      const dy = numeric(value(entry, "DirY"), 0);
      const side: Side = dx ? dx > 0 ? "right" : "left" : dy < 0 ? "bottom" : "top";
      const x = numeric(value(entry, "X"), 0) / dimension(width);
      const y = 1 - numeric(value(entry, "Y"), 0) / dimension(height);
      return { x: Number(x.toFixed(5)), y: Number(y.toFixed(5)), side };
    }) : [];
  return {
    anchors,
    shape: {
      ...shape, ...(flipX && { flipX }), ...(flipY && { flipY }), ...(rotation && { rotation }), width, height, x: centerX - width / 2, y: centerY - height / 2,
      text: userCell("FlowLabel") ?? compound?.text ?? shape.text,
      fill: color(inherited("FillForegnd"), shape.fill), stroke: color(inherited("LineColor"), shape.stroke),
      textColor: color(value(character, "Color"), shape.textColor), fontSize: px(numeric(value(character, "Size"), dimension(15))),
      bold: (textFlags & 1) !== 0,
      ...(noFill !== undefined && { fillHidden: true }), ...(noLine !== undefined && { strokeHidden: true }),
      ...(userCell("FlowHeaderBold") === "0" && { headerBold: false }),
      ...((textFlags & 2) !== 0 && { italic: true }), ...((textFlags & 4) !== 0 && { underline: true }),
      ...(font && isShapeFont(font) && { fontFamily: font }),
      ...((alignment === "left" || alignment === "center" || alignment === "right") && { textAlign: alignment }),
      ...(Number.isSafeInteger(groupId) && groupId > 0 && { groupId }),
      ...(locked && { locked }), ...(link && { link }), ...(fields.length > 0 && { fields }),
      ...(customPorts.length > 0 && { customPorts }),
      ...(isArrowShape(kind) && (turn === 1 || turn === 2 || turn === 3) && { turn }),
      ...(compound && { compound: compound.compound }),
      ...(imported && { imported }),
    },
  };
}

function readEndpoint(link: Element | undefined, line: Element, name: string, height: number, shapes: Map<number, ImportedShape>, exported: boolean): Endpoint {
  if (!link) {
    const x = numeric(value(line, name + "X"), NaN), y = numeric(value(line, name + "Y"), NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(t("连线缺少有效的端点坐标。"));
    return freeEnd({ x: px(x), y: height - px(y) });
  }
  const shapeId = id(link, "ToSheet");
  const imported = shapes.get(shapeId);
  if (!imported) throw new Error(t("文件中的连接线引用了不存在的图形。"));
  const { shape, anchors } = imported;
  const pointIndex = Number(/^Connections\.X(\d+)$/.exec(link.getAttribute("ToCell") ?? "")?.[1]) - 1;
  const port = pointIndex - anchors.length;
  const custom = exported ? shape.customPorts?.[port] : undefined;
  if (custom) return { id: shapeId, side: custom.side, port };
  if (exported && anchors[pointIndex]) return { id: shapeId, side: anchors[pointIndex] };
  const position = {
    x: px(numeric(value(line, name + "X"), dimension(shape.x + shape.width / 2))),
    y: height - px(numeric(value(line, name + "Y"), dimension(height - shape.y - shape.height / 2))),
  };
  const side = closestSide(shape, position);
  if (!exported && value(line, name + "X") !== undefined && value(line, name + "Y") !== undefined) {
    const distance = (point: Point) => Math.hypot(point.x - position.x, point.y - position.y);
    const matching = defaultAnchors.find(anchor => distance(absolutePort(shape, anchor)) < .02);
    if (matching) return { id: shapeId, side: matching };
    const ports = shape.customPorts ??= [];
    const existing = ports.findIndex((_, index) => distance(absolutePort(shape, side, index)) < .02);
    if (existing >= 0) return { id: shapeId, side: ports[existing].side, port: existing };
    const local = rotateOnShape(shape, position, true);
    ports.push({ x: Number(((local.x - shape.x) / shape.width).toFixed(5)),
      y: Number(((local.y - shape.y) / shape.height).toFixed(5)), side });
    return { id: shapeId, side, port: ports.length - 1 };
  }
  return { id: shapeId, side };
}

// Flatten the transforms for canvas editing while retaining the group hierarchy.
// Visio's upward Y axis is converted to canvas coordinates later in readShape.
function pageObjects(root: Element, connections: Element[]) {
  const objects: Element[] = [];
  const membership = new Map<number, number[]>();
  const targets = new Set(connections.map(entry => entry.getAttribute("ToSheet")));
  function visit(item: Element, origin: Point, radians: number, sx: number, sy: number, path: number[]) {
    const kind = /^Flow\.([a-z]+)\./.exec(item.getAttribute("NameU") ?? "")?.[1] ?? "";
    const nested = children(child(item, "Shapes"), "Shape");
    const container = nested.length > 0 && !isCompound(kind);
    const itemId = id(item);
    if (container) {
      if (path.length >= 64) throw new Error(t("组合嵌套过深。"));
      path = [...path, itemId];
    }
    if (path.length) {
      membership.set(itemId, path);
      const cells = cellIndex(item);
      const n = (name: string, fallback = 0) => numeric(value(item, name), fallback);
      function write(name: string, number: number) {
        const cell = cells.get(name) ?? item.ownerDocument.createElementNS(visioNs, "Cell");
        cell.setAttribute("N", name);
        cell.setAttribute("V", numberText(number));
        if (!cell.parentNode) {
          item.appendChild(cell);
          cells.set(name, cell);
        }
      }
      const project = (prefix: string) => {
        const p = rotate({ x: sx * n(prefix + "X"), y: sy * n(prefix + "Y") }, radians * 180 / Math.PI);
        return { x: origin.x + p.x, y: origin.y + p.y };
      };
      // A reflection reverses the direction of a descendant's rotation.
      const angle = radians + sx * sy * n("Angle");
      const flipX = sx * (n("FlipX") ? -1 : 1), flipY = sy * (n("FlipY") ? -1 : 1);
      const pin = project("Pin");
      const local = rotate({ x: flipX * n("LocPinX", n("Width") / 2), y: flipY * n("LocPinY", n("Height") / 2) },
        angle * 180 / Math.PI);
      const offset = { x: pin.x - local.x, y: pin.y - local.y };
      for (const prefix of ["Pin", "Begin", "End"]) {
        if (!cells.has(prefix + "X") || !cells.has(prefix + "Y")) continue;
        const point = project(prefix);
        write(prefix + "X", point.x);
        write(prefix + "Y", point.y);
      }
      if (cells.has("Angle") || !cells.has("BeginX")) {
        if (radians || sx * sy < 0) write("Angle", angle);
        if (sx < 0) write("FlipX", Number(flipX < 0));
        if (sy < 0) write("FlipY", Number(flipY < 0));
      }
      if (container) {
        if (sectionAt(item, "Geometry") || child(item, "Text")?.textContent?.trim() || targets.has(String(itemId))) objects.push(item);
        const layer = cells.get("LayerMember");
        for (const member of nested) {
          if (layer && !cellIndex(member).has("LayerMember")) {
            const inherited = layer.cloneNode(true) as Element;
            member.appendChild(inherited);
            cellIndex(member).set("LayerMember", inherited);
          }
          visit(member, offset, angle, flipX, flipY, path);
        }
        return;
      }
    }
    objects.push(item);
  }
  for (const item of children(child(root, "Shapes"), "Shape")) visit(item, { x: 0, y: 0 }, 0, 1, 1, []);
  return { objects, membership };
}

export async function readVsdx(data: ArrayBuffer): Promise<Diagram[]> {
  if (data.byteLength > 20_000_000) throw new Error(t("当前版本可打开 20 MB 以内的 VSDX 文件。"));
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error(t("这个文件无法作为 .vsdx 打开。"));
  }
  const documentPart = await relatedPart(zip, "", "document");
  const indexPart = await relatedPart(zip, documentPart, "pages");
  const pages = children(await readXml(zip, indexPart), "Page");
  if (!pages.length) throw new Error(t("文件中没有可编辑的页面。"));
  const diagrams: Diagram[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    const title = page.getAttribute("Name") || page.getAttribute("NameU") || `Page-${diagrams.length + 1}`;
    const rel = child(page, "Rel")?.getAttributeNS(officeRelationships, "id");
    if (!rel && pages.length > 1) throw new Error(t("文件中的 Visio 部件关系无效。"));
    const pagePart = await relatedPart(zip, indexPart, "page", rel ?? undefined);
    if (seen.has(pagePart)) throw new Error(t("文件中的 Visio 部件关系无效。"));
    seen.add(pagePart);
    try {
      diagrams.push(await readPage(zip, documentPart, pagePart, page, title));
    } catch (error) {
      if (error instanceof Error) throw new Error(`${title} — ${error.message}`);
      throw error;
    }
  }
  return diagrams;
}

async function readPage(zip: JSZip, documentPart: string, pagePart: string, page: Element, title: string): Promise<Diagram> {
  const root = await readXml(zip, pagePart);
  const sheet = child(page, "PageSheet");
  const width = px(numeric(value(sheet, "PageWidth"), 8));
  const height = px(numeric(value(sheet, "PageHeight"), 6.25));
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 30 || height < 24) throw new Error(t("文件的页面尺寸无效。"));
  const ids = Array.from(root.getElementsByTagNameNS("*", "Shape"), item => id(item));
  if (new Set(ids).size !== ids.length) throw new Error(t("文件中有重复的图形编号。"));
  const connections = children(child(root, "Connects"), "Connect");
  const { objects, membership } = pageObjects(root, connections);
  const linkIds = new Map<number, Element[]>();
  for (const link of connections) {
    const source = id(link, "FromSheet");
    if (!linkIds.has(source)) linkIds.set(source, []);
    linkIds.get(source)!.push(link);
  }
  const masters = await masterShapes(zip, documentPart, pagePart, objects);
  const connectorElements: Element[] = [];
  const shapes = new Map<number, ImportedShape>();
  const firstConnector = objects.findIndex(item => linkIds.has(id(item)) || value(item, "BeginX") !== undefined);
  for (const item of objects) {
    const type = item.getAttribute("Type");
    const ownKind = /^Flow\.([a-z]+)\./.exec(item.getAttribute("NameU") ?? "")?.[1] ?? "";
    if (type === "Foreign" || child(item, "ForeignData") || (type === "Group" && !child(item, "Shapes") && !isCompound(ownKind))) {
      throw new Error(t("文件中含有当前版本无法编辑的组合图形或嵌入对象。"));
    }
    if (linkIds.has(id(item)) || value(item, "BeginX") !== undefined) connectorElements.push(item);
    else {
      const container = child(item, "Shapes") && !isCompound(ownKind);
      const invisible = container && !sectionAt(item, "Geometry");
      if (invisible) item.setAttribute("NameU", "Text");
      const parsed = readShape(item, height, masters.get(item.getAttribute("Master") ?? ""), !!container || firstConnector >= 0 && !connectorElements.length);
      if (invisible) {
        parsed.shape.fillHidden = true;
        parsed.shape.strokeHidden = true;
      }
      const group = membership.get(id(item));
      if (group) setGroupPath(parsed.shape, group);
      shapes.set(id(item), parsed);
    }
  }
  const connectors: Connector[] = connectorElements.map(item => {
    const lineId = id(item);
    const links = linkIds.get(lineId) ?? [];
    const exported = /^Flow\.Connector\./.test(item.getAttribute("NameU") ?? "");
    const from = readEndpoint(links.find(link => link.getAttribute("FromCell")?.startsWith("Begin")), item, "Begin", height, shapes, exported);
    const to = readEndpoint(links.find(link => link.getAttribute("FromCell")?.startsWith("End")), item, "End", height, shapes, exported);
    const floating = readUserValue(item, "FlowFloating");
    if (typeof floating === "number") {
      if (!from.point && (floating & 1)) from.floating = true;
      if (!to.point && (floating & 2)) to.floating = true;
    }
    const offsets = readUserValue(item, "FlowLabelOffsets");
    const labelOffsets: Connector["labelOffsets"] = {};
    if (offsets && typeof offsets === "object") {
      for (const key of ["start", "middle", "end"] as const) {
        const delta = (offsets as Record<string, Point>)[key];
        if (Number.isFinite(delta?.x) && Number.isFinite(delta?.y)) labelOffsets[key] = { x: delta.x, y: delta.y };
      }
    }
    const style = readLineStyle(item, exported);
    const background = value(item, "TextBkgnd");
    const labelBackground = background && /^#[0-9a-f]{6}$/i.test(background)
      ? { color: background, transparency: clamp(numeric(value(item, "TextBkgndTrans"), 0), 0, 1) } : undefined;
    const start = from.point ?? absolutePort(shapes.get(from.id)!.shape, from.side, from.port);
    const end = to.point ?? absolutePort(shapes.get(to.id)!.shape, to.side, to.port);
    const route = exported ? undefined : importedRoute(item, height, start, end);
    if (route) style.route = route.route;
    const waypoints = route?.waypoints ?? readWaypoints(item);
    const importedLabel = readImportedLabel(item, height, start, end, exported);
    return { id: lineId, from, to, text: child(item, "Text")?.textContent ?? "",
      stroke: color(value(item, "LineColor"), "#647489"), ...(waypoints && { waypoints }), ...(labelBackground && { labelBackground }),
      ...(Object.keys(style).length && { style }), ...(Object.keys(labelOffsets).length && { labelOffsets }),
      ...readConnectorLabels(item), ...(importedLabel && { importedLabel }) };
  });
  const diagram: Diagram = { title, width, height, shapes: Array.from(shapes.values(), entry => entry.shape), connectors };
  const counts = new Map<number, number>();
  for (const item of diagram.shapes) {
    for (const group of groupPath(item)) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  for (const item of diagram.shapes) {
    if (item.groupId) setGroupPath(item, groupPath(item).filter(group => counts.get(group)! > 1));
  }
  const rows = children(sectionAt(sheet, "Layer"), "Row").filter(row => row.getAttribute("Del") !== "1");
  if (rows.length) {
    const indexes = new Map(rows.map((row, i) => [row.getAttribute("IX") ?? String(i), i]));
    const layers = rows.map((row, i) => ({
      name: value(row, "Name") || value(row, "NameUniv") || t("图层") + " " + (i + 1),
      visible: value(row, "Visible") !== "0", locked: value(row, "Lock") === "1",
    }));
    const byId = new Map(objects.map(item => [id(item), item]));
    for (const item of [...diagram.shapes, ...connectors]) {
      const ids = (value(byId.get(item.id), "LayerMember") ?? "").split(";")
        .flatMap(key => indexes.has(key.trim()) ? [indexes.get(key.trim())!] : []);
      if (!ids.length && layers.length === rows.length) layers.push({ name: t("未分层"), visible: true, locked: false });
      item.layerIds = ids.length ? ids : [rows.length];
    }
    diagram.layers = layers;
  }
  const frame = readCanvasFrame(sheet);
  return frame ? { ...translateDrawing(diagram, frame.x, frame.y), width: frame.width, height: frame.height } : diagram;
}
