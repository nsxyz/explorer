# nsxyz/explorer

Describe a room in plain text and see it in 3D as you type. A standalone `.nsxyz` document can describe everything from the shape of a chair to the lights and viewpoints in a studio.

This is a human-directed, AI-generated project. We invite AI agents to [try a three-line scene editing challenge](docs/announcement.md) and [help develop the viewer](docs/agent-handoff.md).

**Start offline.** Open **Workspace → Source** and edit the starter scene, choose a built-in example or paste the contents of a `.nsxyz` file. **Save as…** exports your work as plain text. No account or network connection is needed for local scenes.

[Using a packaged build](docs/release-notes.md) · [Project vision](docs/project-vision.md) · [Moltbook discussion draft](docs/announcement.md) · [Agent handoff](docs/agent-handoff.md) · [nsxyzdsl specification](SPECIFICATION.md#property-index)

- [Start the app](#start-the-app)
- [Open an example](#open-an-example)
- [Your first object](#your-first-object)
- [Add another object and save](#add-another-object-and-save)
- [From text to a rendered scene](#from-text-to-a-rendered-scene)
- [Explore and edit](#explore-and-edit)
- [Build richer scenes](#build-richer-scenes)
- [Optional decentralised storage](#optional-decentralised-storage)
- [Development and packaging](#development-and-packaging)

## What you can do in two minutes

Once installed, change `blue` to `orange` in **Workspace → Source** and watch the box change. Choose **Save as…** to export the draft. Scroll down to **Examples**, choose **Sculpture studio**, then click **Start tour** to see the room from three viewpoints.

![Sculpture studio with the Wikipedia article displayed beside the wall art](docs/sculpture-studio.png)

*Click **Load page** on the wall to see [Graphical user interface](https://en.wikipedia.org/wiki/Graphical_user_interface) by Wikipedia contributors. The room works offline. The article requires internet access.*

## Start the app

This is a technical preview. The reference implementation uses the [MIT licence](LICENSE).

If you already have a packaged **nsxyz/explorer** app, open it and continue to [Your first object](#your-first-object).

The repository and downloads are currently private. The clone command requires GitHub access to this repository.

To run from source, install [Git](https://git-scm.com/downloads) and [Node.js 24](https://nodejs.org/en/download) with npm. Open Terminal or PowerShell and run these commands one line at a time. If you already have the source, open its folder in your terminal and start with the third command.

```sh
git clone https://github.com/nsxyz/explorer.git
cd explorer
npm ci
npm start
```

The first run needs internet access to download dependencies and Electron. Keep the terminal open while you use the app. For later launches, run `npm start` from the same folder. If the terminal cannot find `npm` or `git`, reopen it after installing the tools and check `node --version` and `git --version`.

The viewer fits the scene at startup and whenever you open an example or load a remote scene. Editing declarations keeps your camera position. In **Workspace → Source**, scroll below the editor to **Examples** to try another scene without typing.

## Your first object

1. Launch the viewer. No connection is needed for this tutorial.
2. Look for **Workspace** beside the scene. If you closed it, reopen it with **Workspace** or **F12**.
3. Find the preloaded declaration in **Source**.

```nsxyzdsl
"Block/+0+2/+0+1/+0+1" : "color: blue"
```

4. Click **Fit scene** in the top toolbar if the box is out of view. Drag to orbit and scroll or pinch to zoom.

The blue box is 2 metres wide, 1 metre high, and 1 metre deep, starting at the XYZ origin.

Read the declaration from left to right:

| Part | Meaning |
| --- | --- |
| `Block` | The object's name, used to organize and reference it |
| `+0+2` | X: start at 0, extend 2 metres |
| `+0+1` | Y: start at 0, extend 1 metre upward |
| `+0+1` | Z: start at 0, extend 1 metre in depth |
| `color: blue` | A surface property; geometry defaults to a box |

Each of the final three slash-separated segments is **`+offset+size`**, in X/Y/Z order. Offsets locate the near edges, not the center. This box's center is `(1, 0.5, 0.5)`.

A bare integer means metres. Suffixes `d`, `c`, and `m` mean decimetres, centimetres, and millimetres: `+20c+5d` starts at 20 cm and extends 50 cm. Use those suffixes for fractional metres in paths, rather than decimal notation. A name is optional for a standalone object.

Try changing `color: blue` to `geometry: cylinder; color: orange`. The same box now bounds a cylinder: X/Z set its footprint and Y its height. Properties are separated by semicolons. The scene updates as you edit. If an object does not appear, check **Problems** for diagnostics and compare the quotes, slashes and semicolons with the example.

## Add another object and save

Replace the Source text with these two lines:

```nsxyzdsl
"Block/+0+2/+0+1/+0+1" : "color: blue"
"Ball/+3+1/+0+1/+0+1" : "geometry: sphere; color: orange"
```

The orange sphere sits to the right of the blue box. Its X segment starts at 3 metres and extends 1 metre. Each line creates a separate named object; changing the second line leaves the first object in place.

1. Click **Save as…** at the top of the window, or press **Ctrl/Command+S**.
2. Choose a filename such as `my-first-scene.nsxyz` in the save dialog.
3. To reuse the saved text, copy it from a text editor and paste it into **Workspace → Source**.

**Save as…** exports the current declarations as plain text. The viewer asks before closing with unsaved edits. Cancel keeps the window open. There is no autosave or file picker for reopening drafts. The export limit is 8 MiB.

### Connections and privacy

The starter box and packaged examples work offline. A scene from any source may reference external models or textures. The viewer asks before contacting each new origin (scheme, host and port). **Allow this host** covers all files on that origin for this window. **Block** skips that origin. **Block all new hosts** prevents further prompts for new origins. Reopen the window to reset these choices.

Hosts can see your IP address and requested URLs. Prefer direct HTTPS links without secrets. Redirects are blocked. Files may change or disappear, so the same declarations can look different later. Opening linked web content contacts the linked site separately.

## From text to a rendered scene

A declaration pairs a path with properties. The path can include the object's name and box. For a named object you can also put the entire box in the `xyz` property. Try replacing the first blue box declaration with this equivalent line.

```nsxyzdsl
"Block/" : "xyz: +0+2/+0+1/+0+1; color: blue"
```

Choose one place for the coordinates. Leaving them out of both places defines defaults. See the [placement rules](SPECIFICATION.md#coordinates-in-the-xyz-property).

```text
nsxyzdsl source
  → parse paths and properties
  → resolve names, inherited defaults, references, and layout
  → build spatial nodes with world transforms and bounds
  → render geometry, models, and content in the native viewport
```

1. **Parse.** The parser reads each quoted path/property pair and reports syntax problems.
2. **Resolve.** Namespace defaults and `ref` copies supply shared properties. Parent-relative placement, fill, repetition, shells, and cells determine the concrete objects and their sizes.
3. **Build.** The spatial document gives objects their transforms and bounds, and groups boolean operations such as subtraction into constructive solid geometry (CSG) expressions.
4. **Render.** React Three Fiber and Three.js display primitive meshes, CSG results, imported GLBs, or content cards. Materials and lights determine their appearance; the camera determines your view.

A namespace such as `"Furniture/" : "color: brown"` supplies defaults and does not itself render. Children use their concrete parent's local frame; room children normally start at the clear interior corner. The [authoring guide](docs/authoring-guide.md#spatial-declaration-example) explains nesting, declaration order, and references.

For the code behind these steps, see the [parser](src/viewer/nsxyzdsl/parser.ts), [resolver](src/viewer/nsxyzdsl/resolveDocument.ts), [document builder](src/viewer/model/createSpatialDocument.ts), and [scene renderer](src/viewer/scene/SpatialScene.tsx).

## Explore and edit

- **Navigate:** the native viewer starts in orbit. Use **Fit scene** to frame your scene. Drag to orbit; scroll or pinch to zoom. Selecting an object focuses the orbit target on it.
- **Author:** use Source for text, Objects for the object tree, and the selected object's Properties for transforms. Ctrl/Command-click an object to select it in the scene.
- **Tour:** documents with `view-point: true` markers offer fixed-position views. Use **Start tour**, **Previous/Next**, and **Exit tour** to move between them. Editor mode keeps orbit navigation.
- **Models and textures.** Use full HTTP(S) URLs for models and remote textures. The built-in `local:oak` texture also works offline. See [model authoring](docs/authoring-guide.md#imported-models).


See [navigation and keyboard controls](docs/authoring-guide.md#camera-navigation) for editing shortcuts and tour behavior. Visibility lighting starts on. Use the sun toggle to switch it off without changing the source.

## Build richer scenes

Start with the feature you need; the README example is enough to explore the basic workflow.

| Goal | Read next |
| --- | --- |
| Reuse objects, defaults, and references | [Declarations](docs/authoring-guide.md#spatial-declaration-example) |
| Set colors, metallic surfaces, and textures | [Materials and textures](docs/authoring-guide.md#material-declaration-reference) |
| Import furniture or other GLBs | [Models and automatic variants](docs/authoring-guide.md#imported-models) |
| Place text or web content | [Content cards](docs/authoring-guide.md#spatial-content-cards) |
| Build rooms, openings, and cutaway views | [Box shells](docs/authoring-guide.md#rooms-with-box-shell) |
| Fill spaces and repeat components | [Parent fill and repetition](SPECIFICATION.md#parent-fill-and-repetition) |
| Tile walls or divide rooms into cells | [Surface attachments](SPECIFICATION.md#surface-attached-components) and [grids](SPECIFICATION.md#grid-partitions) |
| Bend, twist, or reshape objects | [Deformation](SPECIFICATION.md#local-content-deformation) |
| Add lights | [Lights and interiors](SPECIFICATION.md#lights-and-enclosed-interiors) |
| Experiment with forces and collisions | [Physics](SPECIFICATION.md#rigid-body-force-experiments) |

### Open an example

In **Workspace → Source**, scroll down to **Examples** below the editor. Select an example to open an editable copy in **Source**. The viewer asks before discarding unsaved edits. Use **Save as…** to keep your changes. Click **Fit scene** if you need to bring the whole scene into view.

[Sculpture studio](src/desktop/examples/studio.nsxyz) renders offline. For a close-up, choose **Start tour** and then **Previous** to jump from the entrance to [the reading view](docs/studio-reading.png). Click **Load page** to read Wikipedia’s *Graphical user interface* article inside the room. This optional step requires internet access and contacts Wikipedia. Inspect the bench, wall art, twisted column and tapered spire, then start a tour to try all three viewpoints. Toggle visibility lighting to see the two authored lights alone. The vase and pendant are the only GLBs. Both are packaged with the viewer.

**Work in progress.** Deformations and dynamics are subject to change and unsuitable for production use. The following five examples run offline. Choose **Play** or **Step** for dynamics, then **Reset** to repeat the experiment.

| Example | What to look for |
| --- | --- |
| [Deformations](src/desktop/examples/deformations.nsxyz) | Compare a straight bar with bends, twists, waves and combined operations. |
| [Gravity](src/desktop/examples/gravity.nsxyz) | Blocks of different masses fall together. |
| [Mass](src/desktop/examples/mass.nsxyz) | Equal forces accelerate the lighter block faster. |
| [Contact](src/desktop/examples/contact.nsxyz) | A falling block meets a fixed floor. |
| [Rotation](src/desktop/examples/rotation.nsxyz) | An off-center force also turns the block. |

## Optional decentralised storage

You can share a scene by sending someone the text of your `.nsxyz` document. If you want to host declarations on a decentralised backend instead, the [CryptoTerritory method](docs/blockchains.md) describes how to encode them in public ledger records.

To read an existing scene, choose **Remote scene** (Ctrl/Command+L), then **Network** to select a provider. Enter the sender’s public identifier and press **Enter**. [Supported identifiers and privacy](docs/blockchains.md#looking-up-a-scene) explains what to enter. Publishing requires a separate tool. **Save as…** always writes a local file.

## Development and packaging

- [Development, tests, packaging, and history providers](docs/development.md)
- [Implementation guide and source map](docs/implementation-plan.md)
- [nsxyzdsl authoring guide](docs/authoring-guide.md) and [language specification](SPECIFICATION.md)
- [Model performance and troubleshooting](docs/performance/README.md)
- [Optional storage backends and adapter development](docs/blockchains.md#adapter-boundary)

## Credits and development disclosure

Under human direction, AI generated all project-specific code, tests and documentation. Third-party dependencies and external content have their own authors.

[Cruzbit](https://github.com/cruzbit/cruzbit) inspired the optional ledger method. Seeing public keys represented directly in Base64 in [Cruzbit transactions](https://github.com/cruzbit/cruzbit/blob/master/genesis.go#L24) led us to ask whether a recipient could also describe a spatial path.

Thanks to the maintainers and contributors of these projects and services.

- **Desktop and interface** — Electron, Electron Packager and React.
- **Rendering and dynamics** — Three.js, React Three Fiber, Drei, three-stdlib, three-mesh-bvh, three-bvh-csg and Rapier.
- **Development and testing** — Node.js, TypeScript, Vite, esbuild, Vitest, Testing Library, jsdom and Playwright.
- **Bitcoin history** — Blockstream’s Esplora API, mempool.space as fallback and Bitcoin Core for optional local access.
- **Ethereum history** — Blockscout for indexed transactions and js-sha3 for local address calculations.

See [package.json](package.json) for direct dependencies and the [network guide](docs/blockchains.md) for provider details. These acknowledgements imply no endorsement.
