// @vitest-environment jsdom
import type { ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createSpatialDocument } from '../model/createSpatialDocument';
import { NsxyzDslDrawer } from './NsxyzDslDrawer';
afterEach(() => { cleanup(); localStorage.clear(); });
it('switches between the object, source and problems tabs', () => {
  const props: ComponentProps<typeof NsxyzDslDrawer> = {
    appMode: 'editor', isOpen: true, document: createSpatialDocument(''),
    mappedTransactionSource: '', hasRemoteBaseline: false, hasAuthoringEdits: false,
    authoringChangeSummary: { added: 0, removed: 0 },
    source: '', rejectedTransactions: [],
    selectionPath: [], selectedNodeCanEdit: false, linearStepChoice: 'auto', rotationStep: 1,
    onChange: vi.fn(),
    onModeChange: vi.fn(),
    onResetToRemote: vi.fn(),
    onClearSelection: vi.fn(),
    onMoveNode: vi.fn(),
    onResizeNode: vi.fn(),
    onRotateNode: vi.fn(),
    onPathNodeSelect: vi.fn(),
    onNodePropertyChange: vi.fn(),
    onLinearStepChoiceChange: vi.fn(),
    onRotationStepChange: vi.fn(),
  };
  const view = render(<NsxyzDslDrawer {...props} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Problems' }));
  expect(screen.getByRole('tab', { name: 'Objects' })).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Problems' })).toBeTruthy();
  view.rerender(<NsxyzDslDrawer {...props} sourceOpenRequest={1} />);
  expect(screen.getByRole('tab', { name: 'Source' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByRole('tab', { name: 'Objects' }));
  view.rerender(<NsxyzDslDrawer {...props} sourceOpenRequest={2} />);
  expect(screen.getByRole('tab', { name: 'Source' }).getAttribute('aria-selected')).toBe('true');
});
