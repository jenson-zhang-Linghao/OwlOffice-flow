import { escapeText } from "./diagram";
import type { Layer } from "./drawing-tools";
import { t } from "./i18n";
import { icon } from "./icons";

function heading(label: string) {
  return `<div class="demo-heading"><h2 id="tools-title">${t(label)}</h2>
    <button type="button" class="small-button" data-action="close-tools" aria-label="${t("关闭")}">${icon("close", 16)}</button></div>`;
}

export function layerPanel(layers: Layer[], current: number, canMove: boolean, selected: Set<number>) {
  return heading("图层") + `<p>${t("新增和粘贴的对象放在当前图层。删除图层时，独有的对象移至首层。")}</p>
    <div class="layer-list"><div class="layer-row layer-labels">
      ${["当前层", "图层名称", "可见", "锁定"].map(label => `<span>${t(label)}</span>`).join("")}
    </div>
    ${layers.map(({ name, visible, locked }, i) => {
      const disabled = locked || !visible;
      const check = (key: string, label: string, state: boolean, radio = false) =>
        `<input type="${radio ? "radio" : "checkbox"}" name="${key}" aria-label="${t(label)} · ${escapeText(name)}"
          ${state ? "checked" : ""} ${radio && disabled ? "disabled" : ""}>`;
      return `<div class="layer-row" data-layer="${i}">
        ${check("current", "当前层", i === current, true)}
        <div class="layer-name"><input name="layer-name" value="${escapeText(name)}" aria-label="${t("图层名称")}" maxlength="80">
          ${selected.has(i) ? `<span>${t("选区所在层")}</span>` : ""}</div>
        ${check("visible", "可见", visible)}
        ${check("locked", "锁定", locked)}
        <button type="button" data-layer-command="move" ${!canMove || disabled ? "disabled" : ""}>${t("移到此层")}</button>
        <button type="button" data-layer-command="remove" aria-label="${t("删除图层")}" ${i === 0 ? "disabled" : ""}>${icon("delete", 15)}</button>
      </div>`;
    }).join("")}</div>
    <div class="dialog-actions">
      <button type="button" data-layer-command="add">${t("新建图层")}</button>
      <button type="button" class="primary" data-action="close-tools">${t("完成")}</button>
    </div>`;
}

export function shortcutPanel() {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const entries = [
    ["V / C", "选择 / 连接线"], ["F2 / Enter", "编辑文字"], ["↑ ↓ ← →", "移动 1 像素"],
    ["Shift + ↑ ↓ ← →", "移动 10 像素"], ["Alt + ↑ ↓ ← →", "添加相邻步骤"],
    [mod+"X / C / V", "剪切 / 复制 / 粘贴"], [mod+"D", "创建副本"], [mod+"G", "组合"],
    [mod+"Shift+G", "取消组合"], [mod+"Shift+C / V", "复制 / 粘贴样式"],
    [mod+"B / I / U", "加粗 / 斜体 / 下划线"], [mod+"Z / Shift+Z", "撤销 / 重做"],
    ["R / Shift+R", "顺时针 / 逆时针旋转 90°"], ["L", "图层"], [mod+"F", "查找和替换"], ["M", "缩略导航"],
    [mod+"0", "适应全部图形"], [mod+"S", "保存"], ["Esc", "取消操作"], ["?", "快捷键"],
  ];
  return heading("快捷键") + `<div class="shortcut-list">${entries.map(([keys, label]) =>
    `<div><span>${t(label)}</span><kbd>${keys}</kbd></div>`).join("")}</div>`;
}
