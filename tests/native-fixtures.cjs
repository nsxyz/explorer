// Synthetic bytes for reader tests only.
const { createHash } = require('node:crypto');
const sender = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const key = Buffer.from(sender,'hex').toString('base64');
const vin = [{ prevout: { scriptPubKey: { hex: '5120'+sender.slice(2) } }, txinwitness: ['11'.repeat(64)] }];
function record({ chain, network, kind, destination, memo, nonce }) {
  return Buffer.from('CTNS\0'+JSON.stringify({ chain, network, kind, destination, memo, nonce }));
}
function fragments(input, size = 400) {
  const data = Buffer.from(input.memo), bytes = data.length, count = Math.ceil(bytes/size);
  const hash = createHash('sha256').update(data).digest('hex');
  return Array.from({length:count}, (_,index) => record({...input,kind:'fragment',memo:JSON.stringify({
    hash,bytes,count,index,data:data.subarray(index*size,(index+1)*size).toString('base64')
  })}));
}
module.exports = { sender, key, vin, record, fragments };
function payment(payload, value = 0.00001234) {
  const path = Buffer.from(JSON.parse(payload.subarray(Buffer.byteLength('CTNS\0'))).destination,'base64').toString();
  const raw = (path + '/').padEnd(43,'0') + '=';
  if (raw.length !== 44 || Buffer.from(raw,'base64').toString('base64') !== raw) throw Error('Invalid fixture destination');
  return { value, scriptPubKey: { hex: '0020' + Buffer.from(raw,'base64').toString('hex') } };
}
module.exports.payment = payment;
