// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const fixture = `"Display/+0+3/+0+2/+0+2":"box-shell: 1d white"
"Display/Mosaic/+0+4d/+0+4d/+0+1c":"surface: bottom; model: https://models.example/mosaic.glb; repeat: x,y; repeat-edge: clip"
"Display/Column/+1+4d/+0+1/+1+4d":"color: blue"
"Display/Slot/+1+4d/+0+1/+0+4d":"operation: subtraction"`;
import { createSpatialDocument } from '../model/createSpatialDocument';
import { definitionTree } from './definitionTree';
import { NsxyzDslTreeView } from './NsxyzDslTreeView';

afterEach(() => { cleanup(); });

it('keeps the synthetic display at one row per authored declaration', () => {

  const document = createSpatialDocument(fixture);
  const entries = definitionTree(document.nodes);
  const count = fixture.split('\n').filter(line => line.trim()).length;
  expect(entries).toHaveLength(1);
  expect(entries[0].children).toHaveLength(count - 1);
  const { container } = render(<NsxyzDslTreeView document={document} />);
  expect(container.querySelectorAll('.nsxyzdsl-tree-row')).toHaveLength(count);
  for (const name of ['Mosaic', 'Column', 'Slot']) {
    expect(screen.getAllByText(name)).toHaveLength(1);
  }
  expect(container.querySelector('.nsxyzdsl-definition-details')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
  expect(container.querySelectorAll('.nsxyzdsl-tree-row')).toHaveLength(count);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Column' } });
  expect(container.querySelectorAll('.nsxyzdsl-tree-row')).toHaveLength(2);
  expect(screen.getByText('Column')).toBeTruthy();
});

it('maps generated selections to their owner and reveals selectable instances on demand', () => {

  const document = createSpatialDocument(fixture);
  const entry = definitionTree(document.nodes)[0].children.find(entry => entry.name === 'Mosaic')!;
  const generated = entry.members.find(node => node.id !== entry.node.id && !node.metadata?.attachmentFrame && !node.metadata?.cellFrame)!;
  expect(generated).toBeTruthy();
  expect(entry.node.model).toBeDefined();
  expect(entry.node.metadata?.attachmentFrame).toBeFalsy();
  const onSelectNode = vi.fn();
  const { container, rerender } = render(<NsxyzDslTreeView document={document} onSelectNode={onSelectNode} />);
  fireEvent.click(screen.getByText('Mosaic').closest('button')!);
  expect(onSelectNode).toHaveBeenCalledWith(entry.node.id);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Column' } });
  rerender(<NsxyzDslTreeView document={document} selectedNodeId={generated.id} onSelectNode={onSelectNode} />);
  expect(screen.getByText('Mosaic').closest('button')?.getAttribute('aria-current')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Details for Mosaic' }));
  const selected = container.querySelector('.nsxyzdsl-definition-details button[aria-current="true"]')!;
  fireEvent.click(selected);
  expect(onSelectNode).toHaveBeenCalledWith(generated.id);
});

it('keeps boolean relationships behind details while tools remain authored entries', () => {

  const document = createSpatialDocument(`"Base/+0+4/+0+4/+0+4" : "color: red"
"Cut/+1+2/+1+2/+1+2" : "operation: subtraction"`);
  const onSelectNode = vi.fn();
  render(<NsxyzDslTreeView document={document} onSelectNode={onSelectNode} />);
  expect(screen.queryByText(/Boolean composition/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Details for Base' }));
  const summary = screen.getByText(/Boolean composition/);
  fireEvent.click(summary);
  fireEvent.click(within(summary.parentElement!).getByRole('button', { name: 'subtraction · Cut' }));
  expect(onSelectNode).toHaveBeenCalledWith(document.csgExpressions[0].operations[0].tool.id);
});

it('uses friendly surface and instance names while retaining selection IDs', () => {

  const document = createSpatialDocument(fixture);
  const onSelectNode = vi.fn();
  const { container } = render(<NsxyzDslTreeView document={document} onSelectNode={onSelectNode} />);
  fireEvent.click(screen.getByRole('button', { name: 'Details for Display' }));
  expect(screen.getByRole('button', { name: 'Floor · surface' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Details for Mosaic' }));
  const buttons = [...container.querySelectorAll<HTMLButtonElement>('.nsxyzdsl-definition-details ul button')];
  const instance = buttons.find(button => button.textContent === 'Instance 1 · Floor')!;
  expect(instance).toBeTruthy();
  expect(buttons.every(button => !button.textContent?.includes('#'))).toBe(true);
  const owner = definitionTree(document.nodes)[0].children.find(entry => entry.name === 'Mosaic')!;
  const target = owner.members.find(node => node.namespacePath === instance.title || node.id === instance.title)!;
  fireEvent.click(instance);
  expect(onSelectNode).toHaveBeenCalledWith(target.id);
});
