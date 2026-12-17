const { address, EthereumAdapter, identity } = require('./ethereum.cjs');
module.exports = {
  create: () => new EthereumAdapter(),
  settings: (config = {}) => {
    if (config.provider && config.provider !== 'blockscout') throw Error('Unknown Ethereum history provider');
    return { provider: 'blockscout' };
  },
  normalizeSender: value => Buffer.from(address(value).slice(2), 'hex').toString('base64'),
  currency: { symbol: 'ETH', unit: 'wei', decimals: 18 },
  validateNetwork: value => value.network === identity.network && value.genesis === identity.genesis,
  ui: {
    label: 'Ethereum', connectionTitle: 'Ethereum mainnet', connectLabel: 'Connect to Ethereum',
    connectionDescription: 'Blockscout supplies mainnet history and can see requested addresses.',
    connectionHelp: 'Enter an Ethereum address or public key to load outgoing transactions.',
    fields: [],
  },
};
