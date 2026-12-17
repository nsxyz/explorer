import { describe, expect, it } from 'vitest';
import { createSpatialDocument } from '../model/createSpatialDocument';
import { createNsxyzDslDeclarationParser, parseNsxyzDslDocument } from './parser';
import { canEditDeclarationLine, moveDeclarationPath, updateDeclarationProperty } from './editNsxyzDslSource';

const compile = (source: string) => {
  const document = createSpatialDocument(source);
  expect(document.diagnostics).toEqual([]);
  return document;
};
const named = (source: string, path: string) => compile(source).renderNodes.find(node => node.namespacePath === path)!;

describe('additive local properties on named declarations', () => {
  it('keeps one object, carries omitted properties and replaces all coordinates and explicit values', () => {
    const source = '"Chair/+0+1/+0+1/+0+1":"color: blue; roughness: 0.2; rotation: 0,30,0"\n"Chair/+2+3/+4+2/+5+1":"color: red; roughness: 0.3"';
    const doc = compile(source);
    expect(doc.renderNodes).toHaveLength(1);
    const chair = doc.renderNodes[0];
    expect(chair.material.color).toBe('red'); expect(chair.material.roughness).toBe(0.3);
    expect(chair.box.source).toBe('+2+3/+4+2/+5+1');
    expect(chair.transform.rotation[1]).toBeCloseTo(Math.PI / 6);
  });

  it('merges namespace defaults independently and preserves explicit child overrides', () => {
    const source = '"Room/":"color: red; roughness: 0.2"\n"Room/":"metalness: 0.4"\n"Room/+0+4/+0+4/+0+4":""\n"Room/Chair/+0+1/+0+1/+0+1":"color: blue"\n"Room/Chair/+1+1/+0+1/+0+1":""';
    const chair = named(source, 'Room/Chair/');
    expect(chair.material).toMatchObject({ color: 'blue', roughness: 0.2, metalness: 0.4 });
  });

  it('uses last explicit values within a line, including rotation and content aliases', () => {
    const object = named('"Card/+0+1/+0+1/+0+1":"color: red; color: blue; rotation: 0,20,0; rotate: 0,40,0; content-kind: text; content-text-uri: Old; content-text: New"', 'Card/');
    expect(object.material.color).toBe('blue'); expect(object.transform.rotation[1]).toBeCloseTo(40 * Math.PI / 180);
    expect(object.content).toMatchObject({ kind: 'text', text: 'New' });
  });

  it('leaves anonymous declarations independent', () => {
    const doc = compile('"+0+1/+0+1/+0+1":"color: red"\n"+0+1/+0+1/+0+1":"roughness: 0.4"');
    expect(doc.renderNodes).toHaveLength(2);
    expect(doc.renderNodes[1].material.color).toBeUndefined();
  });

  it('unset removes only the local override and restores inherited defaults', () => {
    const source = '"Chair/":"color: green; roughness: 0.2"\n"Chair/+0+1/+0+1/+0+1":"color: red; metalness: 0.8"\n"Chair/+1+1/+0+1/+0+1":"color: unset"';
    expect(named(source, 'Chair/').material).toMatchObject({ color: 'green', roughness: 0.2, metalness: 0.8 });
    expect(named(source + '\n"Chair/+1+1/+0+1/+0+1":"metalness: unset"', 'Chair/').material.metalness).toBeUndefined();
  });

  it('all: unset clears local properties and ref while retaining coordinates and inherited defaults', () => {
    const source = '"Prototype/":"geometry: sphere; color: blue"\n"Chair/":"color: green"\n"Chair/+0+1/+0+1/+0+1":"ref: Prototype/; roughness: 0.2; rotation: 0,30,0"\n"Chair/+2+1/+0+1/+0+1":"all: unset; metalness: 0.4"';
    const chair = named(source, 'Chair/');
    expect(chair.geometry.kind).toBe('box'); expect(chair.material.color).toBe('green');
    expect(chair.material.roughness).toBeUndefined(); expect(chair.material.metalness).toBe(0.4);
    expect(chair.transform.rotation).toEqual([0,0,0]); expect(chair.box.x).toBe(2);
  });

  it('unset works within a declaration and through aliases, with subsequent explicit values taking precedence', () => {
    const chair = named('"Chair/+0+1/+0+1/+0+1":"color: red; rotate: 0,30,0"\n"Chair/+0+1/+0+1/+0+1":"rotation: unset; color: unset; color: blue"', 'Chair/');
    expect(chair.material.color).toBe('blue'); expect(chair.transform.rotation).toEqual([0,0,0]);
  });

  it('retains immutable parser snapshots and source line provenance', () => {
    const lines = ['"Chair/+0+1/+0+1/+0+1":"color: red"', '"Chair/+2+1/+0+1/+0+1":"roughness: 0.3"'];
    const parsed = parseNsxyzDslDocument(lines.join('\n'));
    expect(parsed.ok).toBe(true);
    expect(parsed.value![0].material.roughness).toBeUndefined();
    expect(parsed.value![1].material).toMatchObject({ color: 'red', roughness: 0.3 });
    expect(parsed.value![1].source).toBe(lines[1]); expect(parsed.value![1].lineNumber).toBe(2);
  });

  it('rejects malformed resets and does not poison later patches', () => {
    const parse = createNsxyzDslDeclarationParser();
    expect(parse('"A/+0+1/+0+1/+0+1":"color: red"', 1).ok).toBe(true);
    expect(parse('"A/+0+1/+0+1/+0+1":"all: initial"', 2).ok).toBe(false);
    expect(parse('"A/+0+1/+0+1/+0+1":"unknown: unset"', 3).ok).toBe(false);
    expect(parse('"A/+0+1/+0+1/+0+1":"roughness: 0.2"', 4).value!.material.color).toBe('red');
  });

  it('keeps body properties through mass-only edits and actions as separate records', () => {
    const source = '"Block/+0+1/+0+1/+0+1":"body: rigid; mass: 1; color: blue"\n"Block/+2+1/+0+1/+0+1":"mass: 2"\n"+Block":"action: force; vector: 1,0,0; duration: 1"\n"+Block":"action: force; vector: 2,0,0; duration: 1"';
    const doc = compile(source);
    expect(doc.physics?.bodies).toHaveLength(1); expect(doc.physics?.bodies[0].mass).toBe(2);
    expect(doc.physics?.bodies[0].actions).toHaveLength(2); expect(doc.renderNodes[0].material.color).toBe('blue');
    expect(canEditDeclarationLine(source, 2)).toBe(true);
    const edited = updateDeclarationProperty(moveDeclarationPath(source, 2, 'x', 1), 2, 'mass', '3');
    expect(compile(edited).physics?.bodies[0].mass).toBe(3); expect(compile(edited).renderNodes[0].box.x).toBe(3);
  });

  it('supports dependent model, content, light and repeat updates without repeating their enabling properties', () => {
    const source = '"Model/+0+1/+0+1/+0+1":"model: https://example.com/chair.glb; model-fit: stretch"\n"Model/+2+1/+0+1/+0+1":"model-align: floor"\n"Card/+0+1/+0+1/+0+1":"content-kind: text; content-text: Before"\n"Card/+0+1/+0+1/+0+1":"content-text: After"\n"Light/+0+1/+0+1/+0+1":"light-source: point; light-color: blue"\n"Light/+0+1/+0+1/+0+1":"light-intensity: 20"';
    const doc = compile(source);
    expect(doc.renderNodes.find(n => n.namespacePath === 'Model/')?.model).toMatchObject({ source: 'https://example.com/chair.glb', fit: 'stretch', align: 'floor' });
    expect(doc.renderNodes.find(n => n.namespacePath === 'Card/')?.content).toMatchObject({ kind: 'text', text: 'After' });
    expect(doc.nodes.find(n => n.namespacePath === 'Light/')?.light).toMatchObject({ intensity: 20, color: 'blue' });
    const repeated = compile('"Room/+0+4/+0+2/+0+2":""\n"Room/Slat/+0+1/+0+1/+0+1":"repeat: x; color: blue"\n"Room/Slat/+0+1/+0+1/+0+1":"repeat-gap: 1"');
    expect(repeated.renderNodes).toHaveLength(2); expect(repeated.renderNodes.every(n => n.material.color === 'blue')).toBe(true);
  });

  it('preserves shell shorthand/longhand order across patches', () => {
    const doc = compile('"Room/+0+4/+0+3/+0+4":"box-shell: 1d red; box-shell-top: none"\n"Room/+0+4/+0+3/+0+4":"box-shell-left: 2d blue"');
    expect(doc.renderNodes).toHaveLength(5);
    expect(doc.renderNodes.some(n => n.material.color === 'blue')).toBe(true);
  });
});

describe('reference snapshots across property patches', () => {
  const prefix = '"Style/":"color: red; roughness: 0.2"\n"Seat/+0+1/+0+1/+0+1":"ref: Style/"\n"Style/":"color: blue; roughness: 0.8"';
  it('keeps the original reference position when updating coordinates or other properties', () => {
    const seat = named(prefix + '\n"Seat/+2+1/+0+1/+0+1":"metalness: 0.4"', 'Seat/');
    expect(seat.material).toMatchObject({ color: 'red', roughness: 0.2, metalness: 0.4 });
  });
  it('explicitly reassigning ref refreshes the target snapshot', () => {
    const seat = named(prefix + '\n"Seat/+2+1/+0+1/+0+1":"ref: Style/"', 'Seat/');
    expect(seat.material).toMatchObject({ color: 'blue', roughness: 0.8 });
  });
  it('unset of an explicit override falls back to the captured reference', () => {
    const source = prefix.replace('ref: Style/"', 'ref: Style/; color: yellow"') + '\n"Seat/+2+1/+0+1/+0+1":"color: unset"';
    expect(named(source, 'Seat/').material.color).toBe('red');
  });
  it('retains the child set and properties of a referenced compound through later patches', () => {
    const source = '"Template/":"color: red"\n"Template/Leg/+0+1/+0+1/+0+1":""\n"Copy/+0+2/+0+2/+0+2":"ref: Template/"\n"Template/Leg/+1+1/+0+1/+0+1":"color: blue"\n"Template/New/+2+1/+0+1/+0+1":""\n"Copy/+3+2/+0+2/+0+2":"roughness: 0.4"';
    const doc = compile(source);
    expect(doc.renderNodes.filter(n => n.namespacePath?.startsWith('Copy/'))).toHaveLength(1);
    expect(doc.renderNodes.find(n => n.namespacePath === 'Copy/Leg/')?.material.color).toBe('red');
  });
});

describe('editor updates on accumulated declarations', () => {
  it('writes explicit edits after resets and removes duplicate local values', () => {
    const source = '"A/+0+1/+0+1/+0+1":"color: red; color: blue; all: unset"';
    const updated = updateDeclarationProperty(source, 1, 'color', 'green');
    expect(named(updated, 'A/').material.color).toBe('green');
    expect(updated.match(/color:/g)).toHaveLength(1);
  });
  it('clearing a property in the inspector emits unset and restores the namespace default', () => {
    const source = '"A/":"color: green"\n"A/+0+1/+0+1/+0+1":"color: red"\n"A/+1+1/+0+1/+0+1":"roughness: 0.4"';
    const updated = updateDeclarationProperty(source, 3, 'color', '');
    expect(updated).toContain('color: unset');
    expect(named(updated, 'A/').material).toMatchObject({ color: 'green', roughness: 0.4 });
  });
});
