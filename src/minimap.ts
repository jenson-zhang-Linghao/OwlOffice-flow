import type { Point } from "./diagram";

type View = Point & { width: number; height: number };

// Reuse the already routed SVG. Keep the coordinate system fixed throughout
// a drag, even when the pointer moves beyond the edge of the diagram.
export function createMinimap(svg: SVGSVGElement, layer: SVGGElement, pan: (center: Point) => void) {
  const frame = svg.querySelector("rect")!;
  let content: View | undefined;
  let drag: { id: number; inverse: DOMMatrix; offset: Point } | undefined;
  let view: View;
  const position = (e: PointerEvent, inverse: DOMMatrix) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
  const update = (next: View, redraw = false) => {
    view = next;
    if (svg.parentElement!.hidden) return;
    if (redraw || !content) content = layer.childElementCount ? layer.getBBox() : { ...view };
    if (!drag) {
      const x = Math.min(view.x, content.x), y = Math.min(view.y, content.y);
      const width = Math.max(view.x+view.width, content.x+content.width)-x;
      const height = Math.max(view.y+view.height, content.y+content.height)-y;
      const pad = Math.max(width,height) * .045;
      svg.setAttribute("viewBox", [x-pad,y-pad,width+2*pad,height+2*pad].join(" "));
    }
    for (const key of ["x","y","width","height"] as const) frame.setAttribute(key,String(view[key]));
  };
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const point = position(e,drag.inverse);
    pan({ x:point.x + drag.offset.x, y:point.y + drag.offset.y });
  }
  svg.addEventListener("pointerdown", e => {
    const matrix = svg.getScreenCTM();
    if (!matrix || !view || drag || e.button !== 0) return;
    e.preventDefault();
    const inverse = matrix.inverse();
    const p = position(e,inverse);
    const offset = e.target === frame
      ? {x:view.x+view.width/2-p.x, y:view.y+view.height/2-p.y} : {x:0,y:0};
    drag = { id:e.pointerId, inverse, offset };
    svg.setPointerCapture(e.pointerId);
    move(e);
  });
  svg.addEventListener("pointermove",move);
  svg.addEventListener("lostpointercapture", e => {
    if (drag?.id !== e.pointerId) return;
    drag = undefined;
    update(view);
  });
  return update;
}
