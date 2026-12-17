function spatialPath(bytes) {
  const raw = bytes.toString('base64');
  const destination = raw.replace(/\/[0=]+$/, '').replace(/(\+\d+[dcm]?\+[1-9]\d*?[dcm]?)0*=$/, '$1');
  if (/^[A-Za-z0-9][A-Za-z0-9+]*(?:\/[A-Za-z0-9][A-Za-z0-9+]*)*\/$/.test(destination) && raw.includes('//0')) return destination;
  return /(?:^|\/)(?:\+(?:\d+[dcm]?)?\+(?:\d+[dcm]?)?\/){2}\+(?:\d+[dcm]?)?\+(?:\d+[dcm]?)?$/.test(destination)
    ? destination : null;
}
module.exports = { spatialPath };
