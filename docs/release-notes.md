## Try nsxyz/explorer offline

Choose the **nsxyz-explorer** archive for your computer. You can create and explore scenes offline without installing Node.js.

| Computer | Archive | After extraction |
| --- | --- | --- |
| Mac with Apple silicon | `nsxyz-explorer-macOS-arm64.zip` | Open the extracted folder, move nsxyz-explorer.app to Applications and open it. |
| Intel Mac | `nsxyz-explorer-macOS-x64.zip` | Open the extracted folder, move nsxyz-explorer.app to Applications and open it. |
| Windows x64 | `nsxyz-explorer-Windows-x64.zip` | Extract all files and open nsxyz-explorer.exe inside the extracted folder. |
| Linux x64 | `nsxyz-explorer-Linux-x64.tar.gz` | Extract with `tar -xzf nsxyz-explorer-Linux-x64.tar.gz` and run `./nsxyz-explorer-linux-x64/nsxyz-explorer` as a normal user. |

Keep the extracted files together. These preview builds have no verified publisher signature. The macOS apps are not notarized. Your system may warn or block launch. Leave security protections enabled. Linux requires a graphical desktop, Electron runtime libraries and a working Chromium sandbox. All builds need WebGL.

For an optional integrity check, compare your archive's SHA-256 with `SHA256SUMS.txt` using `shasum -a 256` on macOS, `Get-FileHash` in PowerShell or `sha256sum` on Linux.

Change `blue` to `orange` in **Workspace → Source**, or choose **Sculpture studio** below the editor and start the tour. The Wikipedia panel only goes online when you select **Load page**.

This is a technical preview. Deformations and dynamics are experimental. Use **Remote scene** only if you want to read separately published declarations. Hosted providers can see your queries.

[Getting started](https://github.com/nsxyz/explorer#your-first-object) · [Report a problem](https://github.com/nsxyz/explorer/issues)
