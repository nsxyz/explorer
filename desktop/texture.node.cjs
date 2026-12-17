const { test } = require('node:test');
const assert = require('node:assert/strict');
const { textureSource, fetchTexture } = require('./remote.cjs');
test('texture transport validates formats and omits credentials', async () => {
  for (const source of ['file:///a.png', 'https://user:pass@host/a.png', 'https://host/a.svg']) assert.throws(() => textureSource(source));
  let options;
  const response = await fetchTexture(async (_, opts) => { options = opts; return new Response(new Uint8Array([1])); }, 'https://host/a.jpg', new AbortController().signal);
  assert.equal(response.headers.get('content-type'), 'image/jpeg');
  assert.equal(options.credentials, 'omit');
  assert.equal((await response.arrayBuffer()).byteLength, 1);
  await assert.rejects(fetchTexture(async () => new Response('x', {headers: {'content-length': String(33 * 1024 * 1024)}}), 'https://host/a.png', new AbortController().signal));
});
