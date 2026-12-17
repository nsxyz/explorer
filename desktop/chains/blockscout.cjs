const { readOnlyGet } = require('./read-only-http.cjs');
const host = 'eth.blockscout.com';
function hash(value) {
  if (!/^0x[0-9a-f]{64}$/i.test(value)) throw Error('Invalid Blockscout hash');
  return value.slice(2).toLowerCase();
}
class Blockscout {
  constructor(request = fetch) { this.request = request; }
  async get(path, signal) {
    return readOnlyGet(this.request, host, 'v2/' + path, signal, 16);
  }
  async block(height, signal) {
    const block = await this.get('blocks/' + height, signal);
    if (block.height !== height) throw Error('Unexpected Ethereum block height');
    return hash(block.hash);
  }
  async status(signal) {
    if (this.cached && Date.now() < this.expires) return this.cached;
    const block = (await this.get('blocks', signal)).items?.[0];
    if (!Number.isSafeInteger(block?.height) || block.height < 1) throw Error('Invalid Ethereum tip');
    this.cached = { hosted: true, provider: host, height: block.height, tip: hash(block.hash) };
    this.expires = Date.now() + 30000;
    return this.cached;
  }
  async *outgoing(address, signal) {
    const seen = new Set();
    let query = 'filter=from';
    while (true) {
      if (seen.has(query) || seen.size >= 1000) throw Error('Incomplete Blockscout pagination');
      seen.add(query);
      const { items, next_page_params: cursor } = await this.get('addresses/' + address + '/transactions?' + query, signal);
      if (!Array.isArray(items) || items.length > 50) throw Error('Invalid Blockscout history');
      yield* items;
      if (cursor === null) return;
      if (!items.length || !cursor || typeof cursor !== 'object' || Array.isArray(cursor)) throw Error('Invalid Blockscout cursor');
      const params = new URLSearchParams(cursor);
      params.set('filter', 'from');
      params.sort();
      query = params.toString();
    }
  }
}
module.exports = { Blockscout, hash };
