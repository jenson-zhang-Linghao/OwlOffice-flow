# OwlOffice Flow 在线流程图编辑器 · Visio VSDX

[English README](README.en.md) · [中文版编辑器](https://jenson-zhang-linghao.github.io/OwlOffice-flow/?lang=zh-CN) · [English editor](https://jenson-zhang-linghao.github.io/OwlOffice-flow/en/)

OwlOffice Flow 是开源的在线流程图与泳道图编辑器，支持打开、编辑和保存 Microsoft Visio `.vsdx` 文件。左侧图形库用于添加图形，中间 SVG 矢量画布用于绘制和连线，顶部工具栏用于快速设置文字和颜色，右侧属性面板用于调整选中的图形或连接线。文件读写在浏览器内完成。

## 在线 Demo

- [报销审批流程](https://jenson-zhang-linghao.github.io/OwlOffice-flow/?lang=zh-CN&demo=expense)可以体验判断分支、连线样式和折点调整。
- [跨部门采购流程](https://jenson-zhang-linghao.github.io/OwlOffice-flow/?lang=zh-CN&demo=purchase)可以体验横向泳道、泳道标题和跨部门连线。

打开链接即可编辑示例，点击「保存」下载 VSDX。在编辑器顶部点击「示例」可以随时切换。也可以直接[下载报销审批流程示例文件](examples/报销审批流程.vsdx)。

![OwlOffice Flow 编辑器。左侧是图形库，中间是报销审批流程，右侧是选中图形的属性。](docs/screenshots/flow-editor.png)

## 产品功能

| 功能 | 说明 |
| --- | --- |
| 图形库 | 按通用、流程图、基本、箭头、复合等类别浏览，也可以按名称搜索。点击或拖拽即可插入。表格支持编辑单元格和调整行列，横向和纵向泳道支持编辑标题和调整泳道数。 |
| 画布与选区 | 画布可向四周延展，拖动空白处平移，滚轮缩放。支持网格吸附、点选多选、框选和方向键微调，以及撤销、重做、对齐、层级调整和锁定。 |
| 连接与走线 | 图形有 8 个默认锚点，可添加自定义连接点。连线时悬停在目标图形上会显示锚点并吸附。选中连线后可重新绑定端点，拖动正交线的每一段或折点，也可移动自由折线的折点。 |
| 连接线属性 | 可切换正交、直线、曲线或自由折线，设置实线、虚线、点线、箭头、圆角和线宽。起点、中间和终点可分别添加标签。 |
| 文字与颜色 | 提供 45 种字体选项、字号下拉、粗体、斜体、下划线和文字对齐。色板支持主题色、标准色、自定义颜色和高对比度筛选，也可取消填充或边框。 |
| 图形复用与文件 | 支持复制图形及样式、将常用图形存入本地便签本、为图形添加链接或数据字段。可新建、打开和保存 VSDX，也可通过右键菜单复制图像。 |
| 中英双语 | 在顶部选择「中文」或「English」。切换时保留当前图纸、文字和撤销记录。新建图形和打开示例时，默认文字使用当前语言。 |

![连接线编辑。画布上显示端点、线段与折点控制柄，右侧显示线型预设和线条属性。](docs/screenshots/flow-connector.png)

## 工作原理

```mermaid
flowchart LR
    Input["鼠标与键盘操作"] --> Model["图形与连接线模型"]
    VsdxIn["打开 VSDX"] --> Model
    Model --> Svg["SVG 画布"]
    Model --> VsdxOut["保存 VSDX"]
```

1. **数据模型与 SVG 渲染**。图形保存类型、坐标、尺寸、文字和样式。连接线保存两端绑定的图形与锚点、走线方式和用户调整的折点。渲染器由模型生成 SVG 轮廓、文本和路径，图形缩放后仍保持矢量显示。表格与泳道根据行列或泳道数计算分隔线和可编辑区域。
2. **坐标与编辑交互**。画布通过 SVG 的 `viewBox` 平移和缩放。编辑器把指针的屏幕坐标转换为画布坐标，因此拖动、框选和锚点命中在不同缩放比例下使用同一套几何计算。撤销与重做通过恢复编辑前后的模型快照实现。
3. **端点绑定与路由**。系统根据两端锚点的位置和方向计算路径。拖动图形时，连接线会根据新的锚点坐标更新端点。手动调整正交线段或折点后，中间折点会保存在模型里，方便继续编辑。
4. **VSDX 读写**。OwlOffice Flow 在浏览器内用 JSZip 读取 VSDX 压缩包，解析页面 XML 中的图形、几何、文字和连接关系，再转换为画布模型。保存时将模型写回 VSDX 页面和关系部件，并把自定义走线等编辑信息写入用户定义字段，以便在 OwlOffice Flow 中重新打开后继续编辑。

当前版本支持 **20 MB 以内的单页 VSDX**，连线须在两端绑定图形。部分来自其他编辑器的组合图形、嵌入对象以及旋转或翻转的导入图形暂未支持。

## 快速开始

1. 打开在线编辑器，点击左侧图形或将它拖到画布上。
2. 双击图形编辑文字。选中「连接线」工具，从一个图形的锚点拖到另一个图形的锚点。
3. 在工具栏或右侧属性面板调整样式，点击「保存」下载 `.vsdx` 文件。

| 常用操作 | 快捷方式 |
| --- | --- |
| 多选图形 | `Shift` + 点击。按住 `Ctrl` 或 `⌘` 从空白处拖动可框选。 |
| 微调位置 | 方向键移动 1 px，`Shift` + 方向键移动 10 px。 |
| 编辑选中对象的文字 | `F2` 或 `Enter` |
| 撤销或重做 | `Ctrl/⌘ + Z` 或 `Ctrl/⌘ + Shift + Z` |
| 保存 VSDX | `Ctrl/⌘ + S` |

## 通过 npm 运行

安装 Node.js 20 或更高版本后，在仓库目录中构建并启动编辑器。

```bash
npm ci
npm run build -- --base=./
node bin/owloffice-flow.mjs
```

打开终端显示的地址，默认是 `http://127.0.0.1:4173/`。如需指定端口，运行 `node bin/owloffice-flow.mjs --port 4180`。使用 `--help` 查看命令选项。

## 从源码运行

项目使用 TypeScript、SVG、Vite 和 JSZip。使用与 GitHub Actions 一致的 Node.js 24 可运行开发环境。

```bash
npm ci
npm run dev
```

执行 `npm run build` 可生成 `dist/`。推送到 `main` 后，GitHub Actions 会构建并发布到 GitHub Pages。

## 开源许可

OwlOffice Flow 使用 [MIT 许可证](LICENSE)。
