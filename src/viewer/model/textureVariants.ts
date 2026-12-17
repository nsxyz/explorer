import localTextureCatalog from '../textures/catalog.json';
export const textureSlots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap'] as const;
export type TextureSlot = typeof textureSlots[number];
const suffixes = { map: 'map', normalMap: 'normal', roughnessMap: 'roughness', metalnessMap: 'metalness' };

/** Only catalog entries and full remote URLs can supply a texture. */
export function validateTextureSource(source: string): string {
  const value = source.trim();
  if (value.startsWith('local:')) {
    if (!Object.hasOwn(localTextureCatalog, value.slice(6))) throw Error(`Unknown local texture "${value.slice(6)}".`);
    return value;
  }
  if (!value || value.startsWith('/') || value.includes('\\')) throw Error('Invalid texture source.');
  if (!/^https?:\/\//i.test(value)) throw Error('Textures require a full HTTP(S) URL or a built-in texture name.');
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error('Textures require credential-free HTTP(S) URLs.');
  const path = decodeURIComponent(value.split(/[?#]/, 1)[0]);
  if (path.split('/').includes('..') || path.includes('\\')) throw Error('Texture URLs cannot contain traversal segments.');
  if (!/\.(png|jpe?g|webp)$/i.test(url.pathname)) throw Error('Texture source must end in .png, .jpg, .jpeg, or .webp.');
  return url.href;
}
export function resolveTextureVariants(source: string): Record<TextureSlot, string> {
  const value = validateTextureSource(source);
  if (value.startsWith('local:')) throw Error('Local textures must resolve through the bundled library.');
  const url = new URL(value);
  return Object.fromEntries(textureSlots.map(slot => {
    const sibling = new URL(url);
    sibling.pathname = sibling.pathname.replace(/(?:\.(?:map|normal|roughness|metalness))?(\.(?:png|jpe?g|webp))$/i, `.${suffixes[slot]}$1`);
    return [slot, sibling.href];
  })) as Record<TextureSlot, string>;
}
