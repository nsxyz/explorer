// Fragment metadata is transport syntax, never nsxyzdsl. Validate before buffering.
function fragmentInfo(memo) {
  const info = JSON.parse(memo);
  if (!info || Object.keys(info).sort().join() !== ['hash','bytes','count','index','data'].sort().join()
    || typeof info.hash !== 'string' || !/^[a-f0-9]{64}$/.test(info.hash)
    || !Number.isSafeInteger(info.bytes) || info.bytes < 1
    || !Number.isSafeInteger(info.count) || info.count < 2 || info.count > info.bytes
    || !Number.isSafeInteger(info.index) || info.index < 0 || info.index >= info.count
    || typeof info.data !== 'string') throw Error('Invalid fragment metadata');
  const data = Buffer.from(info.data, 'base64');
  if (!data.length || data.length > info.bytes || data.toString('base64') !== info.data) throw Error('Invalid fragment data');
  return { ...info, data };
}
module.exports = { fragmentInfo };
