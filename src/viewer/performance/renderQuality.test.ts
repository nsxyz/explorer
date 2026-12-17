import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultQuality, initialQuality, isRenderQuality } from './renderQuality';
afterEach(() => vi.unstubAllGlobals());
describe('quality and selected model residency', () => {
  it('uses conservative capability defaults', () => {
    expect(defaultQuality(undefined, undefined, true)).toBe('balanced');
    expect(defaultQuality(4, 8)).toBe('balanced');
    expect(defaultQuality(8, 4)).toBe('balanced');
    expect(defaultQuality()).toBe('balanced');
    expect(defaultQuality(2, 8, true)).toBe('balanced');
    expect(defaultQuality(2, 2)).toBe('low');
    expect(defaultQuality(1, 8)).toBe('low');
    expect(defaultQuality(8, 2)).toBe('balanced');
    expect(isRenderQuality('ultra')).toBe(false);
  });
  it('uses device limits without consulting a saved viewer override', () => {
    const read = vi.fn(() => 'high');
    vi.stubGlobal('localStorage', { getItem: read });
    vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 8 });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(initialQuality()).toBe('balanced');
    expect(read).not.toHaveBeenCalled();
  });
});
