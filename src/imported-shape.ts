import type { Point, Shape } from "./diagram";

export interface ShapeGeometry {
  paths: Point[][];
  noFill: boolean;
  noLine: boolean;
}

interface TextStyle {
  size: number;
  color: string;
  bold: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface ShapeTextBlock {
  localPin?: Point;
  x: number;
  y: number;
  width: number;
  height: number;
  horizontal: "left" | "center" | "right";
  vertical: "top" | "middle" | "bottom";
  margins: { left: number; top: number; right: number; bottom: number };
  spacing: number;
  lines: (TextStyle | null)[];
}

export interface ImportedShapeFormat {
  fillPattern: number;
  fillBackground?: string;
  resizeMode?: number;
  linePattern: number;
  lineWeight: number;
  rounding: number;
  geometry?: ShapeGeometry[];
  text?: ShapeTextBlock;
  background?: boolean;
}

export function importedShapePaths(shape: Shape, width = shape.width, height = shape.height) {
  return shape.imported?.geometry?.map(section => ({
    ...section,
    paths: section.paths.map(path => path.map(point => ({ x: point.x * width, y: point.y * height }))),
  }));
}

export function shapeTextLines(shape: Shape, text: string) {
  const fallback = { size: shape.fontSize, color: shape.textColor, bold: shape.bold, italic: shape.italic, underline: shape.underline };
  return text.split("\n").map((line, index) => ({ text: line, ...(shape.imported?.text?.lines[index] ?? fallback) }));
}
