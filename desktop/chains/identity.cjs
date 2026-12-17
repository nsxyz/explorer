// Network IDs are stable tokens for network isolation. Adapters choose its stable spelling.
function networkToken(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9._~-]{0,255}$/.test(value);
}

// The transport carries opaque bytes. Only the adapter interprets their meaning.
function sceneKey(value) {
  if (typeof value !== 'string' || !value || value.length > 4096 ||
      Buffer.from(value, 'base64').toString('base64') !== value) throw Error('Invalid scene identity');
  return value;
}
function normalizeSender(adapter, value) {
  if (typeof value !== 'string' || value.length > 4096) throw Error('Invalid sender');
  return sceneKey(adapter.normalizeSender(value.trim()));
}
module.exports = { networkToken, sceneKey, normalizeSender };
