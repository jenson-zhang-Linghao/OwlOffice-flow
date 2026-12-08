import { t } from "./i18n";
import { connectorPath, mailSymbol, outlineConnector, pathData, type Connector, type ConnectorStyle } from "./diagram";

type PresetStyle = Pick<ConnectorStyle, "pattern" | "width" | "body" | "symbol" | "startArrow" | "endArrow"> &
  Partial<Pick<ConnectorStyle, "radius">>;

const plainLine: PresetStyle = {
  pattern: "solid", width: 1.55, body: "line", symbol: "none", startArrow: "none", endArrow: "none",
};

interface LinePreset {
  id: string;
  label: string;
  style: PresetStyle;
  labels?: "middle" | "ends";
}

function preset(id: string, label: string, style: Partial<PresetStyle>, labels?: LinePreset["labels"]): LinePreset {
  return { id, label, style: { ...plainLine, ...style }, labels };
}

export const linePresets = [
  preset("curved-arrow", "圆角箭头", { radius: 15, endArrow: "triangle" }),
  preset("hollow-double", "空心双箭头", { width: 8, body: "outline", startArrow: "triangle", endArrow: "triangle" }),
  preset("hollow-single", "空心单箭头", { width: 8, body: "outline", endArrow: "triangle" }),
  preset("dotted", "密点线", { pattern: "dot" }),
  preset("sparse-dotted", "疏点线", { pattern: "sparse-dot" }),
  preset("straight", "普通实线", {}),
  preset("double-arrow", "双向箭头", { startArrow: "triangle", endArrow: "triangle" }),
  preset("single-arrow", "单向箭头", { endArrow: "triangle" }),
  preset("bold-line", "粗实线", { width: 5 }),
  preset("label-arrow", "带标签箭头", { endArrow: "triangle" }, "middle"),
  preset("multilabel-arrow", "三标签箭头", { endArrow: "triangle" }, "ends"),
  preset("mail-arrow", "信封箭头", { endArrow: "triangle", symbol: "mail" }),
];

export function activeLinePreset(line: Connector, style: ConnectorStyle) {
  const labelMode = line.startText || line.endText ? "ends" : line.text ? "middle" : undefined;
  const matches = linePresets.filter(option => (!option.style.radius || style.route === "orthogonal") &&
    Object.entries(option.style).every(([key, value]) => style[key as keyof PresetStyle] === value));
  return (matches.find(option => option.labels === labelMode) ?? matches.find(option => !option.labels))?.id;
}

export function presetPreview(option: LinePreset) {
  const { style, labels } = option;
  const rounded = Boolean(style.radius);
  const start = { x: 5, y: rounded ? 22 : 14 };
  const end = { x: 59, y: rounded ? 6 : 14 };
  const points = rounded ? [start, { x: 32, y: start.y }, { x: 32, y: end.y }, end] : [start, end];
  const dashed = style.pattern === "dot" ? '.01 3' : style.pattern === "sparse-dot" ? '.01 5' : "";
  const endDirection = points[points.length - 2];
  const angle = Math.atan2(end.y - endDirection.y, end.x - endDirection.x) * 180 / Math.PI;
  const body = style.body === "outline"
    ? `<path d="${pathData(outlineConnector(points, { ...style, route: "straight" }), true)}" fill="none"/>`
    : `<path d="${connectorPath(points, rounded ? 9 : 0)}" fill="none" stroke-linecap="round" stroke-width="${style.width}" stroke-dasharray="${dashed}"/>` +
      (style.startArrow === "triangle" ? '<path d="M5 14l7-3.3v6.6z" fill="currentColor" stroke="none"/>' : "") +
      (style.endArrow === "triangle" ? `<path d="M59 ${end.y}l-7-3.3v6.6z" fill="currentColor" stroke="none" transform="rotate(${angle} 59 ${end.y})"/>` : "");
  const tags: [number, string][] = labels === "ends" ? [[15, "起点"], [32, "说明"], [49, "终点"]] : labels ? [[32, "说明"]] : [];
  const text = tags.map(([x, value]) =>
    `<text x="${x}" y="16" fill="currentColor" stroke="#fff" stroke-width="3" paint-order="stroke" text-anchor="middle" font-size="5.5">${t(value)}</text>`).join("");
  const mail = mailSymbol({ x: 32, y: 14 });
  const symbol = style.symbol === "mail" ? `<path d="${pathData(mail.border, true)}" fill="white"/><path d="${pathData(mail.fold)}" fill="none"/>` : "";
  return `<svg viewBox="0 0 64 27" aria-hidden="true" stroke="currentColor" stroke-width="1.25">${body}${text}${symbol}</svg>`;
}
