import { bindTranslations, t } from "./i18n";
import { escapeText, webLink, type Shape } from "./diagram";
import { icon } from "./icons";

export function editShapeDetails(
  kind: "link" | "fields",
  shape: Shape,
  apply: (details: Pick<Shape, "link" | "fields">) => void,
) {
  const dialog = document.createElement("dialog");
  dialog.className = "shape-dialog";
  dialog.setAttribute("aria-labelledby", "shape-dialog-title");
  const heading = kind === "link" ? "编辑链接" : "编辑数据字段";
  dialog.innerHTML = `<form>
    <h2 id="shape-dialog-title">${heading}</h2>
    ${kind === "link" ? `<label class="link-input">网页地址<input name="link" placeholder="https://" value="${escapeText(shape.link ?? "")}" autofocus></label>` :
    '<p>在图形文字中输入 %字段名% 即可显示字段值。</p><div class="field-rows"></div><button type="button" class="dialog-add">添加字段</button>'}
    <p class="dialog-error" role="alert" hidden></p>
    <div class="dialog-actions">
      <button type="button" class="dialog-cancel">取消</button>
      <button type="submit" class="primary">保存</button>
    </div>
  </form>`;

  const form = dialog.querySelector("form")!;
  const rows = dialog.querySelector(".field-rows");
  const error = dialog.querySelector<HTMLElement>(".dialog-error")!;

  function addRow(name = "", value = "") {
    const entry = document.createElement("div");
    entry.className = "field-row";
    entry.innerHTML = `<input aria-label="字段名" placeholder="字段名" name="field-name" value="${escapeText(name)}">
      <input aria-label="字段值" placeholder="字段值" name="field-value" value="${escapeText(value)}">
      <button type="button" class="small-button" aria-label="移除字段">${icon("close", 15)}</button>`;
    bindTranslations(entry)();
    entry.querySelector("button")!.addEventListener("click", () => entry.remove());
    rows!.append(entry);
    return entry.querySelector("input")!;
  }

  function fail(message: string, input: HTMLInputElement) {
    error.textContent = t(message);
    error.hidden = false;
    input.focus();
  }

  if (rows) {
    if (shape.fields?.length) for (const field of shape.fields) addRow(field.name, field.value);
    else addRow();
    dialog.querySelector(".dialog-add")!.addEventListener("click", () => addRow().focus());
  }

  dialog.querySelector(".dialog-cancel")!.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (kind === "link") {
      const input = form.elements.namedItem("link") as HTMLInputElement;
      const text = input.value.trim();
      const link = webLink(text);
      if (text && !link) return fail("请输入以 http:// 或 https:// 开头的有效地址。", input);
      apply({ link });
    } else {
      const fields: NonNullable<Shape["fields"]> = [];
      for (const entry of form.querySelectorAll(".field-row")) {
        const nameInput = entry.querySelector<HTMLInputElement>('[name="field-name"]')!;
        const valueInput = entry.querySelector<HTMLInputElement>('[name="field-value"]')!;
        const name = nameInput.value.trim();
        const value = valueInput.value;
        if (!name && !value) continue;
        if (!name || name.includes("%")) return fail("请输入字段名，字段名中请避免使用 %。", nameInput);
        if (fields.some(field => field.name === name)) return fail("字段名重复。", nameInput);
        fields.push({ name, value });
      }
      apply({ fields: fields.length ? fields : undefined });
    }
    dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  bindTranslations(dialog)();
  dialog.showModal();
  if (rows) rows.querySelector("input")?.focus();
}
