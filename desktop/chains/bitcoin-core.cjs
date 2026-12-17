const { nativeEntries, nativeOutput } = require('./bitcoin-senders.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const READ_METHODS = new Set(['getblockchaininfo', 'getblockhash', 'getblock', 'getconnectioncount']);
const HASH = /^[a-f0-9]{64}$/;
const NETWORKS = new Set(['main', 'test', 'testnet4', 'signet', 'regtest']);
function settings(value = {}) {
  const rpcUrl = value.rpcUrl || 'http://127.0.0.1:8332/';
  const url = new URL(rpcUrl);
  // Cookie authentication is local-only.
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw Error('Bitcoin Core RPC must be a loopback HTTP URL without credentials or a path');
  const home = process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support/Bitcoin') : process.platform === 'win32' ? path.join(process.env.APPDATA || os.homedir(), 'Bitcoin') : path.join(os.homedir(), '.bitcoin');
  const cookieFile = value.cookieFile || path.join(home, '.cookie');
  if (typeof cookieFile !== 'string' || !path.isAbsolute(cookieFile)) throw Error('Use an absolute Bitcoin Core cookie file path');
  const startHeight = value.startHeight ?? 0;
  if (!Number.isSafeInteger(startHeight) || startHeight < 0) throw Error('Start height must be a nonnegative integer');
  if (Object.keys(value).some(key => !['provider', 'rpcUrl', 'cookieFile', 'startHeight'].includes(key))) throw Error('Unsupported settings for read-only Bitcoin history');
  return { rpcUrl: url.href, cookieFile, startHeight };
}
class CoreProvider {
  constructor(config, directory, rpc) {
    this.config = settings(config); this.directory = directory; this.request = rpc;
    this.native = new Map(); this.hashes = []; this.loaded = false; this.indexedHeight = this.config.startHeight - 1;
    this.capabilities = { history: true };
  }
  async rpc(method, params = [], signal) {
    if (!READ_METHODS.has(method)) throw Error('RPC method outside read-only allowlist');
    if (this.request) return this.request(method, params, signal);
    const cookie = (await fs.readFile(this.config.cookieFile, 'utf8').catch(() => {
      throw Error('Start Bitcoin Core or choose its RPC cookie file in Settings.');
    })).trim();
    if (!cookie.includes(':') || /[\r\n]/.test(cookie)) throw Error('Invalid Bitcoin Core RPC cookie');
    let response;
    try {
      response = await fetch(this.config.rpcUrl, { method: 'POST', redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(cookie).toString('base64') },
        body: JSON.stringify({ jsonrpc: '2.0', id: 'nsxyz-explorer', method, params }) });
    } catch (error) { if (signal?.aborted) throw error; throw Error('Cannot reach Bitcoin Core RPC; check its server setting and RPC port'); }
    if (!response.ok) throw Error(`Bitcoin Core RPC HTTP ${response.status}`);
    // Blocks may be large; bound the response without trusting Content-Length.
    const reader = response.body.getReader(); let size = 0; const chunks = [];
    try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 64 * 1024 * 1024) throw Error('Bitcoin RPC response exceeds 64 MiB'); chunks.push(value); } }
    finally { await reader.cancel(); }
    const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (result.error) throw Error(`Bitcoin Core RPC ${method} failed (${result.error.code})`);
    return result.result;
  }
  async connect(signal) {
    const info = await this.rpc('getblockchaininfo', [], signal);
    const genesis = await this.rpc('getblockhash', [0], signal);
    if (!NETWORKS.has(info.chain) || !HASH.test(genesis)) throw Error('Unsupported Bitcoin Core network');
    this.identity = { chain: 'bitcoin', network: info.chain, genesis, name: `Bitcoin ${info.chain}` };
    return this.identity;
  }
  async status(signal) {
    const info = await this.rpc('getblockchaininfo', [], signal);
    if (info.chain !== this.identity.network || await this.rpc('getblockhash', [0], signal) !== this.identity.genesis) throw Error('Bitcoin Core network changed; reconnect');
    if (!HASH.test(info.bestblockhash) || !Number.isSafeInteger(info.blocks) || info.blocks < 0) throw Error('Invalid Bitcoin chain tip');
    const peers = await this.rpc('getconnectioncount', [], signal);
    return { provider: 'Bitcoin Core', tip: info.bestblockhash, height: info.blocks, peers,
      syncing: info.initialblockdownload, pruned: info.pruned, pruneHeight: info.pruneheight, indexedHeight: this.indexedHeight,
      startHeight: this.config.startHeight, capabilities: this.capabilities };
  }
  async restore() {
    if (this.loaded) return; this.loaded = true;
    if (!this.directory) return;
    this.cacheFile = path.join(this.directory, `${this.identity.genesis}-${this.config.startHeight}.json`);
    // The local index is a disposable cache, not a replacement consensus database.
    try {
      const text = await fs.readFile(this.cacheFile, 'utf8');
      const saved = JSON.parse(text);
      if (!Array.isArray(saved.nativeHeights) || !Array.isArray(saved.hashes) || !saved.hashes.every(hash => HASH.test(hash))) throw Error('Invalid index');
      for (const height of saved.nativeHeights) {
        if (!Number.isSafeInteger(height) || !saved.hashes[height - this.config.startHeight]) throw Error('Invalid native index');
        this.native.set(height, null);
      }
      this.hashes = saved.hashes;
      this.indexedHeight = this.config.startHeight + this.hashes.length - 1;
    } catch (error) { if (error.code !== 'ENOENT') { this.hashes = []; } }
  }
  async save() {
    if (!this.cacheFile) return;
    await fs.mkdir(this.directory, { recursive: true });
    await fs.writeFile(this.cacheFile + '.tmp', JSON.stringify({ nativeHeights: [...this.native.keys()], hashes: this.hashes }), { mode: 0o600 });
    await fs.rename(this.cacheFile + '.tmp', this.cacheFile);
  }
  async sync(signal) {
    await this.restore();
    const status = await this.status(signal), start = this.config.startHeight;
    if (start > status.height) throw Error('Record start height is ahead of Bitcoin Core');
    // Roll back orphaned records before reading replacement blocks, including shorter chains.
    while (this.hashes.length) {
      const height = start + this.hashes.length - 1;
      if (height <= status.height && await this.rpc('getblockhash', [height], signal) === this.hashes.at(-1)) break;
      this.hashes.pop();
    }
    this.indexedHeight = start + this.hashes.length - 1;
    for (const [height, entries] of this.native) {
      if (height > this.indexedHeight) this.native.delete(height);
      else if (!entries) {
        const hash = this.hashes[height - start];
        const block = await this.rpc('getblock', [hash, 3], signal);
        if (block.hash !== hash || block.height !== height) throw Error('Invalid native history');
        const records = nativeEntries(block, this.identity);
        if (records.length) this.native.set(height, records);
        else this.native.delete(height);
      }
    }
    if (status.pruned && this.indexedHeight + 1 < status.pruneHeight) throw Error('Bitcoin Core has pruned required record history; use an archival node or restore the missing blocks');
    for (let height = this.indexedHeight + 1; height <= status.height; height++) {
      signal?.throwIfAborted();
      const hash = await this.rpc('getblockhash', [height], signal);
      const block = await this.rpc('getblock', [hash, 2], signal);
      if (block.hash !== hash || block.height !== height || !Number.isSafeInteger(block.time) || block.time < 0 || !Array.isArray(block.tx) || (height > start && block.previousblockhash !== this.hashes.at(-1))) throw Error('Bitcoin chain changed while indexing; retry');
      if (block.tx.some(tx => tx.vout.some(out => nativeOutput(out.scriptPubKey?.hex, this.identity)))) {
        const detailed = await this.rpc('getblock', [hash, 3], signal);
        if (detailed.hash !== hash || detailed.height !== height) throw Error('Invalid native history');
        this.native.set(height, nativeEntries(detailed, this.identity));
      }
      this.hashes.push(hash); this.indexedHeight = height;
      if (this.hashes.length % 1000 === 0) await this.save();
    }
    if (await this.rpc('getblockhash', [status.height], signal) !== status.tip || this.hashes.at(-1) !== status.tip) throw Error('Bitcoin chain changed while indexing; retry');
    await this.save();
    return { ...status, indexedHeight: this.indexedHeight };
  }
  async records(key, signal) {
    const status = await this.sync(signal);
    return { status, records: [...this.native.values()].flat() };
  }
  async close() {}
}
module.exports = { CoreProvider, settings };
