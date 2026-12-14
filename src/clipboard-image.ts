import { t } from "./i18n";

const ns = "http://www.w3.org/2000/svg";
export type ImageSelection = { nodes: ReadonlySet<number>; edges: ReadonlySet<number> };

export function drawingImage(paper: SVGSVGElement, layer: SVGGElement, selection?: ImageSelection) {
  const drawing = document.createElementNS(ns, "g");
  for (const item of layer.children) {
    if (selection && !(item.hasAttribute("data-node")
      ? selection.nodes.has(Number(item.getAttribute("data-node")))
      : selection.edges.has(Number(item.getAttribute("data-edge") ?? item.getAttribute("data-label-owner"))))) continue;
    drawing.append(item.cloneNode(true));
  }
  if (!drawing.childElementCount) throw new Error(t("无法生成图像"));
  for (const item of drawing.querySelectorAll(".selection-box, .resize-handle, .compound-focus, .port, .port-halo, .edge-hit, .edge-selection")) item.remove();

  // Measure a clean copy in diagram coordinates, independent of zoom and selection handles.
  drawing.setAttribute("visibility", "hidden");
  paper.append(drawing);
  let box: DOMRect;
  try {
    box = drawing.getBBox();
  } finally {
    drawing.remove();
    drawing.removeAttribute("visibility");
  }
  const margin = 18 + Math.max(0, ...Array.from(drawing.querySelectorAll(".edge-path"), path =>
    Number(path.getAttribute("stroke-width")) * 3.5 || 0));
  const width = Math.ceil(box.width + margin * 2), height = Math.ceil(box.height + margin * 2);
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `${box.x - margin} ${box.y - margin} ${width} ${height}`);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const styles = document.createElementNS(ns, "style");
  styles.textContent = `text { font-synthesis: weight style; }
    text:not([font-family]) { font-family: ${getComputedStyle(paper).fontFamily}; }
    .edge-label { paint-order: stroke; stroke: white; stroke-width: 5px; stroke-linejoin: round; }`;
  const definition = paper.querySelector("defs")!.cloneNode(true) as SVGDefsElement;
  definition.querySelector("pattern")?.remove();
  svg.append(styles, definition, drawing);

  function serialize(transparent: boolean) {
    if (!transparent) {
      const background = document.createElementNS(ns, "rect");
      background.setAttribute("x", String(box.x - margin));
      background.setAttribute("y", String(box.y - margin));
      background.setAttribute("width", String(width));
      background.setAttribute("height", String(height));
      background.setAttribute("fill", "white");
      drawing.before(background);
    }
    const xml = new XMLSerializer().serializeToString(svg);
    if (!transparent) drawing.previousElementSibling!.remove();
    return new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  }

  function dimensions(scale: number) {
    const ratio = Math.min(scale, 4096 / Math.max(width, height));
    return { width: Math.ceil(width * ratio), height: Math.ceil(height * ratio) };
  }

  async function png(transparent = true, scale = 2) {
    const url = URL.createObjectURL(serialize(transparent));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      Object.assign(canvas, dimensions(scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error(t("无法生成图像"));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(t("无法生成图像"))), "image/png");
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return { serialize, png, dimensions };
}

export function copyDrawingImage(paper: SVGSVGElement, layer: SVGGElement, selection?: ImageSelection) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error(t("当前浏览器无法复制图像"));
  }
  return navigator.clipboard.write([new ClipboardItem({
    "image/png": drawingImage(paper, layer, selection).png(),
  })]);
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
