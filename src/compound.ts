import { t } from "./i18n";
import type { Point, Shape } from "./diagram";

export type CompoundKind = "container" | "umlclass" | "tablegrid" | "swimlane" | "verticalswimlane";
export type CompoundData = { cells: string[][] } | { lanes: string[] };
export const compoundLimits = { rows: 20, columns: 12, lanes: 12 };

export const compoundShapes = [
  { kind: "container", label: "容器", width: 480, height: 320, fill: "#f7fafc", stroke: "#859ab4", initialText: "容器" },
  { kind: "umlclass", label: "类", width: 188, height: 120, fill: "#ffffff", stroke: "#6984af", initialText: "" },
  { kind: "tablegrid", label: "表格", width: 330, height: 150, fill: "#ffffff", stroke: "#859ab4", initialText: "" },
  { kind: "swimlane", label: "横向泳道", width: 448, height: 258, fill: "#f7fafc", stroke: "#859ab4", initialText: "跨部门流程" },
  { kind: "verticalswimlane", label: "纵向泳道", width: 405, height: 282, fill: "#f7fafc", stroke: "#859ab4", initialText: "跨部门流程" },
] as const;

export const isSwimlane = (kind: string) => kind === "swimlane" || kind === "verticalswimlane";
export const isFrame = (kind: string) => kind === "container" || isSwimlane(kind);
export const isCompound = (kind: string): kind is CompoundKind => kind === "tablegrid" || kind === "umlclass" || isFrame(kind);

export function defaultCompound(kind: CompoundKind): CompoundData {
  if (kind === "container") return { lanes: [] };
  if (kind === "umlclass") return { cells: [[t("类名")], ["- id: String"], ["+ save(): void"]] };
  return kind === "tablegrid"
    ? { cells: [[t("项目"), t("负责人"), t("状态")], ["", "", ""], ["", "", ""]] }
    : { lanes: [t("发起部门"), t("审批部门"), t("执行部门")] };
}

export function resizeTable(cells: string[][], rows: number, columns: number) {
  return { cells: Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => cells[row]?.[column] ?? "")) };
}

export function resizeLanes(lanes: string[], count: number) {
  return { lanes: Array.from({ length: count }, (_, index) => lanes[index] ?? t("泳道 {count}", { count: index + 1 })) };
}

export type CompoundRegionKey = "title" | `lane-${number}` | `cell-${number}-${number}`;
export type Region = Point & { width: number; height: number; key: CompoundRegionKey; label: string; text: string; header: boolean };

export function compoundData(shape: Shape) {
  return isCompound(shape.kind) ? shape.compound ?? defaultCompound(shape.kind) : undefined;
}

export function compoundLayout(shape: Pick<Shape, "kind" | "width" | "height" | "text" | "compound">) {
  const { kind, width, height, text } = shape;
  const regions: Region[] = [];
  const lines: Point[][] = [];
  let body: Point | undefined;
  if (!isCompound(kind)) return { regions, lines, body };
  const data = shape.compound ?? defaultCompound(kind);
  const horizontal = (y: number, x = 0) => [{ x, y }, { x: width, y }];
  const vertical = (x: number, y = 0) => [{ x, y }, { x, y: height }];
  if ("cells" in data) {
    const rowHeight = height / data.cells.length;
    const columnWidth = width / data.cells[0].length;
    for (const [row, values] of data.cells.entries()) {
      if (row) lines.push(horizontal(row * rowHeight));
      for (const [column, text] of values.entries()) {
        if (row === 0 && column) lines.push(vertical(column * columnWidth));
        regions.push({ key: `cell-${row}-${column}`, label: kind === "umlclass" ? t(["类名", "属性", "方法"][row]) : t("第 {row} 行第 {column} 列", { row: row + 1, column: column + 1 }),
          x: column * columnWidth, y: row * rowHeight, width: columnWidth, height: rowHeight,
          text, header: row === 0 });
      }
    }
  } else {
    const titleHeight = kind === "container" ? Math.min(34, height * .22) : height * .15;
    regions.push({ key: "title", label: t(kind === "container" ? "容器标题" : "泳道组标题"), x: 0, y: 0, width, height: titleHeight, text, header: true });
    lines.push(horizontal(titleHeight));
    if (kind === "container") {
      body = { x: 0, y: titleHeight };
    } else if (kind === "swimlane") {
      const labelWidth = width * .23;
      const laneHeight = (height - titleHeight) / data.lanes.length;
      body = { x: labelWidth, y: titleHeight };
      lines.push(vertical(labelWidth, titleHeight));
      for (const [index, text] of data.lanes.entries()) {
        const y = titleHeight + laneHeight * index;
        if (index) lines.push(horizontal(y));
        regions.push({ key: `lane-${index}`, label: t("泳道 {count} 标题", { count: index + 1 }), x: 0, y, width: labelWidth, height: laneHeight,
          text, header: true });
      }
    } else {
      const labelHeight = height * .13;
      const laneWidth = width / data.lanes.length;
      body = { x: 0, y: titleHeight + labelHeight };
      lines.push(horizontal(body.y));
      for (const [index, text] of data.lanes.entries()) {
        const x = index * laneWidth;
        if (index) lines.push(vertical(x, titleHeight));
        regions.push({ key: `lane-${index}`, label: t("泳道 {count} 标题", { count: index + 1 }), x, y: titleHeight, width: laneWidth, height: labelHeight,
          text, header: true });
      }
    }
  }
  return { regions, lines, body };
}

export function setCompoundText(shape: Shape, key: CompoundRegionKey, text: string) {
  const data = compoundData(shape);
  if (!data) return;
  if (key === "title") {
    shape.text = text;
    return;
  }
  const [region, first, second] = key.split("-");
  const index = Number(first);
  if (region === "cell" && "cells" in data && data.cells[index]?.[Number(second)] !== undefined) {
    data.cells[index][Number(second)] = text;
    shape.compound = data;
  } else if (region === "lane" && "lanes" in data && data.lanes[index] !== undefined) {
    data.lanes[index] = text;
    shape.compound = data;
  }
}

export function compoundHeaderFill(stroke: string, base: string, title: boolean) {
  const weight = title ? .26 : .16;
  return "#" + [1, 3, 5].map(i => {
    const ink = Number.parseInt(stroke.slice(i, i + 2), 16);
    const paper = Number.parseInt(base.slice(i, i + 2), 16);
    return Math.round(paper * (1 - weight) + ink * weight).toString(16).padStart(2, "0");
  }).join("");
}
