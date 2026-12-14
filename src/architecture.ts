import type { Point } from "./diagram";
import { ellipse } from "./shape-paths";

// Unit artwork is shared by the palette, the SVG canvas and Visio Geometry rows.
function path(...coords: number[]): Point[] {
  const points = [];
  for (let i = 0; i < coords.length; i += 2) points.push({ x: coords[i], y: coords[i+1] });
  return points;
}
const rect = (x: number, y: number, w: number, h: number) => path(x,y, x+w,y, x+w,y+h, x,y+h, x,y);
const ring = (x: number, y: number, rx: number, ry = rx) => [...ellipse(x,y,rx,ry), { x:x+rx, y }];
const colors = {
  client: ["#edf4ff","#477dc4"], network: ["#e2f6ef","#24846f"],
  service: ["#f1edff","#7961b2"], data: ["#fff4dc","#bb802c"],
} as const;

function symbol(label: string, category: keyof typeof colors, paths: Point[][]) {
  const [fill, stroke] = colors[category];
  return { label, fill, stroke, paths };
}

const architecture = {
  desktopclient: symbol("桌面客户端","client",[
    rect(5,12,90,60), path(5,58,95,58), path(43,72,39,88,61,88,57,72), path(25,88,75,88),
  ]),
  mobileclient: symbol("移动端","client",[
    path(29,3,71,3,77,9,77,91,71,97,29,97,23,91,23,9,29,3),
    path(39,12,61,12), path(23,76,77,76), ring(50,86,4),
  ]),
  apigateway: symbol("API 网关","network",[
    path(23,87,23,12,77,12,77,87), path(10,87,38,87), path(62,87,90,87),
    path(3,37,61,37), path(50,26,61,37,50,48), path(97,62,39,62), path(50,51,39,62,50,73),
  ]),
  loadbalancer: symbol("负载均衡","network",[
    ring(50,15,12), path(50,27,50,65), path(14,65,14,45,86,45,86,65),
    ...[14,50,86].map(x => rect(x-11,65,22,24)),
  ]),
  firewall: symbol("防火墙","network",[
    rect(3,12,94,76),path(3,37,97,37),path(3,63,97,63),
    ...[26,74].flatMap(x => [path(x,12,x,37), path(x,63,x,88)]),path(50,37,50,63),
  ]),
  server: symbol("服务器","service",[
    ...[5,38,71].flatMap(y => [rect(9,y,82,24),path(20,y+12,38,y+12),ring(77,y+12,4)]),
  ]),
  microservice: symbol("微服务","service",[
    path(50,3,91,26,91,74,50,97,9,74,9,26,50,3),path(9,26,50,50,91,26),
    path(50,50,50,97),path(29,15,70,38,70,59),
  ]),
  cluster: symbol("服务集群","service",[
    rect(33,4,34,24),rect(4,70,34,24),rect(62,70,34,24),
    path(50,28,50,49),path(21,70,21,49,79,49,79,70),ring(50,49,7),
  ]),
  messagequeue: symbol("消息队列","data",[
    rect(3,27,94,46), ...[11,39,67].map(x => rect(x,36,21,28)),path(31,12,69,12,62,5),path(69,88,31,88,38,95),
  ]),
  cache: symbol("缓存","data",[
    path(50,4,96,26,50,48,4,26,50,4),path(4,49,50,71,96,49),path(4,72,50,94,96,72),
  ]),
  sqldatabase: symbol("关系数据库","data",[
    ring(50,18,37,14), path(13,18,13,80),path(87,18,87,80),
    ...[47,80].map(y => ellipse(50,y,37,14).slice(0,21)),
  ]),
  objectstorage: symbol("对象存储","data",[
    ring(50,18,43,14),path(7,18,19,83),path(93,18,81,83),
    ellipse(50,83,31,11).slice(0,21),path(30,42,30,55,39,64,61,64,70,55,70,42),
  ]),
};

const network = {
  router: symbol("路由器","network",[
    ring(50,35,46,26),path(4,35,4,65), path(96,35,96,65),ellipse(50,65,46,26).slice(0,21),
    path(21,35,79,35),path(31,27,21,35,31,43),path(69,27,79,35,69,43),path(50,17,50,53),
    path(42,24,50,17,58,24),path(42,46,50,53,58,46),
  ]),
  networkswitch: symbol("交换机","network",[
    rect(3,42,94,36),path(3,42,19,22,81,22,97,42),...[11,28,45,62,79].map(x=>rect(x,54,10,11)),
  ]),
  wirelessap: symbol("无线接入点","network",[
    ...[46,32,18].map(r=>ellipse(50,68,r,r).slice(25,36)),ring(50,68,5),path(50,73,50,87),path(25,87,75,87),
  ]),
  networkprinter: symbol("网络打印机","client",[
    path(24,32,24,6,76,6,76,32),path(24,74,6,74,6,32,94,32,94,74,76,74),
    rect(24,56,52,38),path(33,68,67,68),path(33,80,57,80),ring(80,43,3),
  ]),
  nasstorage: symbol("网络存储","data",[
    rect(8,8,84,84),...[18,42,66].flatMap(x=>[rect(x,18,16,63),path(x+4,67,x+12,67)]),
  ]),
  vpnnode: symbol("VPN 节点","network",[
    path(50,4,90,17,88,53,74,78,50,96,26,78,12,53,10,17,50,4),
    rect(32,42,36,27),path(39,42,39,31,44,25,56,25,61,31,61,42),path(50,51,50,61),
  ]),
  networkhub: symbol("集线器","network",[
    rect(3,37,94,26),...[15,38,61,84].flatMap(x=>[path(x,17,x,37),path(x,63,x,83),rect(x-5,45,10,10)]),
  ]),
  networkphone: symbol("IP 电话","client",[
    rect(6,13,88,74),rect(16,6,20,88),rect(48,23,36,19),
    ...[53,64,75].map(y=>path(48,y,84,y)),
  ]),
};
const symbols = { ...architecture, ...network };
export type ArchitectureKind = keyof typeof symbols;
function types(source: typeof architecture | typeof network) {
  return (Object.keys(source) as ArchitectureKind[]).map(kind => {
  const { label, fill, stroke } = symbols[kind];
    return { kind, label, width: 148, height: 96, fill, stroke };
  });
}
export const architectureTypes = types(architecture);
export const networkTypes = types(network);

export function isArchitecture(kind: string): kind is ArchitectureKind {
  return Object.hasOwn(symbols,kind);
}

export function architecturePaths(kind: ArchitectureKind, width: number, height: number, preview = false) {
  const side = Math.min(width * .88, height * (preview ? 1 : .52));
  const x = (width - side) / 2, y = height * (preview ? .5 : .34) - side / 2;
  return symbols[kind].paths.map(line => line.map(p => ({ x:x+p.x*side/100, y:y+p.y*side/100 })));
}
