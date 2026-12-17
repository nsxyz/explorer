// Bitcoin consensus: MAX_BLOCK_WEIGHT / WITNESS_SCALE_FACTOR. Output scripts are
// non-witness bytes. This is a conservative upper bound, NOT a publishable memo
// allowance: block/transaction overhead consumes weight too. Core validates the
// full transaction and block. Relay/datacarrier policy is separate and may vary.
// https://github.com/bitcoin/bitcoin/blob/v30.0/src/consensus/consensus.h
const MAX_BASE_BLOCK_BYTES = 4_000_000 / 4;
function dataOutput(hex) {
  if (typeof hex !== 'string' || hex.length > MAX_BASE_BLOCK_BYTES * 2 || !/^(?:[a-f0-9]{2})+$/i.test(hex)) return null;
  const script = Buffer.from(hex, 'hex');
  if (script[0] !== 0x6a || script.length < 2) return null;
  let offset = 2, length = script[1];
  if (length === 76) { if (script.length < 3) return null; length = script[2]; offset = 3; }
  else if (length === 77) { if (script.length < 4) return null; length = script.readUInt16LE(2); offset = 4; }
  else if (length === 78) { if (script.length < 6) return null; length = script.readUInt32LE(2); offset = 6; }
  else if (length > 75) return null;
  return offset + length === script.length ? script.subarray(offset) : null;
}
module.exports = { dataOutput, MAX_BASE_BLOCK_BYTES };
