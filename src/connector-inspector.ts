import { t } from "./i18n";
import { connectorStyle, escapeText, type Connector, type ConnectorStyle } from "./diagram";
import { icon, type Icon } from "./icons";
import { activeLinePreset, linePresets, presetPreview } from "./connector-presets";

const tabs = { style: "样式", text: "文本", arrange: "排列" };
export type ConnectorTab = keyof typeof tabs;

const quickColors = [
  ["#273446", "黑色"], ["#647489", "灰蓝"], ["#386fc1", "蓝色"], ["#21866c", "绿色"],
  ["#b96b2c", "橙色"], ["#96701b", "金色"], ["#be5550", "红色"], ["#825bb0", "紫色"],
];

function section(title: string, content: string) {
  return `<section class="panel-part connector-section"><h3>${t(title)}</h3>${content}</section>`;
}

function toggle(field: keyof ConnectorStyle, label: string, checked: boolean) {
  return `<label class="switch-row"><span>${t(label)}</span><input type="checkbox" role="switch" data-connector-style="${field}" ${checked ? "checked" : ""}></label>`;
}

function dropdown(field: keyof ConnectorStyle, label: string, value: string, options: Record<string, string>) {
  return `<label class="field connector-field"><span>${t(label)}</span>
    <select data-connector-style="${field}">${Object.entries(options).map(([key, title]) =>
      `<option value="${key}" ${key === value ? "selected" : ""}>${t(title)}</option>`).join("")}</select></label>`;
}

function numeric(field: keyof ConnectorStyle, label: string, value: number, min: number, max: number, step: string) {
  return `<label class="field"><span>${t(label)}</span><span class="numeric-field">
    <input type="number" data-connector-style="${field}" min="${min}" max="${max}" step="${step}" value="${value}"><span>px</span>
  </span></label>`;
}

function color(field: "stroke" | "labelColor", label: string, value: string) {
  const binding = field === "stroke" ? 'data-field="stroke"' : 'data-connector-style="labelColor"';
  return `<label class="color-field connector-color"><span>${t(label)}</span><span><b>${value.toUpperCase()}</b><input type="color" ${binding} value="${value}"></span></label>`;
}

function command(action: string, label: string, glyph: Icon) {
  return `<button type="button" class="small-button compact" data-action="${action}">${icon(glyph, 16)}<span>${t(label)}</span></button>`;
}

function renderStyle(line: Connector, style: ConnectorStyle) {
  const arrows = { none: "无", triangle: "实心箭头", open: "开放箭头", circle: "圆点", diamond: "空心菱形" };
  const activePreset = activeLinePreset(line, style);
  const presets = `<div class="connector-presets">${linePresets.map(option =>
    `<button type="button" class="connector-preset" data-connector-preset="${option.id}"
      aria-label="${t(option.label)}" title="${t(option.label)}" aria-pressed="${option.id === activePreset}">
      ${presetPreview(option)}<span>${t(option.label)}</span>
    </button>`).join("")}</div>`;
  const quick = `<div class="connector-swatches">${quickColors.map(([stroke, label]) =>
    `<button type="button" class="connector-swatch" data-connector-color="${stroke}" style="--preset-stroke:${stroke}"
      aria-label="${t(label)}" title="${t(label)}" aria-pressed="${stroke === line.stroke}"></button>`).join("")}</div>`;
  const binding = (end: "from" | "to") => {
    const endpoint = line[end];
    const label = t(end === "from" ? "起点" : "终点");
    return `<label class="field"><span>${label}</span><select data-binding="${end}" aria-label="${label}" ${endpoint.point ? "disabled" : ""}>
      ${endpoint.point ? `<option>${t("自由端点")}</option>` : `
        <option value="fixed">${t("固定锚点")}</option>
        <option value="floating" ${endpoint.floating ? "selected" : ""}>${t("自动选边")}</option>`}
      </select></label>`;
  };
  return section("端点绑定", `<div class="fields">${binding("from")}${binding("to")}</div>`) +
    section("线型预设", presets) + section("快速颜色", quick) +
    section("线条", toggle("visible", "显示线条", style.visible) + color("stroke", "颜色", line.stroke) +
      `<div class="fields">${numeric("width", "线宽", style.width, .5, 12, ".05")}
        ${dropdown("pattern", "笔画", style.pattern, { solid: "实线", dash: "虚线", dot: "密点线", "sparse-dot": "疏点线" })}
        ${dropdown("route", "走线", style.route, { orthogonal: "正交", straight: "直线", curve: "曲线", polyline: "自由折线" })}
        ${numeric("radius", "圆角半径", style.radius, 0, 30, "1")}
        ${dropdown("startArrow", "起点", style.startArrow, arrows)}
        ${dropdown("endArrow", "终点", style.endArrow, arrows)}
        ${dropdown("body", "线身", style.body, { line: "普通", outline: "空心粗线" })}
        ${dropdown("symbol", "线中标记", style.symbol, { none: "无", mail: "信封" })}
      </div>` + (style.route === "orthogonal" && style.body === "line" ? toggle("jump", "交叉跳线", style.jump) : "") +
      (style.route !== "orthogonal" ? "" : line.waypoints?.length
        ? command("reset-route", "恢复自动走线", "connector") : toggle("avoid", "自动避障", style.avoid))) +
    section("效果", toggle("shadow", "阴影", style.shadow) + toggle("sketch", "草图", style.sketch) + toggle("flow", "流动动画", style.flow));
}

function renderText(line: Connector, style: ConnectorStyle) {
  return section("标签", `<div class="connector-label-fields">
    <label class="field"><span>${t("起点标签")}</span><input data-field="startText" value="${escapeText(line.startText ?? "")}"></label>
    <label class="field"><span>${t("中间标签")}</span><textarea data-field="text" aria-label="${t("连线文字")}" rows="2">${escapeText(line.text)}</textarea></label>
    <label class="field"><span>${t("终点标签")}</span><input data-field="endText" value="${escapeText(line.endText ?? "")}"></label>
    </div>` +
    color("labelColor", "文字颜色", style.labelColor) +
    `<div class="fields">${numeric("labelSize", "字号", style.labelSize, 8, 48, "1")}
      ${dropdown("labelPlacement", "标签位置", style.labelPlacement, { auto: "自动", center: "路径中间", start: "靠近起点", end: "靠近终点" })}
    </div>` + toggle("labelBold", "加粗", style.labelBold) + toggle("labelItalic", "斜体", style.labelItalic) +
    toggle("labelFollowsLine", "文字跟随线路方向", style.labelFollowsLine) +
    command("reset-labels", "重置标签位置", "resetAngle"));
}

export function renderConnectorInspector(line: Connector, tab: ConnectorTab) {
  const toolbar = `<div class="connector-tabs" role="group" aria-label="${t("连线属性分类")}">${Object.entries(tabs).map(([name, label]) =>
    `<button type="button" data-connector-tab="${name}" aria-pressed="${name === tab}">${t(label)}</button>`).join("")}</div>`;
  const style = connectorStyle(line);
  if (tab === "style") return toolbar + renderStyle(line, style);
  if (tab === "text") return toolbar + renderText(line, style);
  return toolbar + section("连线层级", `<div class="property-actions">
    ${command("line-front", "置于顶层", "front")}${command("line-back", "置于底层", "back")}
    </div>`) + section("路线", `<div class="property-actions">
    ${command("reverse", "反转方向", "reverse")}${command("reset-route", "恢复自动走线", "connector")}
    </div>`);
}
