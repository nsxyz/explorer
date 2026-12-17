// Registry metadata is trusted application code; connection values remain untrusted.
function createRegistry(adapters, nameServices = {}) {
  const supportedChains = Object.freeze(Object.keys(adapters));
  if (!supportedChains.length) throw Error('Register at least one blockchain adapter');
  for (const chain of supportedChains) {
    if (!/^[a-z][a-z0-9-]*$/.test(chain)) throw Error('Invalid adapter identifier');
    const adapter = adapters[chain];
    for (const method of ['create', 'settings', 'normalizeSender', 'validateNetwork']) {
      if (typeof adapter[method] !== 'function') throw Error(`Adapter ${chain} requires ${method}`);
    }
    const currency = adapter.currency;
    if (typeof currency?.symbol !== 'string' || !currency.symbol || typeof currency.unit !== 'string' || !currency.unit || !Number.isSafeInteger(currency.decimals) || currency.decimals < 0)
      throw Error(`Adapter ${chain} requires currency metadata`);
    if (!adapter.ui?.label || !Array.isArray(adapter.ui.fields)) throw Error(`Adapter ${chain} requires connection metadata`);
  }
  const entries = Object.freeze({ ...adapters });
  const registry = chain => {
    if (!Object.hasOwn(entries, chain)) throw Error(`Unsupported blockchain: ${chain}`);
    return entries[chain];
  };
  const services = new Map(Object.entries(nameServices));
  for (const [chain, service] of services) {
    if (!Object.hasOwn(entries, chain) || typeof service?.matches !== 'function' || typeof service.resolve !== 'function')
      throw Error(`Invalid name service for ${chain}`);
  }
  registry.nameService = chain => services.get(chain);
  registry.supportedChains = supportedChains;
  registry.defaultChain = supportedChains[0];
  return registry;
}
module.exports = { createRegistry };
