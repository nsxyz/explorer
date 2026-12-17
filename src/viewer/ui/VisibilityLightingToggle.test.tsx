// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { setVisibilityLighting } from '../scene/visibilityLighting';
import { VisibilityLightingToggle } from './VisibilityLightingToggle';

afterEach(() => { cleanup(); setVisibilityLighting(true); });

it('starts on and synchronizes across controls and document remounts', () => {
  const view = render(<><VisibilityLightingToggle /><VisibilityLightingToggle /></>);
  const buttons = screen.getAllByRole('button', { name: 'Visibility lighting' });
  expect(buttons.every(button => button.getAttribute('aria-pressed') === 'true')).toBe(true);
  fireEvent.click(buttons[0]);
  expect(buttons.every(button => button.getAttribute('aria-pressed') === 'false')).toBe(true);
  view.rerender(<VisibilityLightingToggle key="another-document" />);
  expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
});
