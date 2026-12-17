// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NetworkControls, type NodeStatus } from './NetworkControls';
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('renders registered connection fields and configures the selected chain without Bitcoin defaults', async () => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  const status: NodeStatus = {
    state: 'idle', config: { endpoint: 'alpha://local' }, network: { chain: 'alpha', name: 'No network selected', genesis: '' },
    chains: [
      { chain: 'alpha', label: 'Alpha', defaults: { endpoint: 'alpha://local' }, fields: [{ key: 'endpoint', label: 'Alpha endpoint', type: 'text' }] },
      { chain: 'beta', label: 'Beta', connectLabel: 'Connect to Beta', connectionTitle: 'Beta service', defaults: { endpoint: 'beta://local', secure: true, depth: 1 }, fields: [{ key: 'endpoint', label: 'Beta endpoint', type: 'text' }, { key: 'secure', label: 'Secure', type: 'checkbox' }, { key: 'depth', label: 'Depth', type: 'number', min: 0 }] },
    ],
  };
  const configure = vi.fn(async config => ({ ...status, state: 'running', config, network: { chain: 'beta', name: 'Beta network', genesis: 'a'.repeat(64) } }));
  Object.defineProperty(window, 'desktop', { configurable: true, value: {
    cancelHistory: vi.fn().mockResolvedValue(undefined), nodeStatus: vi.fn().mockResolvedValue(status), nodeConfigure: configure,
  } });
  const onNetworkChange = vi.fn();
  render(<NetworkControls sceneBusy={false} localSceneVersion={0} onLoad={async () => true} onBeforeSwitch={() => true} onNetworkChange={onNetworkChange} onFit={() => {}} onConsole={() => {}} consoleOpen={false}/>);
  expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
  expect(window.desktop.nodeStatus).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Remote scene' }));
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect((await screen.findByLabelText('Alpha endpoint') as HTMLInputElement).value).toBe('alpha://local');
  expect(screen.getByRole('button', { name: 'Settings' }).textContent).toBe('Network');
  fireEvent.change(screen.getByLabelText('Blockchain'), { target: { value: 'beta' } });
  expect(screen.queryByLabelText('Alpha endpoint')).toBeNull();
  expect((screen.getByLabelText('Beta endpoint') as HTMLInputElement).value).toBe('beta://local');
  fireEvent.change(screen.getByLabelText('Beta endpoint'), { target: { value: 'beta://custom' } });
  fireEvent.click(screen.getByLabelText('Secure'));
  fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '7' } });
  fireEvent.click(screen.getByRole('button', { name: 'Connect to Beta' }));
  await waitFor(() => expect(configure).toHaveBeenCalledWith({ endpoint: 'beta://custom', secure: false, depth: 7 }, 'beta'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Settings' }).textContent).toBe('Beta network'));
  await waitFor(() => expect(onNetworkChange).toHaveBeenCalledTimes(1));
});
