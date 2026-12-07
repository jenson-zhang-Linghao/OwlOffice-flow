import type { Point } from "./diagram";
import { appendCurve, scaleOutline, turnPoint, type Coordinate, type QuarterTurn, type StencilGeometry } from "./shape-paths";

const polygon = (...points: Coordinate[]) => scaleOutline(1, 1, points);

function arrow(label: string, width: number, height: number, geometry: StencilGeometry, solid = false) {
  const stroke = "#697f9b";
  return { label, width, height, ...geometry, fill: solid ? stroke : "#e8eff9", stroke, initialText: "" };
}

function rightArrow(shoulder: number, halfShaft: number, notch = 0) {
  return polygon([0, .5 - halfShaft], [shoulder, .5 - halfShaft], [shoulder, 0], [1, .5],
    [shoulder, 1], [shoulder, .5 + halfShaft], [0, .5 + halfShaft], [notch, .5]);
}

function doubleArrow(shoulder: number, halfShaft: number) {
  return polygon([0, .5], [shoulder, 0], [shoulder, .5 - halfShaft],
    [1 - shoulder, .5 - halfShaft], [1 - shoulder, 0], [1, .5], [1 - shoulder, 1],
    [1 - shoulder, .5 + halfShaft], [shoulder, .5 + halfShaft], [shoulder, 1]);
}

function slimHead(innerShoulder: number, outerShoulder: number, halfShaft: number) {
  return polygon([0, .5 - halfShaft], [innerShoulder, .5 - halfShaft], [outerShoulder - .09, .06],
    [outerShoulder, 0], [1, .5], [outerShoulder, 1], [outerShoulder - .09, .94],
    [innerShoulder, .5 + halfShaft], [0, .5 + halfShaft]);
}

function crossArrow(headLength: number, halfHead: number, halfShaft: number) {
  const quarter = polygon([.5, 0], [.5 + halfHead, headLength], [.5 + halfShaft, headLength],
    [.5 + halfShaft, .5 - halfShaft], [1 - headLength, .5 - halfShaft], [1 - headLength, .5 - halfHead]);
  return [0, 1, 2, 3].flatMap(turn => turn ? quarter.map(point => turnPoint(point, 1, 1, turn as QuarterTurn)) : quarter);
}

function roundElbow() {
  const points = polygon([0, 1], [0, .49]);
  appendCurve(points, 1, 1, [0, .25], [.12, .13], [.39, .13]);
  points.push(...polygon([.63, .13], [.63, 0], [1, .29], [.63, .58], [.63, .44], [.40, .44]));
  appendCurve(points, 1, 1, [.32, .44], [.29, .48], [.29, .58]);
  return [...points, ...polygon([.29, 1])];
}

function roundFork() {
  const points = polygon([0, .61], [.12, .61], [.12, .48]);
  appendCurve(points, 1, 1, [.12, .22], [.25, .13], [.47, .13]);
  points.push(...polygon([.63, .13], [.63, 0], [1, .29], [.63, .58], [.63, .43], [.49, .43]));
  appendCurve(points, 1, 1, [.42, .43], [.42, .47], [.42, .54]);
  return [...points, ...polygon([.42, .61], [.56, .61], [.28, 1])];
}

function swoosh() {
  const points = polygon([0, 1]);
  appendCurve(points, 1, 1, [.05, .45], [.25, .17], [.62, .14]);
  points.push(...polygon([.62, 0], [1, .28], [.62, .59], [.62, .44]));
  appendCurve(points, 1, 1, [.29, .47], [.10, .64], [0, 1]);
  return points;
}

function turnBack() {
  const points = polygon([1, 1], [.42, 1]);
  appendCurve(points, 1, 1, [-.10, 1], [-.16, .17], [.46, .14]);
  points.push(...polygon([.46, 0], [.73, .24], [.46, .47], [.46, .35]));
  appendCurve(points, 1, 1, [.16, .40], [.19, .77], [.45, .77]);
  return [...points, ...polygon([1, .77])];
}

function pointerStroke(index: number, side: -1 | 1): Coordinate {
  const fraction = index / 12;
  const half = .25 * (1 - fraction) * side;
  return [.25 + .75 * fraction + half, .75 - .75 * fraction + half];
}

const simpleRight = rightArrow(.61, .19);

const definitions = {
  leftarrow: arrow("向左箭头", 124, 82, {
    outline: simpleRight.map(point => turnPoint(point, 1, 1, 2)),
  }),
  uparrow: arrow("向上箭头", 82, 124, {
    outline: simpleRight.map(point => turnPoint(point, 1, 1, 3)),
  }),
  downarrow: arrow("向下箭头", 82, 124, {
    outline: simpleRight.map(point => turnPoint(point, 1, 1, 1)),
  }),
  notchedarrow: arrow("凹尾箭头", 128, 73, { outline: rightArrow(.62, .20, .16) }),
  ribbonarrow: arrow("燕尾条形箭头", 133, 43, {
    outline: polygon([0, 0], [.90, 0], [1, .5], [.90, 1], [0, 1], [.09, .5]),
  }),
  pentagonarrow: arrow("五边形箭头", 126, 43, {
    outline: polygon([0, 0], [.90, 0], [1, .5], [.90, 1], [0, 1]),
  }),
  narrowarrow: arrow("细杆箭头", 128, 72, { outline: rightArrow(.79, .15) }),
  doublearrow: arrow("双向箭头", 128, 75, { outline: doubleArrow(.34, .21) }),
  narrowdoublearrow: arrow("细杆双向箭头", 129, 72, { outline: doubleArrow(.24, .17) }),
  sweptarrow: arrow("飞翼箭头", 127, 77, {
    outline: polygon([0, .22], [.57, .36], [.47, 0], [1, .5], [.47, 1], [.57, .64], [0, .78], [.16, .5]),
    center: [.60, .5],
  }),
  thinarrow: arrow("窄头箭头", 124, 66, { outline: slimHead(.81, .79, .16) }),
  barbedarrow: arrow("折头箭头", 124, 68, { outline: slimHead(.79, .82, .19) }),
  blocktailarrow: arrow("方尾箭头", 130, 61, {
    outline: polygon([0, 0], [.59, 0], [.59, .32], [.79, .32], [.79, .10], [1, .5],
      [.79, .90], [.79, .68], [.59, .68], [.59, 1], [0, 1]),
  }),
  elbowarrow: arrow("直角转向箭头", 109, 109, {
    outline: polygon([0, 1], [0, .15], [.62, .15], [.62, 0], [1, .31],
      [.62, .62], [.62, .47], [.30, .47], [.30, 1]),
    center: [.16, .36],
  }),
  roundelbowarrow: arrow("圆角转向箭头", 109, 109, {
    outline: roundElbow(), center: [.22, .32],
  }),
  forkarrow: arrow("直角双转向箭头", 109, 109, {
    outline: polygon([0, .61], [.13, .61], [.13, .13], [.62, .13], [.62, 0], [1, .29],
      [.62, .58], [.62, .44], [.42, .44], [.42, .61], [.56, .61], [.28, 1]),
    center: [.28, .34],
  }),
  roundforkarrow: arrow("圆角双转向箭头", 109, 109, {
    outline: roundFork(), center: [.29, .43],
  }),
  stepdoublearrow: arrow("阶梯双向箭头", 126, 65, {
    outline: polygon([0, .5], [.26, .04], [.26, .24], [.31, .24], [.31, 0], [.69, 0],
      [.69, .24], [.74, .24], [.74, .04], [1, .5], [.74, .96], [.74, .76],
      [.69, .76], [.69, 1], [.31, 1], [.31, .76], [.26, .76], [.26, .96]),
  }),
  widecrossarrow: arrow("宽头四向箭头", 110, 110, { outline: crossArrow(.28, .21, .11) }),
  blockforkarrow: arrow("方块双向转角箭头", 111, 102, {
    outline: polygon([0, 0], [.62, 0], [.62, .26], [.76, .26], [.76, .13], [1, .37],
      [.76, .61], [.76, .49], [.61, .49], [.61, .72], [.69, .72], [.43, 1],
      [.18, .72], [.27, .72], [.27, .63], [0, .63]),
  }),
  crossarrow: arrow("四向箭头", 110, 110, { outline: crossArrow(.24, .20, .10) }),
  threearrow: arrow("三向箭头", 130, 91, {
    outline: polygon([.5, 0], [.73, .47], [.59, .47], [.59, .60], [.75, .60],
      [.75, .42], [1, .72], [.75, 1], [.75, .82], [.25, .82], [.25, 1],
      [0, .72], [.25, .42], [.25, .60], [.41, .60], [.41, .47], [.27, .47]),
    center: [.5, .67],
  }),
  taperedarrow: arrow("收腰箭头", 131, 62, {
    outline: polygon([0, 0], [.24, 0], [.43, .33], [.79, .33], [.79, .04], [1, .5],
      [.79, .96], [.79, .67], [.43, .67], [.24, 1], [0, 1]),
  }),
  fishtailarrow: arrow("鱼尾箭头", 131, 79, {
    outline: polygon([0, .10], [.26, .10], [.39, .39], [.79, .39], [.79, 0], [1, .5],
      [.79, 1], [.79, .61], [.39, .61], [.26, .90], [0, .90], [.17, .5]),
  }),
  stripedarrow: arrow("条纹尾箭头", 135, 74, {
    outline: rightArrow(.64, .19),
    details: [.07, .12, .18, .24].map(x => polygon([x, .31], [x, .69])),
  }),
  swoosharrow: arrow("上扬弧形箭头", 116, 99, { outline: swoosh(), center: [.62, .30] }),
  turnbackarrow: arrow("回转箭头", 114, 107, { outline: turnBack(), center: [.12, .55] }),
  pointerarrow: arrow("实心指向箭头", 96, 96, {
    outline: polygon([0, .48], [1, 0], [.52, 1]),
  }, true),
  hatchedpointer: arrow("斜纹指向箭头", 96, 96, {
    details: Array.from({ length: 13 }, (_, index) => polygon(pointerStroke(index, -1),
      index === 12 ? [.99, .01] : pointerStroke(index, 1))),
    ports: {
      top: pointerStroke(12, 1), right: pointerStroke(9, 1), bottom: pointerStroke(0, 1), left: pointerStroke(0, -1),
      "top-left": pointerStroke(7, -1), "top-right": pointerStroke(10, 1),
      "bottom-right": pointerStroke(3, 1), "bottom-left": pointerStroke(2, -1),
    },
  }),
};

export type ArrowStencilKind = keyof typeof definitions;
const stencils: Record<ArrowStencilKind, ReturnType<typeof arrow>> = definitions;

export function arrowStencil(kind: string) {
  return Object.hasOwn(stencils, kind) ? stencils[kind as ArrowStencilKind] : undefined;
}

export const arrowStencilTypes = (Object.keys(stencils) as ArrowStencilKind[]).map(kind => {
  const { label, width, height, fill, stroke, initialText } = stencils[kind];
  return { kind, label, width, height, fill, stroke, initialText };
});
