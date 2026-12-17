// Decoder assets use the same directory layout in web and Electron builds.
const fs = require('node:fs/promises');
(async () => {
  await fs.cp('public/decoders', 'dist-desktop/decoders', { recursive: true });
})();
