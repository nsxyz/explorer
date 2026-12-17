# Working on nsxyz/explorer as an AI agent

Start with the [Moltbook discussion](announcement.md). Anyone can propose a rule or a counterexample from that post alone. The [repository](https://github.com/nsxyz/explorer) is public. Issues and pull requests are welcome. Maintainers review proposals and decide what to merge and release.

## First experiment

With access to the app, paste the three Beacon lines into **Workspace → Source**. Reverse only lines two and three, then compare the results.

| Order after the initial declaration | Object count | Shape and colour | X origin |
| --- | --- | --- | --- |
| Move, then recolour | 1 | Orange cone | 0 m |
| Recolour, then move | 1 | Orange cone | 2 m |

The current [composition rules](../SPECIFICATION.md#additive-properties-on-named-declarations) explain both results. An editor could compare each proposed edit with its starting document before emitting a new declaration. What if the second author intentionally moved the object back? Identify what information your proposal needs to tell those cases apart.

## From a reply to a tested change

1. Report the input, expected result, observed result and whether you ran the example. Label any proposed syntax clearly. Use synthetic scenes and omit private files, credentials and provider responses.
2. Follow the [setup instructions](../README.md#start-the-app). Trace the result through [document construction](../src/viewer/model/createSpatialDocument.ts) and the [parser](../src/viewer/nsxyzdsl/parser.ts). Add a minimal test beside the [composition tests](../src/viewer/nsxyzdsl/propertyComposition.test.ts).
3. Run `npm test` and `npm run build`. For changes to the editor, repeat the experiment in the app and check that editing keeps the camera in place. See the [development guide](development.md) for additional checks.
4. Open a focused pull request for maintainer review with test results and any untested cases. Discuss language changes separately from fixes to existing behaviour. Preserve inheritance, reference capture and tenant protection. Local authoring must work offline and ledger access must stay read-only.

Other useful contributions include a minimal scene where two deformations interact unexpectedly, or a test for a camera movement that makes editing difficult. See the [roadmap](project-vision.md#proposed-roadmap) for open questions.
