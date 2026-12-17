import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ExplorerApp from '../viewer/App';
import { ExplorerPlatformContext } from '../viewer/platform';
import { TextureTransport } from '../viewer/scene/TextureRuntime';
import type { AssetStatus } from '../viewer/performance/ModelAssetStore';
import type { SpatialDocument } from '../viewer/model/SpatialDocument';
import { ContentCard } from './ContentCard';
import { ExamplesPanel } from './ExamplesPanel';
import { FitScene } from './SceneExtras';
import { NetworkControls } from './NetworkControls';
import type { NetworkSource } from './networkSource';
import './viewer.css';
import '../viewer/workspace.css';
import './explorerHost.css';

const SharedExplorerApp = memo(ExplorerApp);
const INITIAL = '"Block/+0+2/+0+1/+0+1" : "color: blue"';
const renderContent = (node: Parameters<typeof ContentCard>[0]['node'], onSelect?: (id: string) => void, selectionEnabled?: boolean) => <ContentCard node={node} onSelect={onSelect} selectionEnabled={selectionEnabled}/>;

export function DesktopApp() {
  const [session, setSession] = useState<{ id: number; source: string; name: string; remote?: NetworkSource }>({ id: 0, source: INITIAL, name: 'Local draft' });
  const [localSceneVersion, setLocalSceneVersion] = useState(0);
  const [editorRequest, setEditorRequest] = useState(1);
  const [editing, setEditing] = useState(false);
  const [fit, setFit] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [status, setStatus] = useState<AssetStatus>({ total: 0, ready: 0, loading: 0, bytes: 0, triangles: 0, errors: [] });
  const source = useRef(INITIAL);
  const baseline = useRef(INITIAL);
  const [dirty, setDirty] = useState(false);
  const sequence = useRef(0);
  const compiler = useRef<Worker | undefined>(undefined);
  const pending = useRef<((ok: boolean) => void) | undefined>(undefined);
  const onStateChange = useCallback((state: { source: string; editing: boolean }) => {
    source.current = state.source; setDirty(state.source !== baseline.current); setEditing(state.editing);
  }, []);
  useEffect(() => window.desktop.onCloseRequest(async () => {
    const draft = source.current;
    if (draft === baseline.current) return true;
    const generation = sequence.current;
    try {
      return await window.desktop.confirmClose(draft)
        && draft === source.current && generation === sequence.current;
    } catch (error) {
      setNotice(String(error));
      return false;
    }
  }), []);
  const canReplace = useCallback(() => source.current === baseline.current || confirm('Discard unsaved scene edits?'), []);
  const load = useCallback(async (text: string, name: string, {
    remote, openEditor = false,
  }: { remote?: NetworkSource; openEditor?: boolean } = {}) => {
    pending.current?.(false); compiler.current?.terminate();
    const generation = ++sequence.current;
    setBusy(true); setNotice('Compiling…');
    return new Promise<boolean>(resolve => {
      pending.current = resolve;
      const worker = new Worker(new URL('./compiler.worker.ts', import.meta.url), { type: 'module' });
      compiler.current = worker;
      const finish = (ok: boolean, message = '') => { worker.terminate(); if (generation === sequence.current) { setBusy(false); setNotice(message); pending.current = undefined; } resolve(ok); };
      worker.onerror = event => finish(false, event.message);
      worker.onmessage = event => {
        if (generation !== sequence.current) return;
        if (event.data.error) { finish(false, event.data.error); return; }
        const document = event.data.document as SpatialDocument;
        if (document.diagnostics.length) { finish(false, document.diagnostics.map(d => `Line ${d.line}: ${d.message}`).join('\n')); return; }
        try {
          const primarySource = remote?.primarySource ?? text;
          baseline.current = primarySource; source.current = primarySource; setDirty(false);
          if (!remote) setLocalSceneVersion(value => value + 1);
          setEditorRequest(openEditor ? 1 : 0);
          setSession({ id: generation, source: primarySource, name, remote });
          finish(true);
        } catch (error) { finish(false, String(error)); }
      };
      worker.postMessage({ id: generation, source: text });
    });
  }, []);
  const resetNetwork = () => {
    pending.current?.(false); pending.current = undefined; compiler.current?.terminate();
    source.current = ''; baseline.current = ''; setDirty(false); setBusy(false); setNotice(''); setEditorRequest(0);
    setSession({ id: ++sequence.current, source: '', name: 'Local draft' });
  };
  useEffect(() => () => { sequence.current++; compiler.current?.terminate(); pending.current?.(false); }, []);
  const save = async () => { try { const value = source.current; if (await window.desktop.save(value)) { baseline.current = value; setDirty(source.current !== value); setNotice('Saved.'); } } catch (error) { setNotice(String(error)); } };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'F12') { event.preventDefault(); setEditorRequest(value => value + 1); }
      if ((event.metaKey || event.ctrlKey) && event.key === 's') { event.preventDefault(); void save(); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, []);
  const platform = useMemo(() => ({ modelTransport: window.desktop.model, renderContent, onAssetStatus: setStatus,
    examplesPanel: <ExamplesPanel busy={busy} onOpen={(text, name) => {
      if (canReplace()) void load(text, name, { openEditor: true });
    }}/>,
    sceneExtras: (document: SpatialDocument) => <FitScene document={document} request={fit}/>,
  }), [fit, busy, canReplace, load]);
  return <div className="desktop-shell">
    <header className="tab-strip"><span className="brand-mark">nsxyz/explorer</span><div className="scene-tab">{session.name}{dirty && ' •'}</div><button onClick={() => void save()}>Save as…</button></header>
    <NetworkControls sceneBusy={busy} localSceneVersion={localSceneVersion} consoleOpen={editing}
      onFit={() => setFit(value => value + 1)} onConsole={() => setEditorRequest(value => value + 1)}
      onBeforeSwitch={canReplace} onNetworkChange={resetNetwork}
      onLoad={async (scene, name) => canReplace() ? load(scene.source, name, { remote: scene }) : false}/>
    {notice && <div className="desktop-notice" role="status">{notice}</div>}
    <div className="desktop-explorer">
      <ExplorerPlatformContext.Provider value={platform}><TextureTransport.Provider value={window.desktop.texture}>
        <SharedExplorerApp key={session.id} initialSource={session.source} remote={session.remote} editorRequest={editorRequest} onStateChange={onStateChange}/>
      </TextureTransport.Provider></ExplorerPlatformContext.Provider>
    </div>
    {status.total > 0 && (status.loading > 0 || status.errors.length > 0) && <footer role="status">{status.ready}/{status.total} models ready{status.errors.length ? ' · ' + status.errors.length + ' failed' : ''}</footer>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<DesktopApp/>);
