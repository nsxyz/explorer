import { shouldSelectFromClick } from '../viewer/scene/selectionClick';
import { useState } from 'react';
import { Html } from '@react-three/drei';
import type { SpatialNode } from '../viewer/model/SpatialNode';
import { CONTENT_CARD_DEPTH } from '../viewer/scene/contentGeometry';
export function safeContentUrl(value: string): string | undefined {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined; } catch { return undefined; }
}
export function ContentCard({ node, onSelect, selectionEnabled = true }: { node: SpatialNode; onSelect?: (id: string) => void; selectionEnabled?: boolean }) {
  if (!node.content?.kind) return null;
  return <group position={node.transform.position} rotation={node.transform.rotation} scale={node.transform.scale}>
    <mesh castShadow receiveShadow onClick={event => { event.stopPropagation(); if (shouldSelectFromClick(selectionEnabled, event)) onSelect?.(node.id); }}><boxGeometry args={[1, 1, CONTENT_CARD_DEPTH]}/><meshStandardMaterial color={node.content.kind === 'text' ? '#ece4cf' : '#dce8f5'} roughness={.86}/></mesh>
    <Html wrapperClass="content-card-layer" transform position={[0, 0, CONTENT_CARD_DEPTH / 2 + .005]} distanceFactor={1} occlude><ContentCardBody content={node.content}/></Html>
  </group>;
}
export function ContentCardBody({ content }: { content: NonNullable<SpatialNode['content']> }) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  if (!content.kind) return null;
  const url = content.kind === 'url' ? safeContentUrl(content.url) : undefined;
  return <div className={`content-card ${content.kind}`} onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
        {content.kind === 'text' ? <div className="content-text">{content.text}</div> : <>
          <div className="content-card-bar"><span title={url}>{url ? new URL(url).hostname : 'Unsupported URL'}</span>{loaded && <button onClick={() => setLoaded(false)}>Unload</button>}</div>
          {url && loaded ? <iframe title={`Content from ${new URL(url).hostname}`} src={url} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" loading="lazy"/> : <div className="content-placeholder"><strong>Web content</strong><p>{url ?? 'Only HTTP(S) URLs without credentials are supported.'}</p>{url && <button onClick={() => setLoaded(true)}>Load page</button>}</div>}
          {url && <div className="content-card-bottom"><span>Some sites block embedding.</span><button onClick={() => void window.desktop.openContent(url).catch(caught => setError(String(caught)))}>Open in browser ↗</button></div>}
          {error && <p role="alert">{error}</p>}
        </>}
      </div>;
}
