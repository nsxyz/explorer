const { readOnlyGet } = require('./read-only-http.cjs');
const { createHash, ECDH } = require('node:crypto');
const { nativeEntries, nativeOutput } = require('./bitcoin-senders.cjs');
const genesis = '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f';
const identity = { chain: 'bitcoin', network: 'main', genesis, name: 'Bitcoin main' };
const hash = bytes => createHash('sha256').update(bytes).digest();
const valid = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
const integer = n => Number.isSafeInteger(n) && n >= 0;
function scripts(key) {
  const bytes = Buffer.from(key, 'base64');
  const full = ECDH.convertKey(bytes, 'secp256k1', undefined, undefined, 'uncompressed');
  const id = pub => createHash('ripemd160').update(hash(pub)).digest('hex');
  const list = ['76a914'+id(bytes)+'88ac', '76a914'+id(full)+'88ac', '0014'+id(bytes)];
  if (bytes[0] === 2) list.push('5120'+bytes.subarray(1).toString('hex'));
  return list.map(script => hash(Buffer.from(script,'hex')).toString('hex'));
}
function normalize(tx) {
  const status = tx.status;
  if (!valid(tx.txid) || status?.confirmed !== true || !valid(status.block_hash) ||
      !integer(status.block_height) || !integer(status.block_time) || !Array.isArray(tx.vin) ||
      !Array.isArray(tx.vout) || !tx.vin.length || !tx.vout.length) throw Error('Invalid confirmed transaction');
  const output = out => {
    if (typeof out?.scriptpubkey !== 'string' || !/^(?:[a-f0-9]{2})*$/.test(out.scriptpubkey)) throw Error('Invalid output');
    return { sats: out.value, scriptPubKey: { hex: out.scriptpubkey } };
  };
  return { hash: status.block_hash, height: status.block_height, time: status.block_time,
    tx: [{ txid: tx.txid, vout: tx.vout.map(output), vin: tx.vin.map(input => input.is_coinbase ? { coinbase: true } :
      { prevout: output(input.prevout), scriptSig: { hex: input.scriptsig }, txinwitness: input.witness }) }] };
}
class HostedProvider {
  constructor(request = fetch) {
    this.request = request;
    this.capabilities = { history: true };
  }
  async connect() { return identity; }
  async read(operation, signal) {
    for (const host of ['blockstream.info','mempool.space']) {
      const get = (path, json = true) => readOnlyGet(this.request, host, path, signal, 64, json);
      try { return await operation(get, host); }
      catch (error) {
        signal?.throwIfAborted();
        if (host === 'mempool.space') throw Error('Both Bitcoin history providers failed. ' + error.message);
      }
    }
  }
  async tip(get, host) {
    const [block] = await get('blocks');
    if (!valid(block?.id) || !integer(block.height)) throw Error('Invalid chain tip');
    return { tip: block.id, height: block.height, provider: host, hosted: true, capabilities: this.capabilities };
  }
  async status(signal) {
    if (this.cached?.until > Date.now()) return this.cached.status;
    const status = await this.read((get,host) => this.tip(get,host),signal);
    this.cached = { status, until: Date.now()+30000 };
    return status;
  }
  async records(key, signal) {
    const queries = scripts(key);
    const result = await this.read(async (get,host) => {
      const status = await this.tip(get,host);
      const seen = new Set(), records = [];
      let size = 0;
      for (const script of queries) {
        let cursor = '';
        const pages = new Set();
        while (true) {
          const page = await get('scripthash/'+script+'/txs/chain'+cursor);
          if (!Array.isArray(page) || page.length > 25) throw Error('Invalid history page');
          for (const tx of page) {
            const block = normalize(tx);
            if (block.height > status.height) throw Error('History tip changed');
            if (!block.tx[0].vout.some(out => nativeOutput(out.scriptPubKey.hex, identity)) || seen.has(tx.txid)) continue;
            seen.add(tx.txid);
            const matches = nativeEntries(block,identity).filter(e => e.record.from === key);
            if (!matches.length) continue;
            const ids = await get('block/'+block.hash+'/txids');
            const index = Array.isArray(ids) ? ids.indexOf(tx.txid) : -1;
            if (index < 0 || await get('block-height/'+block.height,false) !== block.hash) throw Error('Inconsistent block history');
            for (const entry of matches) {
              size += Buffer.byteLength(JSON.stringify(entry.record));
              if (size > 8 * 1024 * 1024) throw Error('History exceeds 8 MiB');
              records.push({ ...entry, index });
            }
          }
          if (page.length < 25) break;
          cursor = '/'+page.at(-1).txid;
          if (pages.has(cursor)) throw Error('History cursor stalled');
          pages.add(cursor);
        }
      }
      if (await get('blocks/tip/hash',false) !== status.tip) throw Error('History tip changed');
      records.sort((a,b) => a.height-b.height || a.index-b.index || a.output-b.output);
      return { status, records };
    },signal);
    this.cached = { status: result.status, until: Date.now()+30000 };
    return result;
  }
  async close() {}
}
module.exports = { HostedProvider, scripts };
