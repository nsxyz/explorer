import { createRequire } from 'node:module';
import { expect, it } from 'vitest';
import guide from '../../docs/blockchains.md?raw';
import { networkSource } from './networkSource';
import { createSpatialDocument } from '../viewer/model/createSpatialDocument';

const load = createRequire(import.meta.url);
const { keccak256 } = load('js-sha3');
const { nativeEntries } = load('../../desktop/chains/bitcoin-senders.cjs');
const { sceneHistory } = load('../../desktop/chains/scene-history.cjs');
const { EthereumAdapter, identity } = load('../../desktop/chains/ethereum.cjs');
const { sender, key } = load('../../tests/native-fixtures.cjs');

// BIP 173 checksum and witness program for a mainnet P2WPKH destination.
function witnessProgram(address: string) {
  expect(address).toMatch(/^bc1q[a-z0-9]{38}$/);
  const words = [...address.slice(3)].map(c => 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'.indexOf(c));
  expect(words).not.toContain(-1);
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let check = 1;
  for (const word of [3, 3, 0, 2, 3, ...words]) { // expanded "bc" prefix
    const top = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ word;
    generators.forEach((g, i) => { if ((top >> i) & 1) check ^= g; });
  }
  expect(check).toBe(1);
  const bits = words.slice(1, -6).map(w => w.toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g)!.map(byte => parseInt(byte, 2)));
}

it('both published destinations pass checksum checks and produce one unit box without a memo', async () => {
  const demo = guide.split('## Try a live box')[1].split('\n## ')[0];
  expect(demo).toContain('Mainnet result unverified');
  expect(demo).toContain('Treat the transfer as permanent loss');
  const recipient = witnessProgram(demo.match(/bc1q[a-z0-9]+/)![0]);
  expect(recipient.toString('base64')).toBe('Box/+0+1/+0+1/+0+1/00000000=');
  const hex = recipient.toString('hex');
  const digest = keccak256(hex);
  const eth = demo.match(/0x[0-9a-fA-F]+/)![0];
  expect(eth).toBe('0x' + [...hex].map((c, i) => parseInt(digest[i], 16) >= 8 ? c.toUpperCase() : c).join(''));

  const hash = (n: number) => n.toString(16).padStart(64, '0');
  const chain = { chain: 'bitcoin', genesis: hash(0) };
  const entries = nativeEntries({ height: 1, hash: hash(1), time: 100, tx: [{
    txid: hash(2),
    vin: [{
      prevout: { scriptPubKey: { hex: '0014751e76e8199196d454941c45d1b3a323f1433bd6' } },
      txinwitness: ['30' + '11'.repeat(70) + '01', sender],
    }],
    vout: [{ sats: 300, scriptPubKey: { hex: '0014' + hex } }],
  }] }, chain);
  const bitcoin = sceneHistory(chain, key, { height: 1, tip: hash(1), peers: 1 }, entries);
  const account = '0x7e5f4552091a69125d5dfcb7b8c2659029395bdf';
  const ethereum = await new EthereumAdapter({
    block: async (n: number) => n ? hash(n) : identity.genesis,
    status: async () => ({ height: 11, tip: hash(11) }),
    async *outgoing() {
      yield { from: { hash: account }, to: { hash: eth }, status: 'ok', block_number: 10, position: 1,
        timestamp: '2026-01-01T00:00:00.000000Z', hash: '0x' + hash(1), raw_input: '0x', value: '1' };
    },
  }).history(account);
  for (const history of [bitcoin, ethereum]) {
    const document = createSpatialDocument(networkSource(history).source);
    expect(document.diagnostics).toEqual([]);
    expect(document.renderNodes).toMatchObject([{
      geometry: { kind: 'box' }, box: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
    }]);
  }
});
