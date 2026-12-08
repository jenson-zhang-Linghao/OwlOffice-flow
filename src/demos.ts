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

export const demos = [
  { id: "expense", title: "报销审批流程", description: "体验条件分支、折线连线和补充材料回路", create: sampleDiagram },
  { id: "purchase", title: purchaseTitle, description: "体验三部门泳道、可编辑标题和跨泳道连线", create: purchaseDiagram },
];
