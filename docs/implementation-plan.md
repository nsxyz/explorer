# nsxyz/explorer implementation guide

Start with the [main README](../README.md) to learn nsxyzdsl. The [authoring guide](authoring-guide.md) explains syntax and controls; the [language specification](../SPECIFICATION.md) defines exact rendering rules.

## From source text to a scene

```text
Local draft or selected-network history
  → parse declarations and report diagnostics
  → resolve namespaces, references, inheritance and layout
  → construct a spatial document with transforms and bounds
  → render primitives, models, content and dynamics
```

1. **Read.** The native shell edits drafts and requests outgoing transactions from the selected history provider through a read-only adapter. Save as exports a plain-text .nsxyz copy.
2. **Parse.** The nsxyzdsl parser reads quoted path/property pairs. The parser resolves the three axis segments from the path or a namespace’s `xyz` assignment before classifying defaults and instances. Other property parsers describe materials, geometry, transforms and behavior. Diagnostics retain source locations.
3. **Resolve.** Namespace declarations supply defaults without rendering. `ref` resolves earlier declarations; concrete ancestors define child frames. Layout resolution expands fills, repetition, enclosure panels and grid cells within generation limits.
4. **Build.** The document builder produces spatial nodes, world transforms, bounds and constructive solid geometry (CSG) expressions. Repeated declarations of the same named object merge explicit properties. Later values and coordinates take precedence. See [composition rules](../SPECIFICATION.md#additive-properties-on-named-declarations).
5. **Render.** React Three Fiber and Three.js render the document. Models load independently, primitive geometry appears without waiting for them, and the workspace edits the same source used by the renderer.

## Coordinates and transforms

Paths use an edge-based box. The three axis segments are X/Y/Z in `+offset+size` form. Bare integers mean metres; `d`, `c`, and `m` suffixes represent decimetres, centimetres, and millimetres. For an unrotated world-space box:

```text
center = [x + width/2, y + height/2, z + depth/2]
size   = [width, height, depth]
```

```nsxyzdsl
"Block/+2d+4d/+0d+2d/+2d+1d":"geometry: box; color: orange; rotation: 0,45,0"
```

The source expresses rotation in degrees; the model converts to radians for rendering. Children use their concrete parent's local frame, with enclosure interiors and surface/cell attachments applying their specified coordinate policies. The [authoring guide](authoring-guide.md#spatial-declaration-example) explains declaration order and reference behavior; the [specification](../SPECIFICATION.md) is authoritative for detailed layout semantics.

## Source map

| Location | Responsibility |
| --- | --- |
| [src/desktop/main.tsx](../src/desktop/main.tsx) | Native shell, draft export, session state and platform adapters |
| [src/viewer/App.tsx](../src/viewer/App.tsx) | Scene workspace, editing, and transaction composition |
| [src/viewer/nsxyzdsl/](../src/viewer/nsxyzdsl/) | Language parsing, validation and layout resolution |
| [src/viewer/model/](../src/viewer/model/) | Spatial documents, transforms, bounds and composition |
| [src/viewer/scene/](../src/viewer/scene/) | Geometry, cameras, lighting, selection and model display |
| [src/viewer/ui/](../src/viewer/ui/) | Source editor, object tree, inspectors and panels |
| [src/viewer/physics/](../src/viewer/physics/) | Rigid-body state and runtime behavior |
| [src/viewer/performance/](../src/viewer/performance/) | Asset loading, visibility, fidelity and resource budgets |
| [src/viewer/messages.ts](../src/viewer/messages.ts) | English interface messages |
| [desktop/main.cjs](../desktop/main.cjs) and [preload.cjs](../desktop/preload.cjs) | Electron window, source export and restricted IPC bridge |
| [desktop/chains/](../desktop/chains/) | Read-only adapters, history providers and record assembly |

## Local authoring and transaction history

Local documents use the full rendering language. The [blockchain adapters](blockchains.md) interpret each network’s recipient and memo format. The [toolbar](../src/desktop/NetworkControls.tsx) loads read-only history and passes the [mapped scene](../src/desktop/networkSource.ts) to the viewer. The editor keeps the primary declarations separate from tenant contributions.

## Native boundaries and verification

Remote GLBs and textures use the native transport; URL content cards load pages only when requested and can open links in the system browser.

Use [development instructions](development.md) for build and test commands and the [performance guide](performance/README.md) for asset policies. Keep user-facing examples runnable locally before introducing optional remote data or asset dependencies.
