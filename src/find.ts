import type { Diagram, LabelKey } from "./diagram";
import { compoundLayout, isCompound, setCompoundText, type CompoundRegionKey } from "./compound";
import { available, visibleDrawing } from "./drawing-tools";

type Field = {
  id: number;
  region?: CompoundRegionKey;
  label?: LabelKey;
  locked: boolean;
  text: string;
  write: (text: string) => void;
};
export type TextHit = { field: Field; start: number; end: number };

// Search stored strings, keeping field placeholders intact in their source form.
export function findText(page: Diagram, query: string, matchCase: boolean) {
  const hits: TextHit[] = [];
  if (!query) return hits;
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), matchCase ? "gu" : "giu");
  function scan(field: Field) {
    for (const match of field.text.matchAll(pattern)) {
      hits.push({ field, start: match.index!, end: match.index! + match[0].length });
    }
  }
  const { shapes, connectors } = visibleDrawing(page);
  for (const shape of shapes) {
    const locked = !!shape.locked || !available(page, shape);
    if (isCompound(shape.kind)) {
      for (const { key, text } of compoundLayout(shape).regions) {
        scan({id:shape.id, region:key, locked, text, write: value => setCompoundText(shape, key, value)});
      }
    } else scan({id:shape.id, locked, text:shape.text, write: value => { shape.text = value; }});
  }
  for (const line of connectors) {
    const locked = !available(page, line);
    for (const [key,label] of [["startText","start"],["text","middle"],["endText","end"]] as const) {
      const text = line[key];
      if (text) scan({id:line.id, label, locked, text, write: value => { line[key] = value; }});
    }
  }
  return hits;
}

// Hits are in field and character order. Rebuild each affected field once,
// so replacement text (including "$&" and the query itself) stays literal.
export function replaceHits(hits: TextHit[], replacement: string) {
  let count = 0, index = 0;
  while (index < hits.length) {
    const field = hits[index].field;
    let cursor = 0, result = "";
    while (index < hits.length && hits[index].field === field) {
      const {start,end} = hits[index++];
      if (field.locked || field.text.slice(start,end) === replacement) continue;
      result += field.text.slice(cursor,start) + replacement;
      cursor = end;
      count++;
    }
    if (cursor) field.write(result + field.text.slice(cursor));
  }
  return count;
}
