import { t } from "./i18n";
const ns = "http://www.w3.org/2000/svg";

function rasterize(svg: SVGSVGElement, width: number, height: number) {
  return new Promise<Blob>((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" }));
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      const scale = Math.min(2, 4096 / Math.max(width, height));
      canvas.width = Math.max(1, Math.ceil(width * scale));
      canvas.height = Math.max(1, Math.ceil(height * scale));
      const context = canvas.getContext("2d");
      if (!context) return reject(new Error(t("无法生成图像")));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(t("无法生成图像"))), "image/png");
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t("无法生成图像")));
    };
    image.src = url;
  });
}

export function copyDrawingImage(paper: SVGSVGElement, content: SVGGraphicsElement) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error(t("当前浏览器无法复制图像"));
  }
  const { x, y, width, height } = content.getBBox();
  const margin = 18 + Math.max(0, ...Array.from(content.querySelectorAll(".edge-path"), path =>
    Number(path.getAttribute("stroke-width")) * 3.5 || 0));
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `${x - margin} ${y - margin} ${width + margin * 2} ${height + margin * 2}`);
  svg.setAttribute("width", String(width + margin * 2));
  svg.setAttribute("height", String(height + margin * 2));
  const styles = document.createElementNS(ns, "style");
  styles.textContent = `text { font-synthesis: weight style; }
    text:not([font-family]) { font-family: ${getComputedStyle(paper).fontFamily}; }
    .edge-label { paint-order: stroke; stroke: white; stroke-width: 5px; stroke-linejoin: round; }`;
  const definition = paper.querySelector("defs")!.cloneNode(true);
  const drawing = content.cloneNode(true) as SVGGraphicsElement;
  drawing.removeAttribute("transform");
  for (const item of drawing.querySelectorAll(".selection-box, .resize-handle, .port, .port-halo, .edge-hit, .edge-selection")) item.remove();
  svg.append(styles, definition, drawing);
  return navigator.clipboard.write([new ClipboardItem({
    "image/png": rasterize(svg, width + margin * 2, height + margin * 2),
  })]);
}
