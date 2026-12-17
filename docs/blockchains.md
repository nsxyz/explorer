# CryptoTerritory — optional decentralised storage for declarations

A standalone `.nsxyz` document contains everything the viewer needs to interpret a scene. For authors who want to host declarations on a public ledger, **CryptoTerritory** describes how to represent that same ordered text as transaction records.

## How the backend works

1. **Publish separately.** An external publisher encodes a name-spatial path into the credited recipient’s bytes. Expressed in standard Base64, those bytes give the path back. A memo can supply properties. Each network imposes its own restrictions.
2. **Retrieve records.** A history provider or local node supplies a sender’s transactions. The desktop app’s read-only backend adapter selects compatible records, orders them and assembles complete declarations.
3. **Render locally.** The viewer interprets the declarations with the same nsxyzdsl rules as a local draft. Editing or exporting the result has no effect on published records.

The project includes a reader. It does not provide a publishing server, wallet or transaction submission tool. The adapter runs in the desktop app. You do not need to deploy a server to use it. Hosted indexers can log queries and may return incomplete history. A model or texture URL stores a reference only, so its contents can change or disappear independently of the ledger.

Ledger records are public and may be permanent. Keep private information out of them. Publishing can incur fees and any funds sent to a constructed destination may be lost.

## Looking up a scene

Select **Remote scene** or press **Ctrl/Command+L**. Choose **Network** to change the provider, enter a sender identifier and press **Enter**. A first lookup connects automatically.

| Network | Sender to enter | History source |
| --- | --- | --- |
| Bitcoin (default) | Compressed public key in hex or Base64 | Blockstream, with mempool.space as fallback, or your own Bitcoin Core node |
| Ethereum | Address or secp256k1 public key | Blockscout |

Never enter a private key or seed phrase. Providers can see your IP address, query and related [tenant lookups](#same-network-tenant-composition). **History dates** filters records by UTC date after retrieval. Large histories can still exceed provider limits. Most ordinary transactions do not describe objects. If a scene is empty, check the sender format and clear any date filters.

## Try a live box on Bitcoin or Ethereum

**Mainnet result unverified.** Both destinations pass offline tests with sample transactions. We welcome independent checks on either network. You can look up an existing eligible sender without spending anything.

For a free preview, replace the contents of **Workspace → Source** with `"Box/+0+1/+0+1/+0+1" : ""`. Both destinations below encode that same one-metre cube at the origin. No memo is needed.

**Treat the transfer as permanent loss.** These destinations were constructed from a spatial path and have no known spending keys. Network fees can exceed the test amount. Check the amount, unit, destination and fee in your own wallet. If it refuses the amount, skip the test. Do not increase it. The viewer only reads public history.

| Mainnet | Send only | Destination |
| --- | --- | --- |
| Bitcoin | 300 satoshis (0.00000300 BTC) | `bc1qq6x8l760khl760khl760khl56dxnf56dv7qzf8` |
| Ethereum | 1 wei (0.000000000000000001 ETH) | `0x068C7FFb4fB5FFed3Ed7FFb4Fb5ff4D34D34d34d` |

One satoshi falls below [Bitcoin Core’s default 294-satoshi relay threshold for this output](https://github.com/bitcoin/bitcoin/blob/v30.0/src/policy/policy.cpp#L26-L65). On Ethereum, [gas is charged separately](https://ethereum.org/en/developers/docs/transactions/).

1. Choose one network. Use a wallet you control, not an exchange. For Bitcoin, spend a native SegWit single-key (P2WPKH) input whose public key you can retrieve. For Ethereum, send ETH directly from a regular account with empty data. Avoid tokens and smart wallets.
2. Wait for confirmation and indexing. In nsxyz/explorer, open **Remote scene** and select the same network and clear **History dates**.
3. Enter the **sender** in the toolbar and press **Enter**. For Bitcoin, use the compressed public key from the spent input’s witness (66 hex characters starting with `02` or `03`), not a wallet address. For Ethereum, use the transaction’s **From** address. Never enter a private key or seed phrase.
4. Look for **Box** at the origin. If it is missing, retry after the history provider catches up. Earlier declarations named Box can affect the result.

We checked both destinations offline using sample transactions. Please help confirm the live result by reporting the network and whether the box appeared. Hosted providers can see your queries. Keep wallet details out of public reports.

## Sender input

Choose a network and enter a supported sender identifier. Neither shipped chain resolves aliases. Enter the sender again to reopen a scene.

Names in nsxyzdsl paths, namespace defaults, references and tenant composition never trigger an external lookup.

## Network settings

Click the network button or press Ctrl/Command + comma. Select a blockchain and history provider, then connect. Switching cancels pending lookups. The connection lasts for this session. Restarting restores the default network without contacting a provider until you connect or look up a sender.

## Network comparison

**The recipient fixes the namespace.** Both adapters derive the spatial destination from credited bytes. Coordinates may appear there or in the [xyz memo property](#coordinates-in-a-memo). Neither adapter permits a memo to redirect a declaration.

| Protocol feature | Bitcoin | Ethereum |
| --- | --- | --- |
| Networks | Mainnet by default. Bitcoin Core also supports testnet, testnet4, signet and regtest. | Mainnet only |
| Hosted history | [Blockstream Esplora](https://github.com/Blockstream/esplora/blob/master/API.md) first. On failure, retry from the start with [mempool.space](https://mempool.space/docs/api/rest). | [Blockscout](https://eth.blockscout.com/api-docs) at `eth.blockscout.com`. No fallback. |
| Local history | Optional archival Bitcoin Core over loopback RPC. No hosted fallback in Core mode. | No local provider implemented |
| Sender lookup | Compressed secp256k1 public key in hex or Base64 | Address or compressed or uncompressed secp256k1 public key |
| Eligible records | Confirmed outputs attributed to recognized signing inputs. A joint transaction can appear under multiple senders. | Successful mined top-level transactions from the requested address. Internal calls and token logs are excluded. |
| Recipient capacity in standard Base64 | **28** characters for 20-byte P2PKH, P2SH or P2WPKH. **44** for 32-byte P2WSH or Taproot. Bare P2PK can encode **44** or **88** for 33 or 65 bytes. | **28** characters for the 20-byte `to` address |
| Memo location and format | One CTNS data push in the immediately following `OP_RETURN` output. Plain text alone is ignored. | Transaction input as UTF-8 text or matching CTNS data |
| Single-record memo budget | Transaction weight, relay policy and CTNS overhead determine usable bytes. [Bitcoin Core 30](https://bitcoincore.org/en/releases/30.0/) defaults to a 100,000-byte aggregate data-carrier policy limit. | [Calldata gas costs](https://eips.ethereum.org/EIPS/eip-7623) vary with byte content. The [transaction gas cap](https://eips.ethereum.org/EIPS/eip-7825) and execution costs constrain usable bytes. |
| Coordinates | In the recipient or `xyz` in an attached CTNS memo | In the recipient or `xyz` in plain input or CTNS |
| Large properties | CTNS fragments, each with a matching recipient output | CTNS fragments, each sent to the same address |
| Record order | Block height, transaction position, output index | Block height, transaction position |
| Credited amount | Value of the spatial output, stored as a decimal string in satoshis | Native transaction value, stored as a decimal string in wei |
| Minimum accepted by the viewer | **0 BTC** for an otherwise eligible confirmed record | **0 ETH** for an otherwise eligible successful transaction |
| Smallest positive amount | **1 satoshi** = 0.00000001 BTC | **1 wei** = 0.000000000000000001 ETH |
| Practical minimum for ordinary transfers | Default Bitcoin Core dust thresholds include 294 satoshis for P2WPKH and 546 for P2PKH. Script type and node policy matter. | Zero value is allowed. Gas fees are separate from the credited amount. |
| Sender aliases | No name service configured | No name service configured |
| Scene behavior | Composition, inheritance and tenant protection | Same rules as Bitcoin |

### Reading the limits

**Path capacity.** Counts include Base64 padding and any path filler. A 20-byte recipient has 27 Base64 symbols plus one `=`. For example, `Box/+0+1/+0+1/+0+1/00000000=` yields the 18-character path `Box/+0+1/+0+1/+0+1`. The final symbol has encoding constraints. Bare Bitcoin public keys also have structural constraints, so 88 encoded characters do not imply 88 freely selectable path characters. Fragmentation extends the memo only.

**Memo capacity.** Neither chain has a fixed nsxyzdsl character allowance. Count UTF-8 bytes, envelope metadata and any fragment encoding overhead. Bitcoin relay settings vary by node and version. The viewer still applies 8 MiB safeguards to history and reassembly, so the available space for a single property can be smaller. Composition lets later records update individual properties without repeating the entire object.

**Credited amounts.** The viewer records historical credits. No conversion to mass or cross-chain weighting rule is implemented. [Bitcoin dust thresholds](https://github.com/bitcoin/bitcoin/blob/v30.0/src/policy/policy.cpp#L26-L65) govern typical relay, while [Ethereum transaction value](https://ethereum.org/en/developers/docs/transactions/) is independent of gas fees. Fragment assembly sums distinct accepted parts once. When comparing totals, keep the chain and native unit with each amount, exclude fees and deduplicate joint Bitcoin outputs across sender histories. One satoshi and one wei have no implied equivalence.

**History privacy.** Hosted services can see the client's IP address and queried Bitcoin script hashes or Ethereum addresses. The viewer relies on them for history completeness. Local Bitcoin Core keeps those lookups on the device.

## Ethereum mainnet

Select **Remote scene → Network → Blockchain → Ethereum → Connect to Ethereum**. Paste the sender’s usual 0x address and load the scene. A public key also works. For an [Ethereum account](https://ethereum.org/developers/docs/accounts/), the public key is a secp256k1 point. The address is the last 20 bytes of the Keccak-256 hash of the uncompressed point without its 04 prefix. The viewer accepts compressed and uncompressed keys in hex or Base64 and derives the address locally. Address case is ignored. Never enter a private key. Tenant lookups use the canonical Base64 address.

The [Blockscout API](https://eth.blockscout.com/api-docs) sees the address and client IP. The viewer checks mainnet genesis, pages through outgoing transactions and rechecks the pinned block hash. It trusts Blockscout for validity, inclusion and completeness. Indexed blocks can reorganize. The reader caches the tip for 30 seconds and rejects incomplete pagination after 1,000 pages. A provider error or limit fails the read. ENS, other Ethereum networks and local Ethereum nodes are unsupported.

Only successful mined top-level transactions from the requested account qualify. Contract creation, internal calls and token logs contribute no separate recipients. The actual 20 bytes of the transaction’s `to` address encode the path directly in standard Base64, using the same filler rules as Bitcoin. This gives 28 characters including the final equals sign. The example `Box/+0+1/+0+1/+0+1/00000000=` fits. Ordinary transfers usually produce an empty scene. A spatial address carries no guarantee that funds are inaccessible.

Transaction input can be empty for a concrete recipient, plain UTF-8 memo text or a CTNS record or fragment matching that path and Ethereum genesis. Invalid UTF-8, NUL-containing plain text and mismatched envelopes are ignored. Namespace recipients require a memo, which may supply defaults or an instance with `xyz`. A nonspatial recipient with a `node: primary` memo can designate a tenant address. The viewer orders records by block and transaction position. Amounts use decimal strings in wei to preserve precision through fragment assembly. The same composition, inheritance and tenant rules apply on both chains.

## Bitcoin history providers

Automatic mode uses the [Blockstream Esplora API](https://github.com/Blockstream/esplora/blob/master/API.md) and retries a failed lookup from the beginning through [mempool.space](https://mempool.space/docs/api/rest). Both services can see the requested script hashes and the client's IP address. A successful empty history is a valid result. Cancellation stops the read without starting another provider. Hosted results depend on the provider for transaction validity, inclusion and completeness. The viewer checks returned inputs, block positions and tip consistency. These checks do not independently validate Bitcoin consensus.

The hosted reader derives script hashes for compressed and uncompressed P2PKH, native P2WPKH and eligible Taproot output keys. It pages confirmed transactions, discards incoming-only payments and deduplicates transaction IDs across scripts. Matching records are ordered by block height, transaction position and output index. A tip change discards the attempt. The status indicator caches the tip for up to 30 seconds. Public services may rate-limit heavy histories. No mempool transactions are rendered.

For local verification or Bitcoin networks other than mainnet, select **Remote scene → Network → History provider → Bitcoin Core**. Configure the loopback RPC URL, absolute cookie path and start height. Core never falls back to a hosted service. Use an archival node with RPC enabled and spent output data available. A nonzero start height excludes earlier records. Core keeps a disposable index and rolls back reorganized blocks. The index stores candidate heights and checks them against Core after restart.

The **History dates** panel filters inclusive UTC dates by completion block time after reassembly. Definitions outside the window are excluded. A lookup can return no renderable objects even when the sender has many payments.

## Why check the sender?

Anyone can view a scene without a login or private key. The sender is a search criterion. For example, a query for Alice should include Alice’s outgoing records and exclude Bob’s payments to Alice. A memo claiming to be from Alice has no authority. Each adapter identifies the sender from the transaction evidence available through its provider. Hosted providers remain trusted for transaction validity and completeness.

The primary sender determines which tenants may contribute. Tenant declarations cannot overwrite primary defaults or named objects.

## Bitcoin sender attribution

Bitcoin histories use a compressed secp256k1 public key in hex or Base64. For native P2WPKH and standard P2PKH spends the adapter matches the revealed key to the spent output. For Taproot key-path spends use the output key with the even prefix 02. Script-path spends, multisig and other unsupported inputs are skipped. Every distinct recognized input key signing all outputs is included once per output, including joint transactions. This is a history query, with no exclusive scene owner. Core validates transactions in local mode. Hosted mode relies on the provider. The reader checks spent scripts and accepts ALL with or without ANYONECANPAY, plus Taproot DEFAULT. See [Core getblock](https://bitcoincore.org/en/doc/23.0.0/rpc/blockchain/getblock/), [BIP 143](https://bips.dev/143/) and [BIP 341](https://bips.dev/341/).

## The recipient is the spatial path

The chain-independent record has one destination, exposed as `transaction.to`. Its value is the spatial path derived from the credited recipient. Adapters must never accept a separate path supplied by a memo. The sender, output amount in native base units, timestamp and ledger position come from the same transaction and block. Local drafts and transaction records use the same placement and rendering rules.

Bitcoin uses the actual destination bytes inside the output script. These are the 20-byte hash for P2PKH, P2SH and P2WPKH, the 32-byte program for P2WSH and Taproot, or the 33/65-byte key for bare P2PK. The viewer converts those bytes directly to standard Base64. It does not hash the path, convert the printable Bitcoin address to Base64 or try to reverse a hash. Only paths that fit the destination length and Base64 encoding can appear. Different script types can express the same path.

For example, a 20-byte recipient whose Base64 representation is `Box/+0+1/+0+1/+0+1/00000000=` yields `Box/+0+1/+0+1/+0+1`. The viewer removes the existing slash-delimited zero/equal filler or terminal axis filler. A namespace recipient such as `Room/` retains its trailing slash before the filler and requires a matching memo.

The one-way premise assumes no one knows how to spend a deliberately constructed destination. Spatial syntax cannot establish that assumption. The viewer makes no proof-of-burn claim, does not check whether the output was later spent, and retains the historical expression even after a spend. A transaction reorganization can remove it. Amounts represent historical credits in satoshis, not balances or a supply of permanently locked coins. The same joint transaction can appear in multiple sender histories.

### Coordinates in a memo

The recipient may encode just a namespace, leaving more of the available Base64 characters for the name. Both supported chains use the shared [xyz rules](../SPECIFICATION.md#coordinates-in-the-xyz-property). Other adapters only need to expose a valid namespace recipient and its associated memo.

| Field | Example |
| --- | --- |
| Credited 20-byte recipient in standard Base64 | `House/Room/Item//0000000000=` |
| Normalized destination (`transaction.to`) | `House/Room/Item/` |
| UTF-8 memo | `xyz: +125c+2/+50c+1/+250c+1; geometry: cone; color: blue` |
| Canonical instance path inside the renderer | `House/Room/Item/+125c+2/+50c+1/+250c+1` |

The double slash separates the namespace terminator from the filler. The normalized recipient stays the same when a later record moves the object. A nested item also needs a concrete ancestor, such as a separate `House/` record with `xyz: +0+5/+0+4/+0+5`.

On Ethereum, the memo can be plain UTF-8 transaction input or a matching CTNS payload. Bitcoin uses an associated CTNS output. For CTNS, encode the normalized namespace **including its trailing slash** in the destination field, without the memo coordinates. The reader verifies each recipient and reassembles fragments before interpreting the complete memo. The renderer never changes the credited recipient, amount, sender or ledger position.

A namespace memo without `xyz` remains a defaults declaration. Adding `xyz` to a recipient that already contains coordinates is invalid. The namespace still has to fit the chain's recipient encoding. The axes use memo capacity and count toward all applicable fragment and history limits.

### Memo association

The immediately following output may contain one CTNS data push. Its destination field is a consistency check containing the Base64 encoding of the UTF-8 normalized recipient path. The decoded text must match exactly. The data output cannot supply an alternative recipient. Missing or mismatched metadata leaves a concrete spatial output with an empty memo. Explicit tenant references are separate control records and cannot supply geometry.

## Splitting oversized properties across records

A CTNS payload starts with the ASCII bytes `CTNS` and one zero byte, followed by compact UTF-8 JSON. The fields in order are `chain`, `network`, `kind`, `destination`, `memo` and `nonce`. The nonce is a positive safe integer. The reader checks the exact encoding against `JSON.stringify`. The only accepted kinds are `record` and `fragment`. A fragment memo is a JSON string with fields `hash` (lowercase SHA-256 hex), `bytes` (total UTF-8 byte count), `count` (number of chunks), `index` (zero-based) and `data` (Base64 chunk bytes). Every fragment needs its own matching recipient output. Groups are scoped by sender, chain, network, exact recipient script, destination, nonce, digest, size and count. Identical chunks are ignored. Conflicting chunks invalidate unfinished groups. Only a complete, length-checked, digest-checked UTF-8 memo becomes a declaration, at the position of the completing fragment. Missing fragments remain invisible. The completed entry sums the credited amounts in the chain’s smallest unit for distinct accepted fragment indexes. Duplicate chunks add no value. See [composition and inheritance](../SPECIFICATION.md#additive-properties-on-named-declarations).

The 8 MiB history, fragment, combined history and scene safeguards still apply. Encoded metadata and other history consume part of those budgets. Hosted reads bound individual responses to 64 MiB for Bitcoin and 16 MiB for Ethereum.

## Same-network tenant composition

A tenant contributes declarations to a single composed scene. Both shipped adapters recognize a tenant control with a `node: primary` memo. Bitcoin uses a CTNS control containing the canonical compressed sender key. Ethereum uses a nonspatial recipient with the tenant address. Only the active provider can supply tenant histories. Memo text never selects a provider or network.

The viewer reads each distinct direct tenant through the active adapter, pinned to the primary chain, network and tip. It ignores self-references and never follows nested tenants. A mismatched snapshot fails the load. The same date or block selection applies across the scene. A maximum of 64 direct tenant identities and 8 MiB of combined histories applies.

Concrete tenant instances inherit the primary namespace defaults. A tenant cannot redefine those defaults, move a primary object or patch an object claimed by an earlier tenant. Within a tenant, repeated names merge in canonical order. The editor shows primary source and the composed object tree. Local edits and saves do not change either sender's records.

## Adapter boundary

`desktop/chains/index.cjs` registers adapter implementations through `createRegistry`. Bitcoin and Ethereum ship today. Adding a chain requires implementing the contract below and registering it in that file; the service, connection form and tenant reader do not require chain-specific branches.

### Adding a blockchain

1. Implement a read-only provider and adapter. Keep address decoding, sender attribution, memo transport, ordering, reorganization handling and chain limits in that implementation. For a new network on an existing chain, extend the adapter’s settings and network validation if the same rules apply.
2. Add a static import in [the registry](../desktop/chains/index.cjs) as shown below. Install any new package dependencies in the project. The desktop build follows static JavaScript imports automatically. Native binaries, dynamic module discovery and external data files are outside this packaging contract.
3. Test the adapter with deterministic provider responses, including unrelated senders, malformed records, cancellation, stale tips and tenant composition. Follow the [synthetic adapter integration test](../src/desktop/adapterContract.test.ts) to exercise ordered composition through the actual service.

A registration supplies these fields.

- `normalizeSender(value)` accepts supported native input and its own canonical output. Return a nonempty standard Base64 encoding of opaque identity bytes or throw for invalid input. Text identities can use UTF-8 bytes. The address bar always checks for a native sender identifier first. Keep it local and deterministic. Never request signing material.
- `currency` contains `symbol`, `unit` and `decimals`. Bitcoin uses BTC, satoshi and 8. Ethereum uses ETH, wei and 18. The service exposes these values in registry metadata and history. Store transaction amounts as exact unsigned decimal integer strings in the smallest unit. Fragment sums use integer arithmetic. No exchange rate or physics weight is implied.

- `settings(value = {})`: validate connection input and return defaults when omitted. This must be a synchronous, side-effect-free operation; defaults are also used to populate the connection form.
- `validateNetwork(identity)`: validate this chain's network modes/identity. Common validation already checks `{ chain, network, genesis, name }` and looks up the registered chain.
- Validate provider identity, sender evidence and record positions before fragment assembly. Project complete records with the actual recipient and a stable ID.
- `create(config, directory)` constructs the connection adapter. Each adapter has a separate `index/<chain>` directory.
- `ui`: serializable connection metadata: `label`, `fields`, and optional `connectionTitle`, `connectLabel`, `connectionDescription`, `connectionHelp`, `connectionHelpWhen` (provider ID). Each field declares `key`, `label`, optional `ariaLabel`/`placeholder`/`min`, and a `type` of `text`, `number`, `password`, `checkbox`, or `select` with an options array. Defaults come from `settings()`. The form sends those values and the selected chain to the service.

The constructed adapter provides:

- `connect()` → validated network identity;
- `status(signal)` → canonical tip, height, provider and optional peer, synchronization and index metrics;
- `capabilities` → `{ history }`;
- `history(key, expectedTip, signal)` → complete, ordered normalized history, including `chain`, `network` (the normalized genesis identifier), `key`, `tip`, `height` and `entries`;
- `close()` and cancellation-aware reads. The service cancels stale reads when switching adapters.

History entries retain `{ id, block, height, index, output, transaction }`; transactions retain `{ from, to, recipientKind, memo, time, nonce, amount, fee }`. Set `recipientKind` to `spatial` or `tenant` so the viewer never infers identity from key length. The viewer carries the entry ID into diagnostics. A chain without transaction outputs can use output zero. A fragment becomes a single logical entry at completion, before the renderer sees it. Adapter implementations own consensus access, ordering, index/reorg handling, chain transport validation and normalization. The viewer does not supply consensus validation for a new chain automatically.

### Ordering and read-only access

The adapter assigns each record a position in the selected chain. Compare block height first, then transaction index within the block, then output index within the transaction. Use zero for a single output. A network with another ordering model must map its canonical sequence to these nonnegative safe integers. Each completed entry needs a stable ID unique within that sender history. The bundled adapters use the transaction ID and output index together.

- Feed raw records to `sceneHistory` with their positions. It orders a copy of the sender's records before fragment assembly. A fragmented declaration takes the position and time of the record that completes it.
- The chain service rejects repeated IDs, duplicate positions and backward or invalid positions in completed adapter histories. An adapter that assembles its own fragments must order them before assembly.
- Composition follows this order. If height 10 sets blue at time 200 and height 11 sets red at time 190, the result is red.
- The history date filter uses the original UTC timestamps of completed records.

Hosted readers use `read-only-http.cjs` for credential-free HTTPS GET requests under the provider's API path. Redirects are rejected. The Bitcoin providers retain a 64 MiB response limit and Blockscout retains 16 MiB. Local Bitcoin Core uses loopback JSON-RPC over HTTP POST. Its method allowlist contains only `getblockchaininfo`, `getblockhash`, `getblock`, `getconnectioncount`. The check precedes cookie access and transport.

The viewer can still save files, maintain a local index and edit scenes offline. No renderer command signs or submits a transaction. Adapters are trusted code. Run `npm run test:chains` to check transport restrictions and review any new transport or dependency before registration. The source checks flag common bypasses and cannot sandbox an arbitrary adapter.

### Optional name service adapters

No name service is installed. To integrate one later, register it separately in the second argument of `createRegistry`, keyed by the chain ID. For example, a project with a resolver for its `example` chain could register it like this.

```js
const chainAdapter = createRegistry(
  { example: require('./example-registration.cjs') },
  { example: require('./example-name-service.cjs') },
);
```

The service implements two methods.

- `matches(value, scope)` synchronously checks whether the input belongs to a supported naming scheme on that network. This check must stay local. Return exactly `true` to opt in.
- `resolve(value, scope, signal)` resolves the name, honors cancellation and returns `{ chain: scope.chain, network: scope.genesis, sender }`. Return `null` when absent. Report provider failures as errors.

The immutable scope contains `chain`, `network` (the adapter’s network mode) and `genesis` (the stable network ID). Only address-bar input rejected by native sender validation can reach a resolver. A service should recognize a narrow syntax because resolving a name can disclose the query to its provider. Direct sender identifiers, tenant references and refreshes bypass resolution. The viewer rejects foreign network results, validates the returned sender with the chain adapter, and loads ordinary history for that sender. Switching networks cancels the request.

See the [registry tests](../desktop/chains/registry.test.cjs) for a synthetic resolver and failure cases.

### Identity and history transport

Canonical sender identifiers can occupy up to 4,096 Base64 characters. Adapters must accept their own canonical form for tenant and repeated lookups.

The `genesis` field carries a stable network token of 1–256 characters. Use a first character from `A-Z a-z 0-9 _ -` and optionally include `.` or `~` in the remaining characters. Map other formats to a stable URL-safe token. Both shipped adapters retain their original genesis hashes. The same token identifies CTNS records, histories and network checks. Block and transaction IDs follow the adapter’s own validation rules.

Use [sceneHistory](../desktop/chains/scene-history.cjs) to project ordered records. Set `tenant: true` only for verified tenant controls and put the canonical tenant identity in `destination`. The projection marks each transaction with `recipientKind` equal to `tenant` or `spatial`. This avoids confusing a valid Base64 identity with a namespace. A spatial destination must come from the actual credited recipient. The type marker is internal and adds no nsxyzdsl syntax. A custom projection must supply the same fields.

Registration example:

```js
const chainAdapter = createRegistry({
  bitcoin: require('./bitcoin-registration.cjs'),
  ethereum: require('./ethereum-registration.cjs'),
  // anotherchain: require('./anotherchain-registration.cjs'),
});
```

The first registered adapter supplies the initial connection defaults; there is no hard-coded default chain in consumers. Registering more than one adapter displays a chain selector automatically. The test suite registers two fixtures without Bitcoin and also adds a third fixture alongside both production adapters. The third uses 24-byte and 48-byte identities, a non-hex network token, opaque transaction IDs and 27 decimal places. These fixtures are excluded from the shipped registry.

The chain service validates the selected adapter and network before replacing the active connection. Each adapter receives its own index directory. Switching chains starts with the selected adapter’s defaults.


## Provider contract and checks

The Bitcoin adapter selects a provider using the provider ID selected for this session. Both providers implement connect, status, records and close. The provider returns ordered records with sender evidence and a pinned status. Bitcoin script interpretation is shared in bitcoin-senders.cjs. Assembly and the normalized history projection stay in the adapter. New providers do not require changes to nsxyzdsl.

Run `npm test`, `npm run test:chains`, `npm run test:services`, `npm run build` and `npm run test:parity`. Tests use deterministic hosted and Core fixtures. Live availability and completeness remain external dependencies.
