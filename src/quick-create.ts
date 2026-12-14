import type { Shape, Side } from "./diagram";

type Box = Pick<Shape, "x" | "y" | "width" | "height">;

export const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" } as const;

export function nextPosition(source: Box, side: Side, draft: Box, obstacles: Box[]) {
  const horizontal = side === "left" || side === "right";
  const axis = horizontal ? "x" : "y";
  const size = horizontal ? "width" : "height";
  const forward = side === "right" || side === "bottom";
  const position = { x: source.x + (source.width - draft.width) / 2, y: source.y + (source.height - draft.height) / 2 };
  const after = (box: Box) => forward ? box[axis] + box[size] + 64 : box[axis] - draft[size] - 64;
  position[axis] = after(source);
  // Visit occupied intervals in travel order so a chain of neighbours is skipped in one pass.
  const order = (box: Box) => forward ? box[axis] : -box[axis] - box[size];
  for (const item of [...obstacles].sort((a, b) => order(a) - order(b))) {
    if (position.x < item.x + item.width + 12 && position.x + draft.width + 12 > item.x &&
        position.y < item.y + item.height + 12 && position.y + draft.height + 12 > item.y) {
      position[axis] = after(item);
    }
  }
  return position;
}
