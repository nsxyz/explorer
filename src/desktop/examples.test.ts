import { expect, it } from 'vitest';
import studio from './examples/studio.nsxyz?raw';
import { createSpatialDocument } from '../viewer/model/createSpatialDocument';

it('renders native sculptures and only the two packaged studio models', () => {
  const doc = createSpatialDocument(studio);
  expect(doc.diagnostics).toEqual([]);
  const cards = doc.renderNodes.filter(node => node.content?.kind === 'url');
  expect(cards).toHaveLength(1);
  expect(cards[0].content).toMatchObject({ url: 'https://en.wikipedia.org/wiki/Graphical_user_interface' });
  expect(cards[0].box).toMatchObject({ z: 0.1, width: 1.9, height: 1.9 });
  expect(doc.renderNodes.flatMap(node => node.model ? [node.model.source] : []).sort()).toEqual([
    'https://studio.invalid/pendant.glb', 'https://studio.invalid/vessel.glb',
  ]);
  expect(doc.renderNodes.filter(node => node.geometry.deformationFrames?.length)).toHaveLength(2);
});

const sources = import.meta.glob('./examples/*.nsxyz', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
it.each(['deformations', 'gravity', 'mass', 'contact', 'rotation'])('compiles the offline %s experiment', name => {
  const doc = createSpatialDocument(sources['./examples/' + name + '.nsxyz']);
  expect(doc.diagnostics).toEqual([]);
  expect(doc.renderNodes.some(node => node.model)).toBe(false);
  if (name === 'deformations') {
    expect(doc.renderNodes.some(node => node.geometry.deformationFrames?.length)).toBe(true);
  } else {
    expect(doc.physics?.bodies).toHaveLength(2);
  }
});
