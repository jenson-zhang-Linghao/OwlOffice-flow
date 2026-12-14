# OwlOffice Flow — Online Visio VSDX Flowchart Editor

[简体中文](README.md) · [Open OwlOffice Flow in English](https://jenson-zhang-linghao.github.io/OwlOffice-flow/en/)

OwlOffice Flow is an open-source browser editor for flowcharts and swimlane diagrams. It opens, edits, and saves Microsoft Visio `.vsdx` files locally in your browser. Add shapes from the left panel, draw on the SVG canvas, and adjust text, colors, and connector properties from the toolbar or inspector.

## Online demos

- [Expense Approval](https://jenson-zhang-linghao.github.io/OwlOffice-flow/en/?demo=expense) shows decision branches, elbow connectors, and a revision loop.
- [Cross-team Purchasing](https://jenson-zhang-linghao.github.io/OwlOffice-flow/en/?demo=purchase) shows editable swimlanes and connections between departments.

Choose **Examples → E-commerce architecture** to explore the connections between clients, an API gateway, services and storage. [Download the architecture VSDX sample](examples/电商系统架构.vsdx).

Choose **Examples → Campus network topology**. Drag the **Office** header, then the **Campus network** header to see which devices move with each frame. [Download the Chinese VSDX sample](examples/园区网络拓扑.vsdx).

Edit a demo and click **Save** to download a VSDX file. Use **Examples** to switch between demos. You can also [download the original Chinese VSDX sample](examples/报销审批流程.vsdx).

[Download the two-page VSDX example](examples/审批与采购流程.vsdx). Switch between grouped approval steps and a purchasing swimlane diagram using the tabs at the bottom.

![The English OwlOffice Flow editor with a three-lane purchasing workflow, shape library, and properties panel.](docs/screenshots/flow-editor-en.png)

## Features

| Feature | What you can do |
| --- | --- |
| Shape library | Search in English or Chinese for flowchart symbols, block arrows, basic shapes and 12 system architecture symbols. Edit table cells, rows, columns, and horizontal or vertical swimlanes. |
| Diagram symbols | The UML palette has 13 entries, including classes with separately editable names, attributes and methods. BPMN has 18 entries covering events, tasks and gateways. Network topology has 14 entries including routers, switches and wireless access points. Some entries are shared across palettes. |
| Nested containers | Drag a container from the compound shapes palette. Place shapes or another container fully below its header and inside its border. Moving the frame moves editable contents. Drag a shape out to detach it. Copying includes internal connectors. Deleting just the frame leaves its contents in place. |
| Minimap | Press `M` to show the overview. Click outside the viewport rectangle to jump, drag it to pan, or use the wheel to zoom. |
| Find and replace | Search stored text on the current page, including cells, lane headings, class compartments and connector labels. Toggle case sensitivity and use `Enter` or `Shift + Enter` in the search box to navigate. Hidden layers are skipped. Locked matches are read-only. Undo a bulk replacement in one step. |
| Canvas and selection | Pan and zoom the canvas, snap to the grid, select multiple shapes, nudge them with arrow keys, and use undo or redo. Align, reorder, and lock shapes. |
| Drawing pages | Click **+** at the bottom to add a page. Double-click a tab or use the dropdown to rename, duplicate or delete the current page. Pages keep independent views and undo histories. Save writes all pages. Image export uses the current page or selection. |
| Layers | Press `L` to create, rename, hide or lock layers on the current page. Select shapes or a connector and choose **Move selection**. New and pasted objects go on the active layer. Removing a layer moves its exclusive objects to the first layer. |
| Rotation | Drag the circular handle above a shape, selection, group or swimlane. Hold `Shift` to snap to 15° increments or press `Esc` to cancel. Set or reset the angle in the inspector. Rotation commands are also in the Arrange context menu. |
| Swimlanes | Moving or rotating a swimlane carries editable shapes fully inside its body. Locked and hidden shapes stay put. Auto layout uses the lane’s local axes. |
| Line jumps | At crossings between ordinary orthogonal connectors, the upper line draws a small arc. Toggle **Line jumps** in the inspector. Manual bends stay in place. |
| Format painter | Select a shape or connector, click **Format painter**, then click a target of the same type. Hold `Shift` to keep painting or press `Esc` to stop. Connectors keep their routing mode, bends and label positions. |
| Auto layout | Choose **Top to bottom** or **Left to right** in the toolbar to arrange the flow. Click the blank canvas to set the level and branch gaps (12–600 px) before running layout. **Reduce line crossings** tries alternative branch orders between adjacent levels. Multi-select to limit the operation to those shapes. Groups move as units, locked shapes stay put, and lanes that lack space keep their layout. |
| Eight resize handles | Select a shape or group and drag a square at a corner or side midpoint. Shift-drag a corner to keep proportions. Hold Alt or Option to bypass grid snapping. Selection hides connection points. Press `C` to connect or `V` to return to selection. |
| Smart guides | Align edges and centers of shapes or groups while dragging. Purple measurements in pixels show equal gaps when centering a shape between two neighbours or extending a row or column. Hold `Alt` or `Option` to bypass grid and guide snapping. Press `Esc` to cancel the drag. Click the blank canvas to toggle alignment and equal spacing independently. |
| Multi-selection | Align two or more shapes from the inspector or the Arrange context menu. Distribute three or more horizontally or vertically. Turn off Equal gaps to space centers evenly. Apply text, fill, and border changes from the toolbar. Locked shapes keep their styles and positions. |
| Image export | Click **Export** to preview the diagram or selection as PNG or SVG with a transparent or white background. Selections include connectors between selected shapes. PNG supports 1×, 2× and 4× up to 4096 px on the longest side. Right-click to copy the selection as an image. |
| Quick creation | Hover over a shape with the Select tool and click a directional arrow to add a connected process. The new process skips occupied positions. Undo removes the shape and its connector together. |
| Nested groups | Select unlocked shapes and choose Group in the inspector or context menu. Group existing groups with other shapes. Ungroup removes one outer level at a time. Inner groups can still move and resize together. Double-click a member to edit text. Copies retain nesting and internal connectors and can be edited independently. |
| Obstacle avoidance | Automatic orthogonal connectors try to route around shapes, excluding swimlanes and backgrounds. Toggle **Avoid shapes** in connector properties. Manual bends take precedence until automatic routing is restored. |
| Endpoint binding | Press `C` to connect. Drag to the body of a shape for a floating end or to one of eight default ports or a custom port to pin it. Join two different ports on one shape to make a loop. Change either binding in the inspector. |
| Free lines | Start or finish in empty space. Drag either endpoint to attach or detach it. Drag the line itself to move it when both ends are free. |
| Bends and labels | Double-click a segment or choose **Add bend** from its context menu. Drag a square to move a bend or right-click it to remove it. Straight lines become polylines. Switch curves to polylines first. Blue dots adjust orthogonal segments. Drag each label separately or reset positions in **Text**. |
| Insert a step | Drop a shape onto a highlighted connector or right-click and choose **Insert process**. Both parts inherit the style and layer and keep manual bends outside the inserted shape. Flow looks for space beside short segments. Hold `Alt` while dropping to skip splitting. |
| Connector styles | Choose orthogonal, straight, curved, or polyline routing. Adjust stroke, width, arrows, corner radius, and start, middle, or end labels. |
| Text and colors | Choose from 45 font options, change font size and alignment, and apply bold, italic, or underline. Use theme, standard, or custom colors and an optional high-contrast filter. |
| Files and reuse | Open and save VSDX files, copy shapes or styles, reuse shapes from the scratchpad, add links and data fields, or copy the diagram as an image. |
| English and Chinese | Switch from the toolbar without losing the current drawing, text, or undo history. New shapes and newly opened examples use the active language for their default text. |

[Download the three-layer VSDX example](examples/订单与库存同步.vsdx). Press `L` and hide the first layer to see the four line jumps disappear from the inventory and shipping connectors.

![Line jumps at four crossings and the selected connector’s settings in the Chinese interface](docs/screenshots/flow-jumps.png)

[Download the rotated swimlane example](examples/旋转泳道.vsdx). Select the lane title and click **Reset** to bring the lane and its contents back to horizontal.

![A purchasing swimlane rotated by 15 degrees, with the rotation handle and inspector controls visible](docs/screenshots/flow-rotation.png)

![E-commerce architecture with twelve vector symbols and spacing controls](docs/screenshots/flow-architecture-en.png)

![Campus network topology with nested containers, the network palette and the minimap](docs/screenshots/flow-network-en.png)

UML and BPMN symbols are editable vector drawings. UML model validation and BPMN XML exchange are currently unsupported. Flow infers container membership from positions when it reopens a VSDX file. It does not write native Visio container membership records.

## How it works

1. **Diagram model and SVG rendering.** The model stores shape geometry, text, styles, connector endpoints, and user-edited bends. The renderer builds SVG paths and text from the model. Hovering updates the previous and current nodes and their controls while reusing other shapes and connectors. On drawings with at least 150 shapes and connectors in total, dragging updates the moved shapes and attached connectors. Releasing the pointer recomputes obstacle avoidance and line jumps across the drawing. Table and swimlane layouts compute their regions from the row, column, or lane count.
2. **Canvas interaction.** The SVG `viewBox` controls pan and zoom. Pointer coordinates are mapped into diagram coordinates for dragging, box selection, and anchor hit testing. Undo and redo restore model snapshots.
3. **Connector routing.** A floating endpoint chooses the side midpoint nearest the adjacent manual bend or the opposite end. Attached endpoints follow moving shapes. Free endpoints stay in place. Adjusted bends are stored for later editing.
4. **Visio VSDX import and export.** JSZip opens the VSDX archive in the browser. OwlOffice Flow parses the page XML and relationships, converts them to its diagram model, and writes the supported content back into VSDX. User-defined cells preserve OwlOffice Flow-specific editing information where needed.

Automatic routing considers rectangular bounds, distance, and bend count. Overlaps, narrow gaps, or search limits can leave the original route in place.

Flow converts nested positions, rotations and horizontal or vertical reflections into canvas coordinates while tracking group membership at every level. Saving rebuilds native VSDX groups with member positions relative to each parent. Flow supports up to 64 levels and reads the earlier `FlowGroup` field. It simplifies groups with only one usable shape.

A selection rotates around the center of its frame. The member with the lowest ID supplies the reference angle. Reset preserves the differences between member angles. Manual bends rotate with a selection when both endpoints are inside it. Orthogonal connectors still draw horizontal and vertical segments. External connections keep their manual bends.

Flow reads and writes VSDX layers and rotations using `Layer`, `LayerMember` and `Angle`. Saving a VSDX keeps hidden layers. PNG and SVG exports include visible objects only. Other editors may render line jumps differently.

VSDX files store coordinates for free ends and connections for attached ends. Flow writes floating ends at their current ports and uses extra fields to restore floating behavior and label offsets. Other editors may keep the ports fixed.

The current version edits **single-page and multi-page VSDX files up to 20 MB**. Complex masters and embedded objects have limited support. Group transforms are applied to members, so original formulas and group-level properties may change. If a page cannot be read, the current drawing remains open. Page deletion requires confirmation and cannot be undone.

## Quick start

1. Open a demo or click **New**, then click or drag a shape from the library.
2. Double-click a shape to edit its text. Choose **Connector** and drag from one shape’s anchor to another.
3. Set styles in the toolbar or properties panel. Click **Save** to download the `.vsdx` file.

| Action | Shortcut |
| --- | --- |
| Select multiple shapes | `Shift` + click, or `Ctrl/⌘` + drag on empty canvas |
| Nudge the selection | Arrow keys for 1 px, `Shift` + arrow keys for 10 px |
| Add a connected process in a direction | Select a shape and press `Alt/Option + arrow key` |
| Keyboard shortcuts / Layers | `?` / `L` |
| Find and replace / Close | `Ctrl / ⌘ + F` / `Esc` |
| Toggle minimap | `M` |
| Snap rotation / Cancel rotation | Hold `Shift` / press `Esc` while dragging the circular handle |
| Rotate 90° clockwise / counterclockwise | `R` / `Shift + R` |
| Copy / paste style | `Ctrl/⌘ + Shift + C / V`. Use Alt/Option instead of Shift if the browser reserves these keys. |
| Cut shapes / Fit drawing | `Ctrl/⌘ + X` / `Ctrl/⌘ + 0` |
| Group or ungroup | `Ctrl/⌘ + G` or `Ctrl/⌘ + Shift + G` |
| Duplicate | `Ctrl/⌘ + D` |
| Bold, italic, underline | `Ctrl/⌘ + B`, `Ctrl/⌘ + I`, `Ctrl/⌘ + U` |
| Edit selected text | `F2` or `Enter` |
| Undo or redo | `Ctrl/⌘ + Z` or `Ctrl/⌘ + Shift + Z` |
| Save VSDX | `Ctrl/⌘ + S` |

## Run with npm

With Node.js 20 or later, launch the editor from npm.

```bash
npx owloffice-flow
```

Open the URL printed in the terminal. The default is `http://127.0.0.1:4173/`. Use `npx owloffice-flow --port 4180` to choose a port or `--help` to see the options.

## Run from source

OwlOffice Flow uses TypeScript, SVG, Vite, and JSZip. The deployment workflow uses Node.js 24.

```bash
npm ci
npm test
npm run dev
```

Run `npm run build` to generate `dist/`. Pushes to `main` deploy the editor to GitHub Pages.

## License

OwlOffice Flow is available under the [MIT License](LICENSE).
