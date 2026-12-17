const { bitcoinSender, BitcoinAdapter, settings } = require('./bitcoin.cjs');
module.exports = {
  create: (config, directory) => new BitcoinAdapter(config, directory), settings,
  normalizeSender: bitcoinSender,
  currency: { symbol: 'BTC', unit: 'satoshi', decimals: 8 },
  validateNetwork: value => /^[a-f0-9]{64}$/.test(value.genesis) && ['main', 'test', 'testnet4', 'signet', 'regtest'].includes(value.network),
  ui: {
    label: 'Bitcoin', connectionTitle: 'Bitcoin history', connectLabel: 'Connect to Bitcoin',
    connectionDescription: 'Automatic uses Blockstream and retries with mempool.space. Both can see the scripts you look up. Choose Core for local verification.',
    connectionHelpWhen: 'core',
    connectionHelp: 'Use an archival node with RPC enabled. The first lookup indexes blocks from this height and can take a long time. Zero includes the whole chain; a later height excludes all earlier records.',
    fields: [
      { key: 'provider', label: 'History provider', type: 'select', options: [{ value: 'auto', label: 'Blockstream with mempool.space fallback' }, { value: 'core', label: 'Bitcoin Core' }] },
      { when: 'core', key: 'rpcUrl', label: 'RPC URL', ariaLabel: 'Bitcoin Core RPC URL', type: 'text', placeholder: 'http://127.0.0.1:8332/' },
      { when: 'core', key: 'cookieFile', label: 'RPC cookie file', ariaLabel: 'Bitcoin Core cookie file', type: 'text' },
      { when: 'core', key: 'startHeight', label: 'Record start height', type: 'number', min: 0 },
    ],
  },
};
