# OwlOffice Flow — Online Visio VSDX Flowchart Editor

[简体中文](README.md) · [Open OwlOffice Flow in English](https://jenson-zhang-linghao.github.io/OwlOffice-flow/en/)

OwlOffice Flow is an open-source browser editor for flowcharts and swimlane diagrams. It opens, edits, and saves Microsoft Visio `.vsdx` files locally in your browser. Add shapes from the left panel, draw on the SVG canvas, and adjust text, colors, and connector properties from the toolbar or inspector.

## Online demos

- [Expense Approval](https://jenson-zhang-linghao.github.io/OwlOffice-flow/en/?demo=expense) shows decision branches, elbow connectors, and a revision loop.
- [Cross-team Purchasing](https://jenson-zhang-linghao.github.io/OwlOffice-flow/en/?demo=purchase) shows editable swimlanes and connections between departments.

Edit either demo and click **Save** to download a VSDX file. Use **Examples** to switch between demos. You can also [download the original Chinese VSDX sample](examples/报销审批流程.vsdx).

![The English OwlOffice Flow editor with a three-lane purchasing workflow, shape library, and properties panel.](docs/screenshots/flow-editor-en.png)

## Features

| Feature | What you can do |
| --- | --- |
| Shape library | Search for and insert standard flowchart symbols, block arrows, and basic shapes. Edit table cells, rows, columns, and horizontal or vertical swimlanes. |
| Canvas and selection | Pan and zoom the canvas, snap to the grid, select multiple shapes, nudge them with arrow keys, and use undo or redo. Align, reorder, and lock shapes. |
| Anchors and routing | Start from one of eight default anchors or add your own. Reconnect endpoints, move orthogonal segments, and drag bends on orthogonal or polyline routes. |
| Connector styles | Choose orthogonal, straight, curved, or polyline routing. Adjust stroke, width, arrows, corner radius, and start, middle, or end labels. |
| Text and colors | Choose from 45 font options, change font size and alignment, and apply bold, italic, or underline. Use theme, standard, or custom colors and an optional high-contrast filter. |
| Files and reuse | Open and save VSDX files, copy shapes or styles, reuse shapes from the scratchpad, add links and data fields, or copy the diagram as an image. |
| English and Chinese | Switch from the toolbar without losing the current drawing, text, or undo history. New shapes and newly opened examples use the active language for their default text. |

## How it works

1. **Diagram model and SVG rendering.** The model stores shape geometry, text, styles, connector endpoints, and user-edited bends. The renderer builds SVG paths and text from the model. Table and swimlane layouts compute their regions from the row, column, or lane count.
2. **Canvas interaction.** The SVG `viewBox` controls pan and zoom. Pointer coordinates are mapped into diagram coordinates for dragging, box selection, and anchor hit testing. Undo and redo restore model snapshots.
3. **Connector routing.** Routes use the positions and directions of the attached anchors. Moving a shape updates the connector endpoints. Adjusted bends are stored for later editing.
4. **Visio VSDX import and export.** JSZip opens the VSDX archive in the browser. OwlOffice Flow parses the page XML and relationships, converts them to its diagram model, and writes the supported content back into VSDX. User-defined cells preserve OwlOffice Flow-specific editing information where needed.

The current version edits **single-page VSDX files up to 20 MB**. Connector endpoints must attach to shapes. Import support is limited for groups from other editors, embedded objects, and rotated or flipped shapes.

## Quick start

1. Open a demo or click **New**, then click or drag a shape from the library.
2. Double-click a shape to edit its text. Choose **Connector** and drag from one shape’s anchor to another.
3. Set styles in the toolbar or properties panel. Click **Save** to download the `.vsdx` file.

| Action | Shortcut |
| --- | --- |
| Select multiple shapes | `Shift` + click, or `Ctrl/⌘` + drag on empty canvas |
| Nudge the selection | Arrow keys for 1 px, `Shift` + arrow keys for 10 px |
| Edit selected text | `F2` or `Enter` |
| Undo or redo | `Ctrl/⌘ + Z` or `Ctrl/⌘ + Shift + Z` |
| Save VSDX | `Ctrl/⌘ + S` |

## Run with npm

With Node.js 20 or later, build and launch the editor from the repository directory.

```bash
npm ci
npm run build -- --base=./
node bin/owloffice-flow.mjs
```

Open the URL printed in the terminal. The default is `http://127.0.0.1:4173/`. Use `node bin/owloffice-flow.mjs --port 4180` to choose a port or `--help` to see the options.

## Run from source

OwlOffice Flow uses TypeScript, SVG, Vite, and JSZip. The deployment workflow uses Node.js 24.

```bash
npm ci
npm run dev
```

Run `npm run build` to generate `dist/`. Pushes to `main` deploy the editor to GitHub Pages.

## License

OwlOffice Flow is available under the [MIT License](LICENSE).
