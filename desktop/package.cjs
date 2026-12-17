const fs = require('node:fs/promises');
const path = require('node:path');
const { build } = require('esbuild');

(async () => {
  const [platform = process.platform, arch = process.arch] = process.argv.slice(2);
  if (!['darwin', 'win32', 'linux'].includes(platform) || !['arm64', 'x64'].includes(arch))
    throw Error('Expected platform darwin, win32 or linux and architecture arm64 or x64');
  const stage = path.resolve('desktop-stage');
  await fs.rm(stage, { recursive: true, force: true });
  await fs.mkdir(path.join(stage, 'desktop'), { recursive: true });
  await fs.copyFile('LICENSE', path.join(stage, 'LICENSE'));
  await fs.cp('dist-desktop', path.join(stage, 'dist-desktop'), { recursive: true });
  // Follow static imports from the registry, including adapter dependencies.
  const { metafile } = await build({
    metafile: true,
    entryPoints: ['desktop/main.cjs', 'desktop/preload.cjs'],
    outdir: path.join(stage, 'desktop'), outExtension: { '.js': '.cjs' },
    platform: 'node', format: 'cjs', bundle: true, external: ['electron'], legalComments: 'linked',
  });
  // Preserve the license files of bundled packages alongside esbuild's notices.
  const packages = new Set(Object.keys(metafile.inputs)
    .map(file => file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean));
  for (const directory of packages) {
    for (const file of await fs.readdir(directory)) {
      if (!/^(license|licence|notice)(\.|$)/i.test(file)) continue;
      const target = path.join(stage, 'licenses', directory.replaceAll('node_modules/', ''), file);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.copyFile(path.join(directory, file), target);
    }
  }
  await fs.writeFile(path.join(stage, 'package.json'), JSON.stringify({
    name: 'nsxyz-explorer', license: 'MIT', version: require('../package.json').version, main: 'desktop/main.cjs'
  }));
  const { packager } = await import('@electron/packager');
  const electronVersion = require('electron/package.json').version;
  const zip = path.resolve('desktop-runtime', `electron-v${electronVersion}-${platform}-${arch}.zip`);
  const paths = await packager({
    platform, arch, dir: stage, out: 'desktop-output', name: 'nsxyz-explorer', overwrite: true, asar: true,
    appBundleId: 'dev.nsxyz.explorer',
    electronVersion, ...(require('node:fs').existsSync(zip) ? { electronZipDir: path.dirname(zip) } : {})
  });
  console.log(paths.join('\n'));
})();
