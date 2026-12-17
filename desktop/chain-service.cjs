const { assertCanonicalHistory } = require('./chains/scene-history.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chainAdapter } = require('./chains/index.cjs');
const { definition } = require('./network.cjs');
const { normalizeSender } = require('./chains/identity.cjs');
class ChainService {
  constructor(directory, registry = chainAdapter) {
    this.directory = directory; this.registry = registry;
    this.definition = { name: 'No network selected', genesis: '', chain: registry.defaultChain };
    this.config = registry(registry.defaultChain).settings(); this.state = 'idle'; this.generation = 0;
    this.configuration = Promise.resolve(); this.reads = Promise.resolve();
  }
  async initialize() {
    await fs.mkdir(this.directory, { recursive: true });
  }
  enqueue(operation) { const result = this.configuration.catch(() => {}).then(operation); this.configuration = result; return result; }
  async connect(expected, config) {
    const adapter = this.registry(expected.chain).create(config, path.join(this.directory, 'index', expected.chain));
    try {
      const identity = definition(await adapter.connect(), this.registry);
      if (expected.chain !== identity.chain || (expected.genesis && (expected.genesis !== identity.genesis || expected.network !== identity.network))) throw Error('Node is connected to a different network');
      await this.stop(); this.adapter = adapter; this.definition = identity; this.config = config; this.state = 'running'; this.error = '';
      return identity;
    } catch (error) { await adapter.close(); throw error; }
  }
  async activate(expected, config) {
    await this.connect(expected, config);
    return this.status();
  }
  configure(value, chain = this.definition.chain) {
    return this.enqueue(() => this.activate({ chain }, this.registry(chain).settings(value)));
  }
  async status() {
    const generation = this.generation, adapter = this.adapter, network = this.definition;
    let live = false, state = {}, error = this.error;
    if (adapter) {
      try { state = await adapter.status(); live = true; error = ''; }
      catch (failure) { error = failure.message; }
    }
    if (generation !== this.generation) return this.status();
    return { ...state, state: adapter ? (live ? 'running' : 'error') : this.state, error, config: this.config, network,
      supportedChains: this.registry.supportedChains,
      chains: this.registry.supportedChains.map(chain => ({ chain, currency: this.registry(chain).currency, ...this.registry(chain).ui, defaults: this.registry(chain).settings() })), capabilities: adapter?.capabilities || { history: true },
    };
  }
  read(operation) {
    this.lookup?.abort(); const controller = new AbortController(); this.lookup = controller;
    const generation = this.generation, adapter = this.adapter;
    const result = this.reads.catch(() => {}).then(async () => {
      controller.signal.throwIfAborted();
      if (!adapter) throw Error('Connect to a history provider first');
      const value = await operation(adapter, controller.signal);
      if (generation !== this.generation || controller.signal.aborted) throw Error('Network changed; reload the address');
      return value;
    });
    this.reads = result; return result;
  }
  history(key, expected, fromAddressBar = false) { return this.read(async (adapter, signal) => {
    if (expected?.chain && expected.chain !== this.definition.chain) throw Error('Scene network or tip changed; refresh the scene');
    const registration = this.registry(this.definition.chain);
    let sender;
    try {
      sender = normalizeSender(registration, key);
    } catch (error) {
      // Only manually entered queries can reach a registered name service.
      // Canonical history requests and tenant pointers already identify a sender.
      if (fromAddressBar !== true || expected || typeof key !== 'string' || !key.trim() || key.length > 4096) throw error;
      const { chain, network, genesis } = this.definition;
      const service = this.registry.nameService(chain);
      const scope = Object.freeze({ chain, network, genesis });
      if (!service || service.matches(key.trim(), scope) !== true) throw error;
      const result = await service.resolve(key.trim(), scope, signal);
      signal.throwIfAborted();
      if (!result) throw Error('No matching sender on this network');
      if (result.chain !== chain || result.network !== genesis) throw Error('Name service returned a different network');
      sender = normalizeSender(registration, result.sender);
    }
    const history = await adapter.history(sender, expected, signal);
    if (history.key !== sender || history.chain !== this.definition.chain || history.network !== this.definition.genesis ||
        (expected && (history.network !== expected.network || history.tip !== expected.tip)))
      throw Error('Scene sender, network or tip changed');
    assertCanonicalHistory(history.entries);
    return { ...history, currency: registration.currency };
  }); }
  async stop() { this.lookup?.abort(); ++this.generation; await this.reads.catch(() => {}); await this.adapter?.close(); this.adapter = null; this.state = 'idle'; }
}
module.exports = { ChainService };
