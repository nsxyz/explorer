export function resolveModelUrl(source: string): string {
  const value = source.trim();
  if (!value || value.startsWith('/') || value.includes('\\')) throw Error('Model URL is invalid.');
  if (!/^https?:\/\//i.test(value)) throw Error('Models require a full HTTP(S) URL.');
  const url = new URL(value);
  if (url.username || url.password) throw Error('Model URLs cannot include credentials.');
  if (!['http:', 'https:'].includes(url.protocol)) throw Error('Model URLs require http or https.');
  if (!/\.glb$/i.test(url.pathname)) throw Error('Model URL must reference a .glb file.');
  return url.href;
}
