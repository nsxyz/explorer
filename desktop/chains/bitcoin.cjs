const { CoreProvider, settings: coreSettings } = require('./bitcoin-core.cjs');
const { HostedProvider } = require('./bitcoin-hosted.cjs');
const { sceneHistory } = require('./scene-history.cjs');
const { dataOutput } = require('./bitcoin-records.cjs');
function bitcoinSender(value) {
  const text = value.trim();
  const hex = /^0[23][a-f0-9]{64}$/i.test(text);
  const bytes = Buffer.from(text, hex ? 'hex' : 'base64');
  if (bytes.length !== 33 || ![2,3].includes(bytes[0]) || (!hex && bytes.toString('base64') !== text))
    throw Error('Enter a compressed Bitcoin sender public key');
  return bytes.toString('base64');
}
function settings(value = {}) {
  const provider = value.provider ?? (value.rpcUrl || value.cookieFile ? 'core' : 'auto');
  if (!['auto','core'].includes(provider)) throw Error('Unknown Bitcoin history provider');
  return { ...coreSettings(value), provider };
}
class BitcoinAdapter {
  constructor(config = {}, directory, rpc) {
    this.config = settings(config);
    this.provider = rpc || this.config.provider === 'core'
      ? new CoreProvider(this.config, directory, rpc) : new HostedProvider();
    this.capabilities = this.provider.capabilities;
  }
  async connect(signal) { return this.identity = await this.provider.connect(signal); }
  status(signal) { return this.provider.status(signal); }
  async history(value, expected, signal) {
    const key = bitcoinSender(value);
    const { status, records } = await this.provider.records(key, signal);
    if (expected && (expected.network !== this.identity.genesis || expected.tip !== status.tip)) throw Error('Scene network or tip changed; refresh the scene');
    return sceneHistory(this.identity, key, status, records);
  }
  async close() { await this.provider.close(); }
}
module.exports = { bitcoinSender, BitcoinAdapter, settings, dataOutput };
