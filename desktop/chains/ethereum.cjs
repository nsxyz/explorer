const { ECDH } = require('node:crypto');
const { keccak256 } = require('js-sha3');
const { Blockscout, hash } = require('./blockscout.cjs');
const { spatialPath } = require('./spatial-path.cjs');
const { nativePayload, decodeNativeRecord, localTenantControl } = require('./native-records.cjs');
const { sceneHistory } = require('./scene-history.cjs');

const identity = Object.freeze({ chain: 'ethereum', network: 'main', name: 'Ethereum mainnet',
  genesis: 'd4e56740f876aef8c010b86a40d5f56745a118d0906a34e69aec8c0db1cb8fa3' });
const addressPattern = /^0x[a-f\d]{40}$/i;
function address(value) {
  const text = String(value ?? '').trim();
  if (addressPattern.test(text)) return text.toLowerCase();
  const hex = text.replace(/^0x/i, '');
  if (/^[a-f\d]{40}$/i.test(hex)) return '0x' + hex.toLowerCase();
  let bytes = /^(?:0[23][a-f\d]{64}|(?:04)?[a-f\d]{128})$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
  if (!bytes && [28, 44, 88].includes(text.length)) {
    bytes = Buffer.from(text, 'base64');
    if (bytes.toString('base64') !== text) bytes = null;
  }
  if (bytes?.length === 20) return '0x' + bytes.toString('hex');
  if (bytes?.length === 64) bytes = Buffer.concat([Buffer.from([4]), bytes]);
  if (bytes && ((bytes.length === 33 && [2,3].includes(bytes[0])) || (bytes.length === 65 && bytes[0] === 4))) {
    const point = ECDH.convertKey(bytes, 'secp256k1', undefined, undefined, 'uncompressed');
    return '0x' + keccak256(point.subarray(1)).slice(-40);
  }
  throw Error('Enter an Ethereum address or secp256k1 public key');
}
function decode(tx, sender) {
  if (tx.status !== 'ok' || tx.from?.hash?.toLowerCase() !== sender || !addressPattern.test(tx.to?.hash)) return null;
  const recipient = Buffer.from(tx.to.hash.slice(2), 'hex');
  const path = spatialPath(recipient);
  if (typeof tx.raw_input !== 'string' || !/^0x(?:[a-f\d]{2})*$/i.test(tx.raw_input)) throw Error('Invalid Ethereum input');
  const bytes = Buffer.from(tx.raw_input.slice(2), 'hex');
  const destination = path || recipient.toString('base64');
  let record;
  if (nativePayload(bytes)) {
    const decoded = decodeNativeRecord(bytes, identity);
    if (!decoded || decoded.destination !== destination) return null;
    record = decoded.record;
  } else {
    let memo;
    try { memo = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return null; }
    if (memo.includes('\0')) return null;
    record = { chain: identity.chain, network: identity.genesis, kind: 'record', nonce: 1, memo };
  }
  if (!path && !localTenantControl(record)) return null;
  if (path?.endsWith('/') && !record.memo) return null;
  const time = Date.parse(tx.timestamp) / 1000;
  if (![time, tx.position, tx.block_number].every(n => Number.isSafeInteger(n) && n >= 0)
    || typeof tx.value !== 'string' || !/^\d{1,78}$/.test(tx.value)) throw Error('Invalid Ethereum transaction');
  const from = Buffer.from(sender.slice(2), 'hex').toString('base64');
  return { tenant: !path, record: { ...record, destination, from }, destination, script: tx.to.hash.toLowerCase(),
    amount: tx.value, txid: hash(tx.hash), index: tx.position,
    output: 0, height: tx.block_number, time };
}
class EthereumAdapter {
  constructor(provider = new Blockscout()) {
    this.provider = provider;
    this.capabilities = { history: true };
  }
  async connect(signal) {
    if (await this.provider.block(0, signal) !== identity.genesis) throw Error('Expected Ethereum mainnet');
    await this.status(signal);
    return identity;
  }
  status(signal) { return this.provider.status(signal); }
  async history(value, expected, signal) {
    const sender = address(value);
    const key = Buffer.from(sender.slice(2), 'hex').toString('base64');
    const status = await this.status(signal);
    if (expected && (expected.network !== identity.genesis || expected.tip !== status.tip)) throw Error('Ethereum tip changed');
    const records = [], seen = new Set(), blocks = new Map();
    let size = 0;
    for await (const tx of this.provider.outgoing(sender, signal)) {
      if (tx.block_number > status.height) continue;
      const entry = decode(tx, sender);
      if (!entry || seen.has(entry.txid)) continue;
      seen.add(entry.txid);
      size += Buffer.byteLength(entry.record.memo);
      if (size > 8 * 1024 * 1024) throw Error('Ethereum history exceeds viewer memory limit');
      if (!blocks.has(entry.height)) blocks.set(entry.height, await this.provider.block(entry.height, signal));
      records.push({ ...entry, block: blocks.get(entry.height) });
    }
    if (await this.provider.block(status.height, signal) !== status.tip) throw Error('Ethereum chain reorganized. Refresh the scene.');
    records.sort((a,b) => a.height - b.height || a.index - b.index);
    return sceneHistory(identity, key, status, records);
  }
  close() {}
}
module.exports = { EthereumAdapter, address, identity };
