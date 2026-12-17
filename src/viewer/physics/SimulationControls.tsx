import type { useSimulation } from './useSimulation';
export function SimulationControls({ runtime }: { runtime: ReturnType<typeof useSimulation> }) {
  if (!runtime.simulation.bodies.length) return null;
  return <section onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} aria-label="Physics experiment" style={{ position: 'absolute', top: 72, left: 12, maxWidth: 'calc(100% - 24px)', boxSizing: 'border-box', zIndex: 20, background: '#151820ee', color: 'white', padding: 12, borderRadius: 8, maxHeight: '40%', overflow: 'auto', fontSize: 12 }}>
    <div style={{ color: '#ffd695', marginBottom: 6 }}>Dynamics · Work in progress · Subject to change · Not for production use</div>
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <button disabled={!runtime.ready || Boolean(runtime.error)} onClick={runtime.toggle}>{runtime.playing ? 'Pause' : 'Play'}</button>
      <button onClick={runtime.step} disabled={runtime.playing || !runtime.ready || Boolean(runtime.error)}>Step</button>
      <button onClick={runtime.reset}>Reset</button>
      <output>{runtime.simulation.time.toFixed(2)} s</output>
    </div>
    {!runtime.ready && !runtime.error && <div role="status">Loading physics…</div>}
    {runtime.error && <div role="alert">{runtime.error} <button onClick={runtime.retry}>Retry physics</button></div>}
    <div>Contact · no friction or bounce · yellow: applied + gravity · green: contact reaction</div>
    {runtime.simulation.bodies.map(b => <div key={b.definition.id}>
      <strong>{b.definition.name}</strong> · {b.definition.motion === 'fixed' ? 'fixed support' : `${b.definition.mass} kg`}<br />
      v: {b.velocity.toArray().map(n => n.toFixed(2)).join(', ')} m/s · ω: {b.angularVelocity.toArray().map(n => n.toFixed(2)).join(', ')} rad/s<br />
      <span>Applied + gravity: {b.force.toArray().map(n => n.toFixed(2)).join(', ')} N</span><br />
      <span>Contact reaction: {b.reaction.toArray().map(n => n.toFixed(2)).join(', ')} N (last step)</span>
    </div>)}
  </section>;
}
