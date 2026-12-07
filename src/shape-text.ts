import type { Shape } from "./diagram";

const chineseSans = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const chineseSerif = '"Songti SC", "SimSun", "Noto Serif CJK SC", serif';

export const shapeFontGroups = [
  {
    label: "中文无衬线",
    fallback: chineseSans,
    fonts: [
      ["Microsoft YaHei", "微软雅黑"], ["PingFang SC", "苹方（简体）"], ["SimHei", "黑体"],
      ["Heiti SC", "黑体（简体）"], ["DengXian", "等线"], ["Noto Sans CJK SC", "思源黑体"],
      ["Microsoft JhengHei", "微軟正黑體"], ["PingFang TC", "蘋方（繁體）"],
    ],
  },
  {
    label: "中文衬线",
    fallback: chineseSerif,
    fonts: [
      ["SimSun", "宋体"], ["Songti SC", "宋体（简体）"], ["NSimSun", "新宋体"],
      ["FangSong", "仿宋"], ["Noto Serif CJK SC", "思源宋体"], ["PMingLiU", "新細明體"],
    ],
  },
  {
    label: "中文书写",
    fallback: '"Kaiti SC", "KaiTi", ' + chineseSerif,
    fonts: [
      ["KaiTi", "楷体"], ["Kaiti SC", "楷体（简体）"], ["STXingkai", "华文行楷"],
      ["STLiti", "华文隶书"], ["STXinwei", "华文新魏"],
    ],
  },
  {
    label: "西文无衬线",
    fallback: 'Arial, ' + chineseSans,
    fonts: [
      ["Arial"], ["Aptos"], ["Avenir Next"], ["Calibri"], ["Gill Sans"], ["Helvetica Neue"],
      ["Inter"], ["Segoe UI"], ["Tahoma"], ["Trebuchet MS"], ["Verdana"],
    ],
  },
  {
    label: "西文衬线",
    fallback: '"Times New Roman", ' + chineseSerif,
    fonts: [
      ["Times New Roman"], ["Baskerville"], ["Book Antiqua"], ["Cambria"],
      ["Garamond"], ["Georgia"], ["Palatino"],
    ],
  },
  {
    label: "等宽字体",
    fallback: 'Menlo, Consolas, "Courier New", monospace',
    fonts: [
      ["Consolas"], ["Cascadia Mono"], ["Courier New"], ["Fira Code"],
      ["JetBrains Mono"], ["Menlo"], ["Monaco"], ["SF Mono"],
    ],
  },
] as const;

export type ShapeFont = typeof shapeFontGroups[number]["fonts"][number][0];
export type TextAlignment = "left" | "center" | "right";

const fontFallbacks = new Map<string, string>(
  shapeFontGroups.flatMap(({ fonts, fallback }) => fonts.map(([font]) => [font, fallback] as const)),
);

export const shapeFontNames = [...fontFallbacks.keys()];

export function isShapeFont(value: string): value is ShapeFont {
  return fontFallbacks.has(value);
}

export function shapeTextAlignment(shape: Shape): TextAlignment {
  return shape.textAlign ?? shape.imported?.text?.horizontal ??
    (shape.kind === "heading" || shape.kind === "annotation" || shape.kind === "annotationline" ? "left" : "center");
}

export function setShapeTextAlignment(shape: Shape, alignment: TextAlignment) {
  delete shape.textAlign;
  if (shape.imported?.text) shape.imported.text.horizontal = alignment;
  else if (shapeTextAlignment(shape) !== alignment) shape.textAlign = alignment;
}

export const textAnchor = { left: "start", center: "middle", right: "end" } as const;

export function shapeHeaderBold(shape: Shape) {
  return shape.headerBold !== false;
}

export function shapeFontFamily(font?: ShapeFont) {
  const fallback = font && fontFallbacks.get(font);
  return fallback ? '"' + font + '", ' + fallback : "";
}

type ShapeTextStyle = Pick<Shape,"fontSize" | "textColor" | "bold" | "italic" | "underline">;

export function applyShapeTextStyle(shape: Shape, patch: Partial<ShapeTextStyle>) {
  Object.assign(shape, patch);
  if (patch.bold !== undefined && (shape.kind === "heading" || shape.compound)) {
    if (patch.bold) delete shape.headerBold;
    else shape.headerBold = false;
  }
  if (!shape.italic) delete shape.italic;
  if (!shape.underline) delete shape.underline;
  const text = shape.imported?.text;
  if (!text) return;
  const { fontSize, textColor, bold, italic, underline } = patch;
  text.lines = text.lines.map(line => {
    if (!line) return null;
    const style = { size: fontSize ?? line.size, color: textColor ?? line.color, bold: bold ?? line.bold,
      italic: italic ?? line.italic, underline: underline ?? line.underline };
    if (!style.italic) delete style.italic;
    if (!style.underline) delete style.underline;
    return style.size === shape.fontSize && style.color === shape.textColor && style.bold === shape.bold &&
      style.italic === shape.italic && style.underline === shape.underline ? null : style;
  });
}
