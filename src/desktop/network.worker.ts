import { networkSource, type TenantHistory } from './networkSource';
import type { NodeHistory } from './NetworkControls';
self.onmessage = (event: MessageEvent<{ history: NodeHistory; tenants?: TenantHistory[] }>) => {
  try { self.postMessage(networkSource(event.data.history, event.data.tenants)); }
  catch (error) { self.postMessage({ error: String(error) }); }
};
