import { describe, expect, it } from 'vitest';
import { createSpatialDocument } from '../model/createSpatialDocument';
import { composeTransactionSources } from '../transactions/composeTransactionSources';
import { moveDeclarationPath, resizeDeclarationPath, rotateDeclarationPath } from './editNsxyzDslSource';
import { parseNsxyzDslDeclaration, parseNsxyzDslDocument } from './parser';

function compile(...lines: string[]) {
  const document = createSpatialDocument(lines.join('\n'));
  expect(document.diagnostics).toEqual([]);
  return document.renderNodes;
}

describe('structural xyz property', () => {
  it('preserves the source and resolves a canonical instance before composition', () => {
    const line = '"Beacon/":"color: blue; xyz: +125c+2/+50c+1/+250c+1"';
    const node = parseNsxyzDslDeclaration(line).value!;
    const explicit = parseNsxyzDslDeclaration('"Beacon/+125c+2/+50c+1/+250c+1":"color: blue"').value!;
    expect(node.source).toBe(line);
    expect(node.path.source).toBe('Beacon/');
    expect(node).toMatchObject({ id: explicit.id, declarationOnly: false, box: explicit.box,
      path: { canonicalPath: explicit.path.canonicalPath }, material: explicit.material });
  });

  it('keeps defaults separate, merges both forms and retains the current box through resets', () => {
    const lines = [
      '"Seat/":"color: green"',
      '"Seat/":"xyz: +0+1/+0+1/+0+1; geometry: sphere; color: blue"',
      '"Seat/+2+1/+0+1/+0+1":"roughness: 0.3"',
      '"Seat/":"color: red"',
    ];
    expect(compile(...lines)).toMatchObject([{ box: { x: 2 }, geometry: { kind: 'sphere' },
      material: { color: 'blue', roughness: 0.3 } }]);
    expect(compile(...lines, '"Seat/":"xyz: +3+1/+0+1/+0+1; color: unset"')).toMatchObject([
      { box: { x: 3 }, material: { color: 'red', roughness: 0.3 } },
    ]);
    expect(compile(...lines, '"Seat/":"xyz: +4+1/+0+1/+0+1; all: unset"')).toMatchObject([
      { box: { x: 4 }, geometry: { kind: 'box' }, material: { color: 'red' } },
    ]);
  });

  it('preserves captured references until ref is explicitly reassigned', () => {
    const lines = ['"Style/":"color: red"', '"Seat/":"ref: Style/; xyz: +0+1/+0+1/+0+1"',
      '"Style/":"color: blue"', '"Seat/":"xyz: +2+1/+0+1/+0+1"'];
    expect(compile(...lines)[0].material.color).toBe('red');
    expect(compile(...lines, '"Seat/+3+1/+0+1/+0+1":"ref: Style/"')[0].material.color).toBe('blue');
  });

  it('uses the same layout for repeated, far-aligned and filled children with explicit overrides', () => {
    const parent = '"Wall/":"xyz: +0+4/+0+3/+0+2; color: green"';
    const defaults = '"Wall/":"color: red; roughness: 0.6"';
    const nodes = compile(defaults, parent, '"Wall/Tile/":"xyz: +0+1/++1/+5d+; repeat: x; color: blue"');
    const explicit = compile(defaults, '"Wall/+0+4/+0+3/+0+2":"color: green"',
      '"Wall/Tile/+0+1/++1/+5d+":"repeat: x; color: blue"');
    expect(nodes).toHaveLength(4);
    expect(nodes.map(n => n.box)).toEqual(explicit.map(n => n.box));
    for (const n of nodes) expect(n.material).toMatchObject({ color: 'blue', roughness: 0.6 });
  });

  it.each(['', 'unset', '+0+1', '+0+1/+0+1/+0+1/+0+1', 'Other/+0+1/+0+1/+0+1',
    '+0+0/+0+1/+0+1', '+01+1/+0+1/+0+1', '+0+1/+0+1/+0+1; xyz: +2+1/+0+1/+0+1'])(
    'rejects invalid xyz %s without altering instance or default history', axes => {
      const parsed = parseNsxyzDslDocument(['"A/":"xyz: +0+1/+0+1/+0+1; color: blue"',
        '"A/":"color: red; xyz: ' + axes + '"', '"A/+2+1/+0+1/+0+1":""', '"A/":""'].join('\n'));
      expect(parsed.ok).toBe(false);
      expect(parsed.value).toHaveLength(3);
      expect(parsed.value![1].material.color).toBe('blue');
      expect(parsed.value![2].material.color).toBeUndefined();
    });

  it.each(['A/+0+1/+0+1/+0+1', '+0+1/+0+1/+0+1', '+A', 'Room/+A/+1/+2/+3'])(
    'rejects a second coordinate source or action target %s', path => {
      expect(parseNsxyzDslDeclaration('"' + path + '":"xyz: +0+1/+0+1/+0+1"').ok).toBe(false);
    });

  it('keeps the recipient unchanged when editing the memo box and rotation', () => {
    const source = '"Seat/" : "color: blue; xyz: +0+1/+0+1/+0+1; metalness: 0.5"';
    const resized = resizeDeclarationPath(moveDeclarationPath(source, 1, 'x', 1), 1, 'z', 2);
    expect(resized).toBe(source.replace('+0+1/+0+1/+0+1', '+1+1/+0+1/+0+3'));
    expect(compile(rotateDeclarationPath(resized, 1, 'y', 90))[0].box).toMatchObject({ x: 1, depth: 3 });
  });

  it('blocks cross-form overrides and admits only the first tenant for a named instance', () => {
    const primary = ['"Room/":"color: green"', '"Room/":"xyz: +0+5/+0+4/+0+4"',
      '"Room/Table/+0+1/+0+1/+0+1":"color: blue"'].join('\n');
    const first = ['"Room/Chair/":"xyz: +1+1/+0+1/+0+1"', '"Room/Chair/+2+1/+0+1/+0+1":"roughness: 0.3"'];
    const result = composeTransactionSources(primary, [
      { declarations: ['"Room/+1+1/+1+1/+1+1":""', '"Room/Table/":"xyz: +2+1/+0+1/+0+1; color: red"', ...first].join('\n') },
      { declarations: '"Room/Chair/":"xyz: +4+1/+0+1/+0+1; color: red"' },
    ]);
    expect(result).toBe([primary, ...first].join('\n'));
    expect(compile(result).find(n => n.namespacePath === 'Room/Chair/')).toMatchObject({
      box: { x: 2 }, material: { color: 'green', roughness: 0.3 },
    });
    const privateRoot = '"Room/":"xyz: +0+5/+0+4/+0+4"';
    expect(composeTransactionSources(privateRoot, [{ declarations: first[0] }])).toBe(privateRoot);
  });
});
