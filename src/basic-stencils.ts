import type { Point } from "./diagram";
import { appendCurve, arc, ellipse, scaleOutline, type Coordinate, type StencilGeometry } from "./shape-paths";

const palette = {
  gray: ["#f3f5f7", "#8594a2"],
  blue: ["#edf2fa", "#839fca"],
  green: ["#e9f5f1", "#76a999"],
  yellow: ["#fff3d8", "#c49a48"],
  red: ["#fcece8", "#c7847f"],
  shaded: ["#c8d1db", "#64768b"],
} as const;

function stencil(label: string, width: number, height: number, geometry: StencilGeometry,
  color: keyof typeof palette = "gray", initialText = "") {
  const [fill, stroke] = palette[color];
  return { label, width, height, fill, stroke, initialText, ...geometry };
}

const polygon = (...coordinates: Coordinate[]) => scaleOutline(1, 1, coordinates);
const closed = (points: Point[]) => [...points, points[0]];
const inset = (points: Point[], x: number, y: number) =>
  points.map(point => ({ x: x + point.x * (1 - 2 * x), y: y + point.y * (1 - 2 * y) }));
const rectangle = polygon([0, 0], [1, 0], [1, 1], [0, 1]);
const circle = ellipse(.5, .5, .5, .5);

function curved(start: Coordinate, ...controls: Coordinate[]) {
  const path = polygon(start);
  for (let i = 0; i < controls.length; i += 3) {
    appendCurve(path, 1, 1, controls[i], controls[i + 1], controls[i + 2]);
  }
  return path;
}

function octagon(cut: number) {
  return polygon([cut, 0], [1 - cut, 0], [1, cut], [1, 1 - cut],
    [1 - cut, 1], [cut, 1], [0, 1 - cut], [0, cut]);
}

function star(tips: number, insetRadius: number, rotation = -Math.PI / 2) {
  return Array.from({ length: tips * 2 }, (_, index) => {
    const angle = rotation + index * Math.PI / tips;
    const radius = index % 2 === 0 ? .5 : insetRadius;
    return { x: .5 + Math.cos(angle) * radius, y: .5 + Math.sin(angle) * radius };
  });
}

function roundedCorners(corners: [boolean, boolean, boolean, boolean], radius = .19) {
  const rx = radius * .65;
  const ry = radius;
  const arcs = [
    arc(1 - rx, ry, rx, ry, -Math.PI / 2, Math.PI / 2),
    arc(1 - rx, 1 - ry, rx, ry, 0, Math.PI / 2),
    arc(rx, 1 - ry, rx, ry, Math.PI / 2, Math.PI / 2),
    arc(rx, ry, rx, ry, Math.PI, Math.PI / 2),
  ];
  return arcs.flatMap((points, index) => corners[index] ? points : [rectangle[(index + 1) % 4]]);
}

const plaque = [
  ...arc(1, 0, .12, .20, Math.PI, -Math.PI / 2),
  ...arc(1, 1, .12, .20, -Math.PI / 2, -Math.PI / 2),
  ...arc(0, 1, .12, .20, 0, -Math.PI / 2),
  ...arc(0, 0, .12, .20, Math.PI / 2, -Math.PI / 2),
];

const diagonals = Array.from({ length: 7 }, (_, index) => {
  const offset = (index - 3) / 4;
  return polygon([Math.max(0, -offset), 1 - Math.max(0, offset)],
    [1 - Math.max(0, offset), Math.max(0, -offset)]);
});
const reverseDiagonals = diagonals.map(path => path.map(({ x, y }) => ({ x: 1 - x, y })));
const verticals = Array.from({ length: 7 }, (_, index) => polygon([(index + 1) / 8, 0], [(index + 1) / 8, 1]));
const horizontals = Array.from({ length: 3 }, (_, index) => polygon([0, (index + 1) / 4], [1, (index + 1) / 4]));

function scallops(start: Coordinate, end: Coordinate, count: number, depth: number) {
  const [x, y] = start;
  const dx = (end[0] - x) / count;
  const dy = (end[1] - y) / count;
  const length = Math.hypot(dx, dy);
  const path = polygon(start);
  for (let index = 0; index < count; index++) {
    const ax = x + index * dx;
    const ay = y + index * dy;
    const bulgeX = dy / length * depth;
    const bulgeY = -dx / length * depth;
    appendCurve(path, 1, 1, [ax + dx * .28 + bulgeX, ay + dy * .28 + bulgeY],
      [ax + dx * .72 + bulgeX, ay + dy * .72 + bulgeY], [ax + dx, ay + dy]);
  }
  return path;
}

const cloudBox = [
  ...scallops([.05, .05], [.95, .05], 10, .06),
  ...scallops([.95, .05], [.95, .95], 7, .06),
  ...scallops([.95, .95], [.05, .95], 10, .06),
  ...scallops([.05, .95], [.05, .05], 7, .06),
];
const cloudBubble = curved([.17, .69],
  [.03, .73], [0, .47], [.16, .43],
  [.16, .24], [.31, .16], [.39, .30],
  [.40, .03], [.66, .03], [.71, .27],
  [.78, .15], [.91, .21], [.90, .39],
  [1.03, .38], [1.025, .66], [.90, .65],
  [.91, .82], [.70, .89], [.63, .76],
  [.62, .91], [.38, .89], [.34, .77],
  [.26, .86], [.14, .81], [.17, .69]);
const burstBubble = star(26, .425).map(({ x, y }, index) =>
  index === 32 ? { x: .04, y: 1 } : { x, y: y * .83 });

function cone(roundBase: boolean) {
  return [{ x: .5, y: 0 }, ...arc(.5, roundBase ? .87 : .91, .5, roundBase ? .13 : .09, 0, Math.PI)];
}

const moon = curved([.57, 0],
  [.10, .14], [.02, .54], [.20, .81],
  [.36, 1.03], [.56, 1.02], [.85, .92],
  [.52, .85], [.21, .41], [.57, 0]);

const roundedBubble = [
  ...arc(.87, .17, .13, .17, -Math.PI / 2, Math.PI / 2),
  ...arc(.87, .62, .13, .17, 0, Math.PI / 2),
  ...curved([.39, .79], [.32, .91], [.23, .98], [.10, 1],
    [.17, .95], [.23, .85], [.23, .79]),
  ...arc(.13, .62, .13, .17, Math.PI / 2, Math.PI / 2),
  ...arc(.13, .17, .13, .17, Math.PI, Math.PI / 2),
];

const bevel = inset(rectangle, .11, .20);
const bevelEdges = rectangle.map((corner, index) => [corner, bevel[index]]);
const doubleSlope = (angle: number) => arc(.5, .5, .37, .37, angle + .15, Math.PI - .30);

const definitions = {
  verticalsides: stencil("左右边框", 126, 62, {
    details: [polygon([0, 0], [0, 1]), polygon([1, 0], [1, 1])],
    ports: { top: [0, .2], right: [1, .5], bottom: [1, .8], left: [0, .5],
      "top-left": [0, 0], "top-right": [1, 0], "bottom-right": [1, 1], "bottom-left": [0, 1] },
  }),
  leftside: stencil("左边框", 126, 62, {
    details: [polygon([0, 0], [0, 1])],
    ports: { top: [0, 0], right: [0, .42], bottom: [0, 1], left: [0, .57],
      "top-left": [0, .14], "top-right": [0, .28], "bottom-right": [0, .71], "bottom-left": [0, .86] },
  }),
  uppercorner: stencil("左上边框", 126, 62, {
    details: [polygon([0, 1], [0, 0], [1, 0])],
    ports: { top: [.5, 0], right: [1, 0], bottom: [0, 1], left: [0, .5],
      "top-left": [0, 0], "top-right": [.75, 0], "bottom-right": [.25, 0], "bottom-left": [0, .75] },
  }),
  lowercorner: stencil("右下边框", 126, 62, {
    details: [polygon([0, 1], [1, 1], [1, 0])],
    ports: { top: [1, 0], right: [1, .5], bottom: [.5, 1], left: [0, 1],
      "top-left": [.25, 1], "top-right": [1, .25], "bottom-right": [1, 1], "bottom-left": [.75, 1] },
  }),
  regularoctagon: stencil("正八边形", 94, 94, { outline: octagon(1 / (2 + Math.SQRT2)) }),
  openoctagon: stencil("八边折线", 94, 94, {
    details: [octagon(.25)],
    ports: { top: [.5, 0], right: [1, .5], bottom: [.5, 1], left: [0, .5],
      "top-left": [.25, 0], "top-right": [.875, .125], "bottom-right": [.875, .875], "bottom-left": [.125, .875] },
  }),
  hatchdiag: stencil("斜纹矩形", 128, 62, { outline: rectangle, details: diagonals }),
  hatchreverse: stencil("反斜纹矩形", 128, 62, { outline: rectangle, details: reverseDiagonals }),
  hatchvertical: stencil("竖纹矩形", 128, 62, { outline: rectangle, details: verticals }),
  hatchhorizontal: stencil("横纹矩形", 128, 62, { outline: rectangle, details: horizontals }),
  hatchgrid: stencil("方格矩形", 128, 62, { outline: rectangle, details: [...verticals, ...horizontals] }),
  hatchcross: stencil("斜格矩形", 128, 62, { outline: rectangle, details: [...diagonals, ...reverseDiagonals] }),
  starfour: stencil("四角星", 90, 90, { outline: star(4, .14) }, "yellow"),
  starsix: stencil("六角星", 92, 92, { outline: star(6, .29, 0) }, "yellow"),
  stareight: stencil("八角星", 92, 92, { outline: star(8, .30) }, "yellow"),
  ribbonbanner: stencil("横幅", 132, 58, {
    outline: polygon([0, .22], [.24, .22], [.24, 0], [.76, 0], [.76, .22], [1, .22], [.86, .61],
      [1, 1], [.70, 1], [.70, .79], [.30, .79], [.30, 1], [0, 1], [.14, .61]),
    details: [polygon([.24, .22], [.24, .79], [.76, .79], [.76, .22]),
      polygon([.24, .79], [.30, 1]), polygon([.76, .79], [.70, 1])],
  }, "blue"),
  thoughtbubble: stencil("云形标注", 132, 82, {
    outline: cloudBubble, details: [closed(ellipse(.19, .88, .075, .048)),
      closed(ellipse(.10, .95, .044, .027)), closed(ellipse(.045, .982, .02, .013))],
  }, "blue"),
  scallopedbox: stencil("波齿矩形", 128, 79, { outline: cloudBox }),
  cone: stencil("圆锥", 92, 94, {
    outline: cone(true), details: [arc(.5, .87, .5, .13, Math.PI, Math.PI)],
  }, "blue"),
  shallowcone: stencil("浅底圆锥", 92, 94, { outline: cone(false) }, "blue"),
  ring: stencil("圆环", 92, 92, { outline: circle, holes: [ellipse(.5, .5, .26, .26)] }, "blue"),
  teardrop: stencil("水滴", 76, 94, {
    outline: curved([.5, 0], [.62, .23], [1, .49], [1, .69],
      [1, 1.10], [0, 1.10], [0, .69], [0, .49], [.38, .23], [.5, 0]),
  }, "blue"),
  lightning: stencil("闪电", 74, 96, {
    outline: polygon([.58, 0], [1, .26], [.60, .41], [.81, .54], [.49, .67],
      [.72, .78], [0, 1], [.30, .76], [.07, .64], [.36, .45], [.07, .31]),
    center: [.46, .40],
  }, "yellow"),
  semicircle: stencil("半圆", 118, 59, { outline: arc(.5, 0, .5, 1, 0, Math.PI) }, "blue"),
  heart: stencil("心形", 93, 92, {
    outline: curved([.5, .14], [.25, -.16], [-.044, .08], [.01, .40],
      [.06, .57], [.35, .85], [.5, 1], [.65, .85], [.94, .57], [.99, .40],
      [1.044, .08], [.75, -.16], [.5, .14]),
  }, "red"),
  regularhexagon: stencil("正六边形", 110, 95, {
    outline: polygon([.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]),
  }, "blue"),
  isocube: stencil("等轴立方体", 100, 100, {
    outline: polygon([.5, 0], [1, .24], [1, .76], [.5, 1], [0, .76], [0, .24]),
    details: [polygon([0, .24], [.5, .49], [1, .24]), polygon([.5, .49], [.5, 1])],
  }, "blue"),
  burstbubble: stencil("爆炸形标注", 140, 80, { outline: burstBubble }, "yellow"),
  crescent: stencil("月牙", 78, 92, { outline: moon, center: [.25, .59] }, "yellow"),
  prohibition: stencil("禁止符号", 92, 92, {
    outline: circle, holes: [doubleSlope(Math.PI / 4), doubleSlope(Math.PI * 1.25)],
  }, "red"),
  octagon: stencil("切角八边形", 94, 94, { outline: octagon(.20) }),
  orthogonaltriangle: stencil("直角三角形", 108, 82, {
    outline: polygon([0, 0], [1, 1], [0, 1]), center: [.27, .73],
  }, "yellow"),
  obtusetriangle: stencil("钝角三角形", 116, 78, {
    outline: polygon([0, 0], [1, 1], [.28, 1]), center: [.44, .78],
  }, "yellow"),
  ovalbubble: stencil("椭圆标注", 130, 72, {
    outline: [...arc(.5, .42, .5, .42, Math.PI * .77, Math.PI * 1.91, 36), ...polygon([.07, 1])],
  }, "blue"),
  pentagon: stencil("五边形", 100, 94, {
    outline: polygon([.5, 0], [1, .37], [.80, 1], [.20, 1], [0, .37]),
  }, "blue"),
  lens: stencil("尖椭圆", 58, 98, {
    outline: curved([.5, 0], [1.16, .34], [1.16, .66], [.5, 1],
      [-.16, .66], [-.16, .34], [.5, 0]),
  }, "blue"),
  pyramid: stencil("金字塔", 108, 100, {
    outline: polygon([.40, 0], [1, .80], [.60, 1], [0, .90]),
    details: [polygon([.40, 0], [.60, 1])],
  }, "yellow"),
  diagonalsnip: stencil("对角切角矩形", 126, 66, {
    outline: polygon([.14, 0], [1, 0], [1, .77], [.86, 1], [0, 1], [0, .23]),
  }),
  diagonalround: stencil("对角圆角矩形", 126, 66, { outline: roundedCorners([false, true, false, true]) }),
  cornerround: stencil("单圆角矩形", 126, 66, { outline: roundedCorners([false, false, false, true]) }),
  threeround: stencil("三圆角矩形", 126, 66, { outline: roundedCorners([true, true, false, true]) }),
  plaque: stencil("凹角铭牌", 126, 66, { outline: plaque }),
  frame: stencil("矩形框", 126, 66, { outline: rectangle, holes: [inset(rectangle, .11, .18)] }),
  roundedframe: stencil("圆角框", 126, 66, {
    outline: roundedCorners([true, true, true, true], .34),
    holes: [inset(roundedCorners([true, true, true, true], .28), .10, .16)],
  }),
  plaqueframe: stencil("凹角铭牌框", 126, 66, { outline: plaque, holes: [inset(plaque, .10, .16)] }),
  framecorner: stencil("相框角", 126, 68, {
    outline: polygon([0, 0], [1, 0], [.87, .18], [.10, .18], [.10, .83], [0, 1]), center: [.05, .08],
  }),
  diagonalstripe: stencil("对角条带", 126, 70, {
    outline: polygon([0, 1], [1, 0], [1, .18], [.18, 1]), center: [.54, .54],
  }),
  roundedbubble: stencil("圆角矩形标注", 132, 72, { outline: roundedBubble }, "blue"),
  stackedrect: stencil("层叠矩形", 124, 72, {
    outline: polygon([0, 0], [.87, 0], [.87, .08], [.94, .08], [.94, .15],
      [1, .15], [1, 1], [.13, 1], [.13, .93], [.06, .93], [.06, .86], [0, .86]),
    details: [polygon([0, .86], [.87, .86], [.87, .08]), polygon([.06, .93], [.94, .93], [.94, .15])],
  }),
  smiley: stencil("笑脸", 90, 90, {
    outline: circle,
    details: [
      closed(ellipse(.32, .36, .031, .076)), closed(ellipse(.68, .36, .031, .076)),
      arc(.5, .52, .32, .28, .22, Math.PI - .44),
    ],
  }, "yellow"),
  starfive: stencil("五角星", 93, 93, { outline: star(5, .205) }, "yellow"),
  sun: stencil("太阳", 96, 96, {
    outline: star(8, .31), details: [closed(ellipse(.5, .5, .30, .30))],
  }, "yellow"),
  checkmark: stencil("勾选符号", 82, 96, {
    outline: curved([.02, .69], [.02, .55], [.20, .49], [.32, .70],
      [.43, .43], [.68, .11], [.83, .03], [.95, -.03], [1.04, .04], [.97, .13],
      [.71, .36], [.58, .65], [.46, .91], [.42, 1.02], [.23, 1.02], [.18, .92],
      [.11, .78], [.05, .73], [.02, .69]),
    center: [.35, .81],
  }, "green"),
  button: stencil("立体按钮", 122, 56, { outline: rectangle, details: [closed(bevel), ...bevelEdges] }, "gray", "按钮"),
  shadedbutton: stencil("阴影按钮", 122, 56, {
    outline: rectangle, details: [closed(bevel), ...bevelEdges,
      ...[.04, .07, .10].map(gap => polygon([gap, 1 - gap * 1.7], [1 - gap, 1 - gap * 1.7], [1 - gap, gap * 1.7]))],
  }, "shaded", "按钮"),
};

export type BasicStencilKind = keyof typeof definitions;
const stencils: Record<BasicStencilKind, ReturnType<typeof stencil>> = definitions;

export function basicStencil(kind: string) {
  return Object.hasOwn(stencils, kind) ? stencils[kind as BasicStencilKind] : undefined;
}

export const basicStencilTypes = (Object.keys(stencils) as BasicStencilKind[]).map(kind => {
  const { label, width, height, fill, stroke, initialText } = stencils[kind];
  return { kind, label, width, height, fill, stroke, initialText };
});
