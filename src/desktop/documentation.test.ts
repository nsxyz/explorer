import { expect, it } from 'vitest';
import readme from '../../README.md?raw';
import vision from '../../docs/project-vision.md?raw';
import announcement from '../../docs/announcement.md?raw';
import specification from '../../SPECIFICATION.md?raw';
import { SUPPORTED_OBJECT_PROPERTIES } from '../viewer/nsxyzdsl/objectDeclarationParser';
import { createSpatialDocument } from '../viewer/model/createSpatialDocument';

function scenes(markdown: string) {
  return Array.from(markdown.matchAll(/^```nsxyzdsl\r?\n([\s\S]*?)^```/gm), match => {
    const document = createSpatialDocument(match[1]);
    expect(document.diagnostics).toEqual([]);
    return document.renderNodes;
  });
}

it('documents every supported property in the specification index', () => {
  const index = specification.split('## Property index')[1].split('\n## ')[0];
  const keys = index.split('\n').filter(line => line.startsWith('| '))
    .flatMap(line => Array.from(line.split('|')[2].matchAll(/`([^`]+)`/g), match => match[1]));
  expect(keys.sort()).toEqual([...SUPPORTED_OBJECT_PROPERTIES, 'xyz'].sort());
});

it('renders the first two README exercises offline', () => {
  const [first, second, memoBox] = scenes(readme);
  expect(memoBox).toMatchObject([{ box: first[0].box, geometry: first[0].geometry, material: first[0].material }]);
  expect(first).toMatchObject([{ geometry: { kind: 'box' }, material: { color: 'blue' } }]);
  expect(second).toHaveLength(2);
  expect(second[1]).toMatchObject({ geometry: { kind: 'sphere' }, material: { color: 'orange' } });
});

it('renders the forum and grammar examples as single composed objects', () => {
  expect(scenes(announcement)[0]).toMatchObject([
    { box: { x: 2 }, geometry: { kind: 'cone' }, material: { color: 'orange' } },
  ]);
  expect(scenes(specification.split('## Property index')[0])[0]).toMatchObject([
    { box: { x: 2 }, geometry: { kind: 'cylinder' }, material: { color: 'blue', roughness: 0.3 } },
  ]);
});

it('renders the documented xyz examples with equivalent placement and inherited color', () => {
  const section = specification.split('## Coordinates in the xyz property')[1].split('\n## ')[0];
  const [equivalent, moved] = scenes(section);
  expect(equivalent).toMatchObject([{ box: { x: 1.25, y: 0.5, z: 2.5 }, geometry: { kind: 'cone' }, material: { color: 'blue' } }]);
  expect(moved).toMatchObject([{ box: { x: 2 }, geometry: { kind: 'cone' }, material: { color: 'green' } }]);
});

it('renders the project vision example and keeps payment details out of the forum post', () => {
  expect(scenes(vision)[0]).toContainEqual(expect.objectContaining({
    geometry: expect.objectContaining({ kind: 'cone' }),
    material: expect.objectContaining({ color: 'blue' }),
  }));
  expect(announcement).not.toMatch(/bc1q[a-z0-9]{30,}|0x[0-9a-f]{40}/i);
});
