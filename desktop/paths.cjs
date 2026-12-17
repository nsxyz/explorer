const fs = require('node:fs/promises');
const path = require('node:path');
async function containedFile(base, relative) {
    if (path.isAbsolute(relative) || relative.includes('\\') || relative.split('/').includes('..'))
        throw Error('Invalid asset path');
    const realBase = await fs.realpath(base);
    const file = await fs.realpath(path.resolve(realBase, relative));
    if (!file.startsWith(realBase + path.sep) || !(await fs.stat(file)).isFile())
        throw Error('Invalid asset path');
    return file;
}
module.exports = { containedFile };
