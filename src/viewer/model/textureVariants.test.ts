import { describe, it, expect } from 'vitest';
import { resolveTextureVariants, validateTextureSource } from './textureVariants';
import { createSpatialDocument } from './createSpatialDocument';

describe('texture sets', () => {
  it('requires full URLs and preserves URL queries', () => {
    expect(() => resolveTextureVariants('wood.png')).toThrow();
    expect(resolveTextureVariants('https://assets.example/wood.png').map).toBe('https://assets.example/wood.map.png');
    expect(resolveTextureVariants('https://store.example/materials/wood.png')).toEqual({
      map: 'https://store.example/materials/wood.map.png', normalMap: 'https://store.example/materials/wood.normal.png',
      roughnessMap: 'https://store.example/materials/wood.roughness.png', metalnessMap: 'https://store.example/materials/wood.metalness.png',
    });
    expect(resolveTextureVariants('https://other.example/wood.normal.jpg?v=2').map).toBe('https://other.example/wood.map.jpg?v=2');
  });
  it('rejects unsupported protocols, credentials, formats and escaped traversal', () => {
    for (const source of ['wood.png', 'https://assets.example/../wood.png', 'https://assets.example/x%5cwood.png', '../wood.png', '%2e%2e/wood.png', '//host/wood.png', 'file:///wood.png', 'https://user:pass@host/wood.png', 'wood.svg', 'x%5cwood.png']) expect(() => validateTextureSource(source)).toThrow();
  });
  it('inherits texture sets and allows child overrides', () => {
    const source = '"Surface/" : "texture: https://example.org/wood.png"\n"Surface/+0+1/+0+1/+0+1" : "color: white"';
    expect(createSpatialDocument(source).renderNodes[0].material.texture).toBe('https://example.org/wood.png');
    expect(createSpatialDocument(source.replace('color: white', 'texture: https://example.org/stone.webp')).renderNodes[0].material.texture).toBe('https://example.org/stone.webp');
  });
});
