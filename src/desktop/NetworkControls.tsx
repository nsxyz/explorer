import { useEffect, useRef, useState } from 'react';
import { type NetworkSource, type TenantHistory } from './networkSource';
import { Icon } from './Icon';
import type { NsxyzDslTransaction } from '../viewer/transactions/types';
export type NodeConfig = { [key: string]: string | number | boolean | undefined; };
type Currency = { symbol: string; unit: string; decimals: number };
export type ChainDescription = { currency?: Currency; chain: string; label: string; connectionTitle?: string; connectLabel?: string; connectionDescription?: string; connectionHelp?: string; connectionHelpWhen?: string; defaults: NodeConfig; fields: { key: string; label: string; ariaLabel?: string; when?: string; options?: { value: string; label: string }[]; type: 'select' | 'text' | 'number' | 'password' | 'checkbox'; placeholder?: string; min?: number }[] };
export type NodeStatus = { hosted?: boolean; provider?: string; chains?: ChainDescription[]; indexedHeight?: number; startHeight?: number; capabilities?: { history: boolean }; state: string; error?: string; height?: number; tip?: string; peers?: number; config: NodeConfig; network: { name: string; genesis: string; chain?: string; network?: string } };
export type NodeHistory = { currency?: Currency; provider?: string; chain?: string; startHeight?: number; network?: string; key: string; tip: string; height: number; peers: number; entries: { id: string; block: string; height: number; index: number; output?: number; transaction: NsxyzDslTransaction }[] };
export function NetworkControls({ sceneBusy, localSceneVersion, onLoad, onBeforeSwitch, onNetworkChange, onFit, onConsole, consoleOpen }: { sceneBusy: boolean; localSceneVersion: number; onFit: () => void; onConsole: () => void; consoleOpen: boolean; onLoad: (scene: NetworkSource, name: string) => Promise<boolean>; onBeforeSwitch: () => boolean; onNetworkChange: () => void }) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [key, setKey] = useState('');
  const [status, setStatus] = useState<NodeStatus>();
  const [selectedChain, setSelectedChain] = useState<string>();
  const [config, setConfig] = useState<NodeConfig>();
  const [showRemote, setShowRemote] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const address = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (showRemote && !expanded) address.current?.focus();
  }, [showRemote, expanded]);
  useEffect(() => {
    if (expanded) dialog.current?.showModal();
    else dialog.current?.close();
  }, [expanded]);
  useEffect(() => {
    if (!expanded && status) {
      setConfig(status.config);
      setSelectedChain(status.network.chain);
    }
  }, [expanded, status]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l' && !document.querySelector('dialog[open]')) { event.preventDefault(); setShowRemote(true); address.current?.focus(); address.current?.select(); }
      if ((event.metaKey || event.ctrlKey) && event.key === ',') { event.preventDefault(); setShowRemote(true); setMessage(''); setExpanded(true); }
    };
    window.addEventListener('keydown', shortcut); return () => window.removeEventListener('keydown', shortcut);
  }, []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [loadedTip, setLoadedTip] = useState('');
  const [scenePanel, setScenePanel] = useState(false);
  const sceneDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (scenePanel) sceneDialog.current?.showModal(); else sceneDialog.current?.close(); }, [scenePanel]);
  const worker = useRef<Worker | undefined>(undefined);
  const request = useRef(0);
  const callbacks = useRef({ onLoad, onBeforeSwitch }); callbacks.current = { onLoad, onBeforeSwitch };
  useEffect(() => {
    ++request.current; worker.current?.terminate(); void window.desktop.cancelHistory();
    setBusy(false); setLoadedTip(''); setKey('');
  }, [localSceneVersion]);
  useEffect(() => {
    if (!showRemote) return;
    let alive = true, polling = false;
    const poll = async () => { if (polling) return; polling = true; const epoch = request.current; try { const next = await window.desktop.nodeStatus(); if (alive && epoch === request.current) { setStatus(next); setConfig(previous => previous ?? next.config); } } catch (error) { if (alive) setMessage(String(error)); } finally { polling = false; } };
    void poll(); const timer = setInterval(() => void poll(), 2000);
    return () => { alive = false; ++request.current; clearInterval(timer); worker.current?.terminate(); void window.desktop.cancelHistory(); };
  }, [showRemote]);
  async function load(value = key) {
    const current = ++request.current; worker.current?.terminate(); setBusy(true); setMessage('Reading scene history…');
    const check = () => { if (current !== request.current) throw Error('Scene lookup superseded'); };
    const map = (history: NodeHistory, tenants: TenantHistory[] = []) => new Promise<NetworkSource>((resolve, reject) => {
      const w = new Worker(new URL('./network.worker.ts', import.meta.url), { type: 'module' }); worker.current = w;
      w.onerror = error => { w.terminate(); reject(Error(error.message)); };
      w.onmessage = event => { w.terminate(); if (event.data.error) reject(Error(event.data.error)); else resolve(event.data); };
      w.postMessage({ history, tenants });
    });
    try {
      await window.desktop.cancelHistory(); check();
      if (status?.state !== 'running') {
        const currentStatus = await window.desktop.nodeStatus(); check();
        const next = currentStatus.state === 'running' ? currentStatus : await window.desktop.nodeConfigure(currentStatus.config, currentStatus.network.chain); check();
        setStatus(next); setConfig(next.config);
      }
      const sceneKey = value;
      if (startDate && endDate && startDate > endDate) throw Error('Start date must precede the end date.');
      const inPeriod = (data: NodeHistory) => {
        const start = startDate ? Date.parse(startDate) / 1000 : -Infinity;
        const end = endDate ? Date.parse(endDate) / 1000 + 86400 : Infinity;
        return { ...data, entries: data.entries.filter(({ transaction }) => transaction.time >= start && transaction.time < end) };
      };
      const history = inPeriod(await window.desktop.nodeHistory(sceneKey, undefined, true)); check();
      const discovered = await map(history); check();
      const tenants: TenantHistory[] = [];
      let bytes = new TextEncoder().encode(JSON.stringify(history)).length;
      for (const reference of discovered.tenantKeys) {
        setMessage(`Loading tenant key ${tenants.length + 1} of ${discovered.tenantKeys.length}…`);
        const tenant = await window.desktop.nodeHistory(reference.publicKey, { chain: history.chain, network: history.network, tip: history.tip });
        check();
        bytes += new TextEncoder().encode(JSON.stringify(tenant)).length;
        if (bytes > 8 * 1024 * 1024) throw Error('Combined primary and tenant histories exceed 8 MiB; the scene was not partially applied.');
        tenants.push({ reference, history: inPeriod(tenant) });
      }
      const result = tenants.length ? await map(history, tenants) : discovered; check();
      const active = await window.desktop.nodeStatus(); check();
      if (active.network.chain !== history.chain || active.network.genesis !== history.network || active.tip !== history.tip) throw Error('Network history changed during lookup. Refresh the scene.');
      const applied = await callbacks.current.onLoad(result, `Sender ${history.key}`); check();
      if (applied) {
        setKey(history.key); setLoadedTip(history.tip); setScenePanel(false);
        setMessage(`Loaded scene with ${tenants.length} tenant keys. ${result.skipped} invalid records skipped.${history.provider ? ` Source: ${history.provider}.` : ''}${result.nestedTenantKeys ? ' Nested tenant references are not followed.' : ''}${history.peers === 0 ? ' No local peers: history may be incomplete.' : ''}${history.startHeight ? ` History starts at block ${history.startHeight}; earlier records are excluded.` : ''}`);
      } else setMessage('Scene was not applied. Your previous scene is retained; see the compilation details above.');
    } catch (error) { if (current === request.current) setMessage(String(error)); }
    finally { if (current === request.current) setBusy(false); }
  }
  async function configure() {
    if (!config || !callbacks.current.onBeforeSwitch()) return;
    ++request.current; worker.current?.terminate(); void window.desktop.cancelHistory(); setBusy(true);
    try {
      const next = await window.desktop.nodeConfigure(config, selectedChain ?? status?.network.chain);
      if (next.network.chain !== status?.network.chain || next.network.genesis !== status?.network.genesis || JSON.stringify(next.config) !== JSON.stringify(status?.config)) {
        setLoadedTip(''); setKey(''); onNetworkChange();
      }
      setStatus(next); setConfig(next.config); setSelectedChain(next.network.chain); setMessage(''); setExpanded(false); address.current?.focus();
    } catch (error) { setMessage(String(error)); }
    finally { setBusy(false); }
  }
  const activeChain = status?.chains?.find(item => item.chain === status.network.chain);
  const provider = status?.provider ?? (status?.network.genesis ? activeChain?.label : undefined);
  const connected = status?.state === 'running' && (status.hosted || status.peers === undefined || status.peers > 0);
  const chain = selectedChain ?? status?.network.chain;
  const description = status?.chains?.find(item => item.chain === chain);
  const openSettings = () => { setMessage(''); setExpanded(true); };
  const changed = config && status && (chain !== status.network.chain || JSON.stringify(config) !== JSON.stringify(status.config));
  return <>
    <div className="browser-toolbar">
      <button className="icon-button" title="Fit scene" aria-label="Fit scene" onClick={onFit}><Icon name="fit"/></button>
      {!showRemote && <div className="toolbar-spacer"/>}
      <button className="remote-toggle" aria-expanded={showRemote} disabled={busy || sceneBusy}
        onClick={() => setShowRemote(open => !open)}>Remote scene</button>
      {showRemote && <>
        <form className="addressbar" onSubmit={event => { event.preventDefault(); void load(); }}>
          <Icon name="globe"/>
          <input ref={address} aria-label="Sender address or public key" value={key} onChange={event => setKey(event.target.value)} placeholder="Sender address or public key" spellCheck={false} autoComplete="off"/>
          <button className="icon-button" title="Load or refresh scene" aria-label="Load or refresh scene" disabled={busy || sceneBusy || !key.trim()}><Icon name={loadedTip ? 'refresh' : 'arrow'}/></button>
        </form>
        <button className="icon-button" aria-label="History dates" title="History dates" onClick={() => setScenePanel(true)}><Icon name="calendar"/></button>
        <button className="network-chip" onClick={openSettings} aria-label="Settings" title="Connect to a network"><span className={`status-dot ${connected ? 'online' : ''}`}/><span>{status?.network.genesis ? status.network.name : 'Network'}</span></button>
      </>}
      <button className="draft-button" title="Toggle workspace (F12)" aria-pressed={consoleOpen} disabled={sceneBusy || busy} onClick={onConsole}>Workspace</button>
    </div>
    {loadedTip && status?.tip && loadedTip !== status.tip && <div className="update-bar">Network history updated <button disabled={busy} onClick={() => void load()}>Refresh scene</button></div>}
    {message && !expanded && !scenePanel && <div className="network-message" role="status"><span>{message}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setMessage('')}><Icon name="close"/></button></div>}
    <dialog ref={sceneDialog} className="scene-dialog" onCancel={() => setScenePanel(false)} onClose={() => setScenePanel(false)} aria-labelledby="scene-dialog-title">
      <div className="settings-header"><h2 id="scene-dialog-title">Scene</h2><button className="icon-button" aria-label="Close scene panel" onClick={() => setScenePanel(false)}><Icon name="close"/></button></div>
      <div className="scene-panel-content">
        <section className="settings-card"><h4>History dates (UTC)</h4>
          <label className="field">From<input type="date" value={startDate} onChange={event => setStartDate(event.target.value)}/></label>
          <label className="field">Through<input type="date" value={endDate} onChange={event => setEndDate(event.target.value)}/></label>
          <p>Load or refresh to apply. Blank dates include all available records. Earlier definitions outside this period are excluded.</p>
        </section>
      </div><div className="settings-footer" role="status">{busy ? 'Loading…' : message}</div>
    </dialog>
    <dialog ref={dialog} className="settings-dialog" onCancel={() => setExpanded(false)} onClose={() => setExpanded(false)} aria-labelledby="settings-title">
      <div className="settings-header"><h2 id="settings-title">Settings</h2><button className="icon-button" aria-label="Close settings" onClick={() => setExpanded(false)}><Icon name="close"/></button></div>
      <div className="settings-layout">
        <fieldset className="settings-content" disabled={busy}>
          {!config ? <p>Loading connection settings…</p> : <>
            <section className="settings-card"><p>Read declarations from a decentralised backend. Saving a draft only exports a local file.</p><h4>{description?.connectionTitle ?? 'Blockchain connection'}</h4>
              {(status?.chains?.length ?? 0) > 1 && <label className="field">Blockchain<select aria-label="Blockchain" value={chain} onChange={event => { const next = status?.chains?.find(item => item.chain === event.target.value); if (next) { setSelectedChain(next.chain); setConfig(next.chain === status?.network.chain ? status.config : next.defaults); } }}>{status?.chains?.map(item => <option key={item.chain} value={item.chain}>{item.label}</option>)}</select></label>}
              {description?.fields.filter(field => !field.when || config.provider === field.when).map(field => <label className="field" key={field.key}>{field.label}{field.type === 'select' ? <select aria-label={field.label} value={String(config[field.key])} onChange={event => setConfig({ ...config, [field.key]: event.target.value })}>{field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : <input aria-label={field.ariaLabel ?? field.label} type={field.type} placeholder={field.placeholder} min={field.min} checked={field.type === 'checkbox' ? Boolean(config[field.key]) : undefined} value={field.type === 'checkbox' ? undefined : String(config[field.key] ?? '')} onChange={event => setConfig({ ...config, [field.key]: field.type === 'checkbox' ? event.target.checked : field.type === 'number' ? Number(event.target.value) : event.target.value })}/>}</label>)}
              {description?.connectionDescription && <p>{description.connectionDescription}</p>}
              {description?.connectionHelp && (!description.connectionHelpWhen || description.connectionHelpWhen === config.provider) && <p>{description.connectionHelp}</p>}
            </section>
          {status?.error && <p className="error" role="alert">{status.error}</p>}
          </>}
        </fieldset>
      </div>
      <div className="settings-footer"><div role="status">{busy ? 'Working…' : message || (connected ? provider : 'Choose a network to connect.')}</div><button className="primary" disabled={!config || busy || (!changed && status?.state === 'running')} onClick={() => void configure()}>{description?.connectLabel ?? 'Connect to provider'}</button></div>
    </dialog>
  </>;
}
