import { describe, expect, it } from 'vitest';
import { modelVariantSource, originalModelSource, resolveModelVariants } from './modelVariants';
import { createSpatialDocument } from './createSpatialDocument';

describe('automatic model variants', () => {
  it.each(['https://models.example/chair.glb', 'https://models.example/chair.standard.glb', 'https://models.example/chair.preview.glb', 'https://models.example/chair.detail.glb'])(
    'resolves the prepared siblings of %s', source => {
      expect(resolveModelVariants({ source })).toEqual({ source: source === 'https://models.example/chair.glb' ? 'https://models.example/chair.standard.glb' : source, previewSource: 'https://models.example/chair.preview.glb', detailSource: 'https://models.example/chair.detail.glb' });
    },
  );
  it('preserves directories, URL parameters and fragments', () => {
    expect(modelVariantSource('https://example.com/models.v2/Chair.GLB?v=2#part', 'detail')).toBe('https://example.com/models.v2/Chair.detail.glb?v=2#part');
    expect(modelVariantSource('http://example.org/chair.standard.glb', 'preview')).toBe('http://example.org/chair.preview.glb');
  });
  it('normalizes HTTP and HTTPS URLs while preserving query strings and fragments', () => {
    expect(resolveModelVariants({ source: 'https://models.example/chair.glb?reference=other.detail.glb' }).source).toBe('https://models.example/chair.standard.glb?reference=other.detail.glb');
    for (const prefix of ['https://example.com/models/', 'http://example.org/']) {
      expect(resolveModelVariants({ source: prefix + 'Chair.GLB?v=2#part' }).source).toBe(prefix + 'Chair.standard.glb?v=2#part');
    }
  });
  it('preserves explicit variants independently', () => {
    expect(resolveModelVariants({ source: 'https://models.example/chair.glb', previewSource: 'https://models.example/custom.glb' })).toEqual({ source: 'https://models.example/chair.standard.glb', previewSource: 'https://models.example/custom.glb', detailSource: 'https://models.example/chair.detail.glb' });
  });
  it('infers from the final inherited source without changing declarations', () => {
    const document = createSpatialDocument('"Chair/":"model: https://models.example/chair.glb; model-preview: https://models.example/custom.glb"\n"Chair/+0+1/+0+1/+0+1":"model: https://models.example/table.glb"');
    const model = document.renderNodes[0].model!;
    expect(resolveModelVariants(model)).toMatchObject({ source: 'https://models.example/table.standard.glb', previewSource: 'https://models.example/table.preview.glb', detailSource: 'https://models.example/table.detail.glb' });
    expect(model.previewSource).toBeUndefined();
    expect(model.source).toBe('https://models.example/table.glb');
  });
});

it.each(['https://models.example/chair.glb', 'https://models.example/chair.standard.glb', 'https://models.example/chair.preview.glb', 'https://models.example/chair.detail.glb'])(
  'resolves the original of %s', source => {
    expect(originalModelSource(source + '?v=1#mesh')).toBe('https://models.example/chair.glb?v=1#mesh');
  },
);
