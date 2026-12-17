# Developing nsxyz/explorer

Start with the [main README](../README.md) for nsxyzdsl authoring. The native app owns its renderer in `src/viewer/`; chain integration lives in `desktop/chains/` behind `desktop/chain-service.cjs`. The [project vision](project-vision.md) defines the project's aim.

## Build and run

Use Node.js 24. Run these commands from the repository root. Close the development window after trying `npm start` before continuing.

```sh
npm ci
npm audit
npm test
npm run test:services
npm run test:chains
npm run build
npm start
npm run test:parity
npm run test:decoders
npm run package
npm run test:package
```

The smoke test launches the packaged application for the host OS and CPU. On headless Linux use `xvfb-run -a npm run test:package`.

### Local packages

Run `npm run package` for the host platform. After building the renderer, `node desktop/package.cjs linux x64` creates a Linux x64 package in `desktop-output/`. The other target names are `win32 x64`, `darwin x64` and `darwin arm64`. Build macOS bundles on a Mac. Run one packaging command at a time because they share a staging folder. Local packaging never creates a tag or publishes a release.

### Publishing a preview

Pushing a new tag such as `v0.1.0-preview.1` triggers [Desktop preview](../.github/workflows/preview.yml). Update [release notes](release-notes.md) before tagging. The workflow packages and smoke-tests on Apple silicon, Intel Mac, Windows x64 and Linux x64. After all four jobs succeed, it publishes a GitHub prerelease with archives and SHA-256 checksums. These checks do not establish signing, notarization or compatibility with every system.

### Checking the demo without payment

Run `npx vitest run --config vite.desktop.config.ts src/desktop/liveExamples.test.ts` after installation. This checks the published destinations against sample records and verifies the resulting box. It makes no mainnet query.

Before describing a demo as live, identify a confirmed matching transaction, check the actual sender against the [network rules](blockchains.md#try-a-live-box-on-bitcoin-or-ethereum), then look up that sender in the viewer with dates cleared. Compare the decoded box in **Workspace → Objects** with the offline result. Record the network, provider, block, transaction ID and viewer commit privately. Publish identifying examples only with permission. An explorer balance alone cannot verify rendering.

The Electron app bundles registered [blockchain adapters](blockchains.md) and their JavaScript imports. Offline authoring needs no connection. Open **Remote scene** to access history providers. Bitcoin Core is optional.

## Optional decentralised backend

The [adapter guide](blockchains.md) covers Bitcoin and Ethereum history providers, sender lookup, recipient encoding, memo retrieval, network selection and tenant composition. The viewer reads confirmed transactions. Draft editing stays in memory. Save as exports the source as plain text.

## Scene language

The [nsxyzdsl specification](../SPECIFICATION.md) defines syntax, rendering and composition.

## Renderer build and tests

The Electron tests run against the built renderer with temporary files and controlled history responses. Vite builds the renderer, workers and assets and powers Vitest. The installed application runs without Vite or a development server.
