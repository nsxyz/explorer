const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { containedFile } = require('./paths.cjs');
test('application asset paths reject traversal, directories and escaping symlinks', async () => { const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viewer-electron-')); try {
    const base = path.join(root, 'scene');
    await fs.mkdir(base);
    await fs.writeFile(path.join(base, 'model.glb'), 'model');
    await fs.writeFile(path.join(root, 'outside'), 'secret');
    assert.equal(await containedFile(base, 'model.glb'), await fs.realpath(path.join(base, 'model.glb')));
    for (const value of ['../outside', path.join(root, 'outside'), '.', 'x\\model.glb'])
        await assert.rejects(containedFile(base, value));
    if (process.platform !== 'win32') {
        await fs.symlink(path.join(root, 'outside'), path.join(base, 'link'));
        await assert.rejects(containedFile(base, 'link'));
    }
}
finally {
    await fs.rm(root, { recursive: true, force: true });
} });
