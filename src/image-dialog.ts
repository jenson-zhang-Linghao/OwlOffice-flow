import { download, drawingImage, type ImageSelection } from "./clipboard-image";
import { t } from "./i18n";

export function exportImage(paper: SVGSVGElement, layer: SVGGElement, filename: string, selection?: ImageSelection) {
  const dialog = document.createElement("dialog");
  dialog.className = "shape-dialog export-dialog";
  dialog.setAttribute("aria-labelledby", "export-title");
  dialog.innerHTML = `
    <form>
      <h2 id="export-title">${t("导出图像")}</h2>
      <div class="image-preview"><img alt="${t("导出预览")}"></div>
      <label>${t("范围")}<select name="scope">
        <option value="all">${t("全部图形")}</option>
        <option value="selection" ${selection ? "selected" : "disabled"}>${t("仅选中内容")}</option>
      </select></label>
      <label>${t("格式")}<select name="format"><option>PNG</option><option>SVG</option></select></label>
      <label>${t("导出倍率")}<select name="scale">
        <option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option>
      </select></label>
      <label class="switch-row">${t("透明背景")}<input name="transparent" type="checkbox" role="switch" checked></label>
      <div class="dialog-actions"><output aria-live="polite"></output>
        <button type="button">${t("取消")}</button><button class="primary" type="submit">${t("导出")}</button>
      </div>
    </form>`;
  const form = dialog.querySelector("form")!;
  const output = form.querySelector("output")!;
  const preview = form.querySelector("img")!;
  const submit = form.querySelector<HTMLButtonElement>(".primary")!;
  const scale = form.querySelector<HTMLSelectElement>("[name=scale]")!;
  let drawing: ReturnType<typeof drawingImage>;
  let scope: FormDataEntryValue | null = null;
  let url: string | undefined;
  function update() {
    const data = new FormData(form);
    const png = data.get("format") === "PNG";
    scale.parentElement!.hidden = !png;
    if (url) URL.revokeObjectURL(url);
    try {
      if (scope !== data.get("scope")) {
        drawing = drawingImage(paper, layer, data.get("scope") === "selection" ? selection : undefined);
        scope = data.get("scope");
      }
      url = URL.createObjectURL(drawing.serialize(data.has("transparent")));
      preview.src = url;
      const size = drawing.dimensions(Number(scale.value));
      output.textContent = png ? `${size.width} × ${size.height} px` : t("矢量图像");
      submit.disabled = false;
    } catch {
      output.textContent = t("无法生成图像");
      submit.disabled = true;
    }
  }
  form.addEventListener("change", update);
  form.querySelector("button")!.onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    const data = new FormData(form);
    const png = data.get("format") === "PNG";
    const transparent = data.has("transparent");
    submit.disabled = true;
    try {
      const blob = png ? await drawing.png(transparent, Number(scale.value)) : drawing.serialize(transparent);
      if (dialog.open) download(blob, filename + (png ? ".png" : ".svg"));
      dialog.close();
    } catch {
      output.textContent = t("无法生成图像");
      submit.disabled = false;
    }
  };
  dialog.onclose = () => {
    if (url) URL.revokeObjectURL(url);
    dialog.remove();
  };
  document.body.append(dialog);
  update();
  dialog.showModal();
}
