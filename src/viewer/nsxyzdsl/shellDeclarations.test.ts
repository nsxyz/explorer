import { describe, expect, it } from 'vitest';
import { createSpatialDocument } from '../model/createSpatialDocument';

const scene = (properties: string) => createSpatialDocument(`"Room/+0+4/+0+3/+0+4":"${properties}"`);

describe('box-shell declarations', () => {
  it('applies all six face overrides', () => {
    const properties = 'box-shell: 1d white; box-shell-top: 2c red; box-shell-right: 3c blue; box-shell-bottom: 4c gray; box-shell-left: 5c green; box-shell-front: none; box-shell-back: 6c yellow; observable: true';
    expect(scene(properties).diagnostics).toEqual([]);
    expect(scene(properties).renderNodes).toHaveLength(5);
  });
  it('supports face overrides on references', () => {
    const doc = createSpatialDocument('"Template/+0+4/+0+3/+0+4":"box-shell: 1d white"\n"Copy/+5+4/+0+3/+0+4":"ref: Template; box-shell-front: none"');
    expect(doc.diagnostics).toEqual([]);
    expect(doc.renderNodes).toHaveLength(11);
  });
  it.each(['box-shell-bogus'])('does not accept unknown shell keys: %s', property => {
    const doc = scene(`box-shell: 1d white; ${property}: none`);
    expect(doc.diagnostics.some(d => d.message.includes('unsupported object property'))).toBe(true);
    expect(doc.renderNodes).toHaveLength(6);
  });
  it.each(['box-shell:', 'box-shell: 1d white; box-shell-top:'])('rejects malformed declarations without rendering a partial shell: %s', value => {
    expect(scene(value).diagnostics.length).toBeGreaterThan(0);
    expect(scene(value).renderNodes).toHaveLength(0);
  });
});
