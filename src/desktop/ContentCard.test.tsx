// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ContentCardBody, safeContentUrl } from './ContentCard';
afterEach(cleanup);
it('renders literal text offline without treating markup as HTML', () => {
  const text = '<script>alert(1)</script>\nA second line';
  const { container } = render(<ContentCardBody content={{ kind: 'text', text, diagnostics: [] }}/>);
  expect(container.textContent).toBe(text); expect(container.querySelector('script,iframe,img')).toBeNull();
});
it('only loads a sandboxed page on request and allows unloading it', () => {
  const openContent = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(window, 'desktop', { value: { openContent }, configurable: true });
  const { container } = render(<ContentCardBody content={{ kind: 'url', url: 'https://example.com/', diagnostics: [] }}/>);
  expect(container.querySelector('iframe')).toBeNull();
  fireEvent.click(screen.getByText('Load page'));
  const frame = container.querySelector('iframe')!;
  expect(frame.getAttribute('src')).toBe('https://example.com/');
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-forms');
  expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
  fireEvent.click(screen.getByText('Open in browser ↗')); expect(openContent).toHaveBeenCalledWith('https://example.com/');
  fireEvent.click(screen.getByText('Unload')); expect(container.querySelector('iframe')).toBeNull();
});
it('refuses privileged and credential-bearing URLs even if a node reaches the renderer', () => {
  for (const url of ['nsxyz-explorer://viewer/desktop.html','file:///tmp/a','javascript:alert(1)','https://user:pass@example.com']) expect(safeContentUrl(url)).toBeUndefined();
  render(<ContentCardBody content={{ kind: 'url', url: 'nsxyz-explorer://viewer/desktop.html', diagnostics: [] }}/>);
  expect(screen.queryByText('Load page')).toBeNull(); expect(screen.queryByText('Open in browser ↗')).toBeNull();
});
