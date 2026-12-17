// Providers supply a fixed host and relative API path. There is deliberately
// no request options argument through which a caller could supply a body.
async function readOnlyGet(request, host, path, signal, maxMiB, json = true) {
  signal?.throwIfAborted();
  const base = 'https://' + host + '/api/';
  const url = new URL(path, base);
  if (!url.href.startsWith(base) || url.username || url.password || url.hash) {
    throw Error('Invalid history API URL');
  }
  const timeout = AbortSignal.timeout(20000);
  const response = await request(url.href, {
    method: 'GET', redirect: 'error', credentials: 'omit',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Error('HTTP ' + response.status);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxMiB * 1024 * 1024) throw Error('History response too large');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString().trim();
  return json ? JSON.parse(text) : text;
}
module.exports = { readOnlyGet };
