const { networkToken } = require('./chains/identity.cjs');
const { chainAdapter } = require('./chains/index.cjs');
function definition(value, registry = chainAdapter) {
  if (!value || Array.isArray(value) || Object.keys(value).sort().join() !== ['chain','network','genesis','name'].sort().join() || typeof value.chain !== 'string' || typeof value.network !== 'string' || !networkToken(value.genesis) || typeof value.name !== 'string' || /[\x00-\x1f\x7f]/.test(value.name) || !value.name.trim() || Buffer.byteLength(value.name) > 80) throw Error('Expected a blockchain network identity');
  if (!registry(value.chain).validateNetwork(value)) throw Error('Invalid adapter network identity');
  return { chain: value.chain, network: value.network, genesis: value.genesis, name: value.name.trim() };
}
module.exports = { definition };
