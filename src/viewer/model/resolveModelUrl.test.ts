import { describe, expect, it } from 'vitest';
import { resolveModelUrl } from './resolveModelUrl';

describe('resolveModelUrl', () => {
  it('preserves absolute remote URLs', () => {
    expect(resolveModelUrl('https://cdn.example/chair.glb?version=2')).toBe('https://cdn.example/chair.glb?version=2');
  });
  it('requires full URLs for remote models and variants', () => {
    for (const file of ['specimen.glb', 'specimen.standard.glb', 'specimen.preview.glb', 'specimen.detail.glb', 'furniture/chair.glb?v=2#mesh']) {
      expect(() => resolveModelUrl(file)).toThrow(/full HTTP/);
    }
  });
  it.each(['../secret.glb', '%2e%2e/secret.glb', '/chair.glb', '//evil.example/chair.glb'])(
    'rejects non-HTTP paths: %s', source => {
      expect(() => resolveModelUrl(source)).toThrow();
    },
  );
  it.each(['../secret.glb', '..\\secret.glb', 'https://[invalid]/chair.glb', 'https://user:pass@host/chair.glb', 'https:chair.glb', 'data:model/gltf-binary,x', '//evil.example/chair.glb', 'file:///tmp/a.glb', 'blob:local', 'https://models.example/chair.gltf'])('rejects unsafe or unsupported source %s', (source) => {
    expect(() => resolveModelUrl(source)).toThrow();
  });
});
