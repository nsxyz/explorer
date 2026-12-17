const { createRegistry } = require('./registry.cjs');
// Adding an implementation and registering it here enables it in all consumers.
const chainAdapter = createRegistry({ bitcoin: require('./bitcoin-registration.cjs'), ethereum: require('./ethereum-registration.cjs') });
module.exports = { chainAdapter, supportedChains: chainAdapter.supportedChains };
