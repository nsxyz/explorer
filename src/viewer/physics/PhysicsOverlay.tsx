import { Line } from '@react-three/drei';
import { Vector3 } from 'three';
import type { Simulation } from './simulation';
export function PhysicsOverlay({ simulation }: { simulation: Simulation }) {
  return <>{simulation.bodies.length > 0 && <><ambientLight intensity={.7} /><directionalLight position={[4, 6, 3]} intensity={2} /></>}{simulation.bodies.map(b => {

    return <group key={b.definition.id}>
      {[[b.force, 0xffcc44], [b.reaction, 0x66ee99]].map(([value, color], i) => {
        const force = value as Vector3, magnitude = force.length();
        if (magnitude <= 1e-10) return null;
        const direction = force.clone().normalize();
        const local = direction.clone().applyQuaternion(b.orientation.clone().invert()).toArray();
        const distance = Math.min(...local.map((n, axis) => Math.abs(n) > 1e-10 ? b.definition.dimensions[axis]/(2*Math.abs(n)) : Infinity));
        return <arrowHelper key={i} args={[direction, b.position.clone().addScaledVector(direction, distance + .02), Math.min(.8, magnitude * .04), color as number, .06, .035]} onUpdate={arrow => {
          for (const part of [arrow.line, arrow.cone]) { part.renderOrder = 10; for (const material of Array.isArray(part.material) ? part.material : [part.material]) { material.depthTest = false; material.depthWrite = false; } }
        }} />;
      })}
      {b.trail.length > 1 && <Line points={b.trail.map(p => new Vector3(...p))} color="#77caff" lineWidth={1} raycast={() => {}} />}
    </group>;
  })}</>;
}
