import { t } from "./i18n";
import { createShape, newDiagram, sampleDiagram, type Anchor, type Connector, type Diagram } from "./diagram";

const purchaseTitle = "跨部门采购流程";

function purchaseDiagram(): Diagram {
  const shapes = [
    {
      ...createShape("swimlane", 1, { x: 466, y: 251 }, t(purchaseTitle)),
      x: 36, y: 32, width: 860, height: 438,
      compound: { lanes: [t("申请部门"), t("财务部门"), t("采购部门")] },
    },
    createShape("terminal", 2, { x: 332, y: 160 }, t("开始")),
    createShape("process", 3, { x: 550, y: 160 }, t("提交采购申请")),
    createShape("decision", 4, { x: 550, y: 284 }, t("预算通过？")),
    createShape("process", 5, { x: 770, y: 284 }, t("退回补充资料")),
    createShape("process", 6, { x: 550, y: 408 }, t("创建采购订单")),
    createShape("terminal", 7, { x: 770, y: 408 }, t("完成")),
  ];
  const routes: [number, Anchor, number, Anchor, string?][] = [
    [2, "right", 3, "left"], [3, "bottom", 4, "top"],
    [4, "right", 5, "left", t("否")], [5, "top", 3, "right"],
    [4, "bottom", 6, "top", t("是")], [6, "right", 7, "left"],
  ];
  const connectors: Connector[] = routes.map(([from, start, to, end, text = ""], index) => ({
    id: shapes.length + index + 1,
    from: { id: from, side: start },
    to: { id: to, side: end },
    text,
    stroke: "#647489",
  }));
  return { ...newDiagram(), title: t(purchaseTitle), width: 932, height: 500, shapes, connectors };
}

const architectureTitle = "电商系统架构";

export function architectureDiagram(): Diagram {
  const shapes = [
    createShape("desktopclient", 1, { x: 110, y: 100 }),
    createShape("mobileclient", 2, { x: 110, y: 440 }),
    createShape("apigateway", 3, { x: 334, y: 270 }),
    createShape("microservice", 4, { x: 566, y: 100 }, t("商品服务")),
    createShape("microservice", 5, { x: 566, y: 270 }, t("订单服务")),
    createShape("microservice", 6, { x: 566, y: 440 }, t("文件服务")),
    createShape("cache", 7, { x: 790, y: 100 }),
    createShape("sqldatabase", 8, { x: 790, y: 270 }),
    createShape("objectstorage", 9, { x: 790, y: 440 }),
  ];
  const routes: [number, Anchor, number, Anchor][] = [
    [1,"right",3,"top"], [2,"right",3,"bottom"],
    [3,"top-right",4,"left"], [3,"right",5,"left"], [3,"bottom-right",6,"left"],
    [4,"right",7,"left"], [5,"right",8,"left"], [6,"right",9,"left"],
  ];
  const connectors = routes.map(([from, start, to, end], i) => ({
    id: shapes.length + i + 1, text: "", stroke: "#60748e", style: { radius: 8 },
    from: { id: from, side: start }, to: { id: to, side: end },
  }));
  return { ...newDiagram(), title: t(architectureTitle), width: 900, height: 540, shapes, connectors };
}

const networkTitle = "园区网络拓扑";

export function networkDiagram(): Diagram {
  const shapes = [
    { ...createShape("container", 1, { x: 481, y: 248 }, t("园区网络")), x: 16, y: 15, width: 930, height: 465 },
    { ...createShape("container", 2, { x: 754, y: 263 }, t("办公区")), x: 583, y: 78, width: 342, height: 370, stroke: "#71ad9d", fill: "#f3fbf9" },
    createShape("router", 3, { x: 115, y: 260 }),
    createShape("firewall", 4, { x: 300, y: 260 }),
    createShape("networkswitch", 5, { x: 482, y: 260 }, t("核心交换机")),
    createShape("wirelessap", 6, { x: 670, y: 190 }),
    createShape("mobileclient", 7, { x: 838, y: 190 }),
    createShape("networkswitch", 8, { x: 670, y: 356 }, t("接入交换机")),
    createShape("networkprinter", 9, { x: 838, y: 356 }),
  ];
  const routes: [number, Anchor, number, Anchor][] = [
    [3,"right",4,"left"], [4,"right",5,"left"], [5,"top",6,"left"],
    [6,"right",7,"left"], [5,"bottom",8,"left"], [8,"right",9,"left"],
  ];
  const connectors = routes.map(([from, start, to, end], i) => ({
    id: shapes.length + i + 1, text: "", stroke: "#60748e", style: { radius: 8 },
    from: { id: from, side: start }, to: { id: to, side: end },
  }));
  return { ...newDiagram(), title: t(networkTitle), width: 962, height: 495, shapes, connectors };
}

export const demos = [
  { id: "expense", title: "报销审批流程", description: "体验条件分支、折线连线和补充材料回路", create: sampleDiagram },
  { id: "purchase", title: purchaseTitle, description: "体验三部门泳道、可编辑标题和跨泳道连线", create: purchaseDiagram },
  { id: "architecture", title: architectureTitle, description: "从客户端和网关到微服务、缓存及存储", create: architectureDiagram },
  { id: "network", title: networkTitle, description: "拖动嵌套容器，查看设备和连线如何跟随移动", create: networkDiagram },
];
