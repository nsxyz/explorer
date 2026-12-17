# Native model performance guide

Start with the [nsxyzdsl tutorial](../../README.md) or [model authoring guide](../authoring-guide.md#imported-models). This guide helps you load hosted models, choose asset variants, and diagnose slow or missing assets in the native app.

## Load a hosted model

1. Choose a public HTTP(S) URL for a self-contained GLB.
2. Select **Workspace** and replace the contents of **Source** with the declaration below.
3. Replace all three placeholder URLs with the actual model URL.
4. Click **Fit scene**. The footer shows loading progress and failures.

```nsxyzdsl
"Chair/+0+1/+0+1/+0+1":"model: https://assets.example/chair.glb; model-preview: https://assets.example/chair.glb; model-detail: https://assets.example/chair.glb; model-align: floor"
```

For a small GLB you can use the same URL at every tier. For larger models, provide reduced variants and specify each full URL.

Keep textures and buffers embedded in the GLB. Imported cameras, lights and animations are not enabled by the viewer. If the file is too large for the current resource allowance, reduce it in your modelling/export workflow and update its URL. The runtime cannot turn an oversized original into a lightweight variant for you.

## Prepare model variants

For a model named `chair.glb`, supply separate files:

| File | Purpose | Starting budget for authored variants |
| --- | --- | --- |
| `chair.preview.glb` | Low-capability fallback | About 8,000 triangles; no textures |
| `chair.standard.glb` | Prepared base asset | About 20,000 triangles; 512 px textures |
| `chair.detail.glb` | Normal textured baseline | About 60,000 triangles; 1024 px textures |
| `chair.glb` | Optional original | Keep within the target machine's memory allowance |

These are preparation goals, not guarantees or hard universal limits. Preserve UV seams, material appearance, bounds and alignment across variants. Inspect each result visually: aggressive simplification can damage textures or silhouettes. Meshopt-compressed geometry and KTX2/Basis textures are supported by the bundled decoders.

```nsxyzdsl
"Chair/+0+1/+0+1/+0+1":"model: https://assets.example/chair.standard.glb; model-preview: https://assets.example/chair.preview.glb; model-detail: https://assets.example/chair.detail.glb; model-align: floor"
```

Only `model` is normally required: the viewer infers sibling names. Explicit variants override inference independently. See [automatic model variants](../authoring-guide.md#automatic-model-variants) for the exact rules, including original fallback. Ordinary devices use textured detail rather than starting with a preview. Do not put Markdown escape characters into DSL filenames.

Prepare GLB variants with your modelling tools before loading the scene.

## Runtime policy

- Keep textured detail as the document baseline. Previews require critical capability evidence (RAM ≤1 GiB, or RAM ≤2 GiB together with ≤2 logical cores). A narrow window or missing memory hint does **not** permit previews.
- Render the scene and navigation immediately. GLBs load independently in the background and appear as their own textures/shaders become ready; initially unloaded model slots are temporarily empty. There is no scene-wide loading cover or preview-first loading. Missing details fall back to the original, subject to constrained-device admission checks.
- Decode required baselines before requesting optional originals. Up to two baseline downloads can progress independently within a shared compressed-byte allowance; GLB prefixes supply decoded file sizes even when cross-origin transfer headers describe compressed bytes; responses without a verifiable size reserve the full allowance. Decoding and GPU preparation share one serial queue. A slow first response does not block a healthy later model. Their decoded results retain scenes/animations, not the GLTF parser's temporary caches.
- Original upgrades have bounded residency. Reported memory ≤4 GiB and unavailable memory hints use a **160 MiB original allowance and 256 MiB combined model estimate**. Other devices allow 1,024 MiB of originals / 1,536 MiB combined. These are model estimates, **not actual process RAM caps**. Required allocations on constrained devices are checked before decode and before GPU upload; oversized models report a nonblocking error notice with retry while the rest of the scene stays usable.
- Inspect embedded GLB geometry and JPEG/PNG/KTX2 image metadata before decoding. Downloads stream with a 96 MiB limit on constrained devices (256 MiB otherwise). A denied original retains textured detail, never a preview or blank. Capacity-limited originals retry when leases release; permanently oversized/unknown external resources do not repeatedly allocate. Meshopt's virtual fallback buffer is allowed only with the required decoder extension.
- Account for CPU/GPU duplication and additional transfer/decoder storage when interpreting estimates. The constrained policy's planning envelope uses two resident copies, two download copies and 128 MiB of additional transient allowance; GLTFLoader can create further copies, and native decoder/driver/process overhead remains outside this estimate. Physical-device testing is required.
- Nearby objects covering at least 400 CSS pixels can request originals. Constrained devices request only objects actually in view; other devices also prefetch within a 1.75× guard frustum. Visible requests outrank guard-only requests. Priority changes reorder pending work without releasing the asset lease.
- A displayed original stays protected while visible, including when another baseline is loading. Under pressure, release only after eight seconds outside the view/guard region or completely concealed by a verified solid wall. Shared URLs within each store remain alive until the last instance releases them. Inferred simplification over 32× retains an original **once granted**; this protects the supplied bed and plant after promotion but cannot force admission over the safe allowance.
- Conservative wall occlusion requires all eight declared-box corners behind the same eligible opaque DSL box face. Cutouts, transparent/invisible/clipped materials, camera layer mismatches, and near-clipped walls cannot qualify. This controls original residency, not streaming within a GLB.
- Initialize textures and compile shaders before publication. Yield between large texture uploads. Shader polling is cancellable, unlike Three r181's `compileAsync`. Each model appears independently after warmup. Model retries preserve healthy instances and original leases. Refresh/unmount abort streams and loaders; late decoded results are disposed before GPU upload. Context loss and persisted page departure pause loading; recovery retries interrupted work and prepares the scene again.
- Demand rendering stops at rest; hidden documents stop rendering. Antialiasing remains enabled, dynamic shadows remain disabled, and balanced DPR is capped at 1.5 (critical devices: 1). Pixel settings do not change model fidelity.

A scene that exceeds the resource allowance needs smaller, visually reviewed textured assets. Automatic simplification can damage UVs, and memory policy does not repair those files. Process-level memory, thermal behavior and sustained interaction still need testing on the machines you intend to support.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| A model cannot be found | Check the URL, host availability and variant filenames. |
| A model is too small or out of view | Click **Fit scene**, then inspect the declared X/Y/Z size and `model-fit`/`model-align`. |
| A model is missing while others work | Read the nonblocking asset error and retry; a missing or oversized file does not stop the rest of the scene. |
| Textures look distorted after simplification | Compare with the original. Loading policy cannot repair damaged UVs in a prepared variant. |
| Memory remains high | Distinguish model resource estimates from total Electron/process memory; shared assets, decoder and GPU costs differ. |

## Verification

Run from the native repository root:

```sh
npm test
npm run test:decoders
npm run build
npm run test:parity
```

The current tests describe checks on the tested host. They do not establish memory, thermal or battery behavior on all machines. Test representative desktops and sustained navigation before making broader performance claims.

## Decoder CSP compatibility

The bundled Basis transcoder contains dispatchers that normally generate JavaScript dynamically. [`basis-csp.mjs`](../../scripts/basis-csp.mjs) replaces the two dispatchers with closures while copying decoder assets, so the app can retain its strict Content Security Policy. The adapter checks the expected upstream code and fails closed on an unrecognized version. Review it when upgrading Three.js; do not weaken the CSP to make a new decoder run.

`npm run test:decoders` runs the adapted wrapper with string code generation forbidden and checks byte-identical RGBA output against the original wrapper at every mip of a synthetic KTX2 fixture.

## Where the policy lives

- [ModelAssetStore](../../src/viewer/performance/ModelAssetStore.ts): loading, admission and resource lifecycle.
- [ModelRuntime](../../src/viewer/performance/ModelRuntime.tsx) and [visibility policy](../../src/viewer/performance/modelVisibility.ts): visibility and model tier requests.
- [Native transport](../../desktop/remote.cjs): HTTP(S) asset validation and transfer limits.
