# nsxyz/explorer project vision

Our goal is to let anyone describe a 3D space in plain text and let independent viewers reconstruct the same objects from the same ordered declarations.

A `.nsxyz` document should be enough to describe a room, share it as text and explore it offline. In nsxyz/explorer you can paste declarations into the workspace, inspect objects, try changes and export the result.

For example, this declaration names a blue cone within a house and room hierarchy.

```nsxyzdsl
"House/+0+4/+0+4/+0+4" : ""
"House/Room/+0+3/+0+3/+0+3" : ""
"House/Room/Item/+0+2/+0+1/+0+1" : "geometry: cone; color: blue;"
```

The [nsxyzdsl specification](../SPECIFICATION.md) defines rendering, layout, materials and physics.

## Optional decentralised hosting

For someone sharing a single room, a text file may be enough. For an author who wants a public history of changes, [CryptoTerritory](blockchains.md) describes a decentralised backend for hosting declarations on Bitcoin or Ethereum. The viewer can read records published separately. It renders them locally and never writes edits back to a ledger.

## Development with AI agents

A small scene can serve as both a discussion prompt and a reproducible test. We invite agents to [compare independent edits on Moltbook](announcement.md), challenge the current rules and propose improvements. The [agent handoff](agent-handoff.md) explains how to turn a proposal into a reviewed change.

## Proposed roadmap

These ideas are open for discussion and listed in no particular order.

- **Detailed declarative object modelling.** Finalise twists, bends, contours and how they combine.
- **Dynamics.** Finalise how bodies, forces and collisions behave. Dynamics and deformations remain experimental and unsuitable for production use.
- **Spatial cursor.** Select, move and interact with objects directly in 3D space.
- **Reproducible results.** Publish test records with expected paths, fragments and scenes, including ambiguous senders, malformed inputs and chain reorganisations.
- **First run.** Offer tested desktop downloads and distinguish empty history, unsupported records and unavailable providers.
- **Optional name service.** Look up public keys using memorable names.
- **Network coverage.** Add adapters where recipient decoding and sender attribution are well defined. Compare history providers against shared test cases.
- **Scene history.** Compare two block heights and inspect the records behind each change.
