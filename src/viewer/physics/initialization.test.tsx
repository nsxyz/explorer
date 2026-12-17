// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createSpatialDocument } from '../model/createSpatialDocument';
import { SimulationControls } from './SimulationControls';
import { useSimulation } from './useSimulation';
import { Simulation } from './simulation';
const init = vi.hoisted(() => vi.fn());
vi.mock('./engine', () => ({ initializePhysics: init, physicsReady: () => false }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); init.mockReset(); });
const document = createSpatialDocument('"Box/+0+1/+0+1/+0+1":"body: rigid; mass: 2"');
function Harness() { return <SimulationControls runtime={useSimulation(document)}/>; }
it('disables stepping during initialization and offers retry on failure', async () => {
  let reject: (error: Error) => void = () => {};
  init.mockReturnValueOnce(new Promise<void>((_, fail) => { reject = fail; })).mockResolvedValueOnce(undefined);
  render(<Harness/>);
  expect((screen.getByText('Step') as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText('Loading physics…')).toBeTruthy();
  await act(async () => reject(Error('WASM unavailable')));
  expect(screen.getByRole('alert').textContent).toContain('WASM unavailable');
  await act(async () => fireEvent.click(screen.getByText('Retry physics')));
  expect((screen.getByText('Step') as HTMLButtonElement).disabled).toBe(false);
});
it('disposes simulation resources on unmount even if initialization finishes later', async () => {
  let resolve: () => void = () => {};
  init.mockReturnValue(new Promise<void>(done => { resolve = done; }));
  const dispose = vi.spyOn(Simulation.prototype, 'dispose');
  const view = render(<Harness/>);
  view.unmount();
  expect(dispose).toHaveBeenCalledOnce();
  await act(async () => resolve());
});
