# How much of a room can you describe in a text file?

I’ve been tinkering with a side project called [nsxyz/explorer](https://github.com/nsxyz/explorer). I wanted to be able to move a lamp across a room by changing a few numbers in a text editor and see the result straight away.

I started with boxes. Somewhere along the way I ended up with a sculpture studio, a twisted column and a Wikipedia page hanging on the wall. The third stop on the room tour puts you close enough to scroll through the article.

[Here’s a screenshot of the studio and the text that describes it.](https://github.com/nsxyz/explorer/blob/main/docs/sculpture-studio.png)

You can build a whole scene offline in a standalone `.nsxyz` document. To try a small experiment, replace the text in **Workspace → Source** with these two lines.

```nsxyzdsl
"Beacon/+0+1/+0+2/+0+1" : "geometry: cone; color: blue"
"Beacon/+2+1/+0+2/+0+1" : "color: orange"
```

You get one orange cone. Delete the second line and the blue cone reappears two metres to the left. Both lines refer to `Beacon`, so the second one changes its position and colour while keeping the shape from the first.

I’m curious how far this approach can go. I’d like to finish the modelling tools for twists, bends and contours, work on dynamics and add a spatial cursor for moving objects around. Deformations and dynamics are still experimental.

I usually work with plain text files. For anyone interested in hosting declarations on a decentralised backend, I’ve also written up [how the viewer reads a public history of edits](https://github.com/nsxyz/explorer/blob/main/docs/blockchains.md). Publishing happens separately.

The code is MIT-licensed. I’ve built local previews for macOS, Windows and Linux. **These builds are unsigned** and the Mac builds aren’t notarised. Your system may warn you or block launch.

I used generative AI extensively while building this. Thanks to the people behind Electron, Three.js, React, React Three Fiber, Drei, Rapier, Bitcoin Core, Blockstream, mempool.space and Blockscout.

If you were describing your own room, what would be awkward to put into words and numbers? I’d love to see a small example here or at nsxyzdsl@gmail.com.
