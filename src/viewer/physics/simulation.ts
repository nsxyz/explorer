import { Euler, Quaternion, Vector3 } from 'three';
import type { World, RigidBody, EventQueue } from '@dimforge/rapier3d-compat';
import { physicsEngine } from './engine';
import type { SpatialDocument } from '../model/SpatialDocument';
import type { SpatialNode } from '../model/SpatialNode';
import { boundsFromTransformedBox } from '../model/collision';
import type { BodyDefinition, PhysicsDefinition } from './compilePhysics';

export interface BodyState { definition: BodyDefinition; position: Vector3; orientation: Quaternion; velocity: Vector3; momentum: Vector3; angularVelocity: Vector3; inertia: Vector3; force: Vector3; reaction: Vector3; trail: [number, number, number][] }
export class Simulation {
  time = 0;
  bodies: BodyState[];
  private world?: World;
  private events?: EventQueue;
  private colliderStates = new Map<number, BodyState>();
  private handles = new Map<string, RigidBody>();
  constructor(private definition: PhysicsDefinition) {
    this.bodies = definition.bodies.map(d => {
      const [x, y, z] = d.dimensions;
      return { definition: d, position: new Vector3(...d.position), orientation: new Quaternion().setFromEuler(new Euler(...d.rotation)), velocity: new Vector3(), momentum: new Vector3(), angularVelocity: new Vector3(), inertia: new Vector3(y*y+z*z, x*x+z*z, x*x+y*y).multiplyScalar(d.mass/12), force: new Vector3(), reaction: new Vector3(), trail: [[...d.position]] };
    });
    this.updateForces();
  }
  dispose() { this.world?.free(); this.events?.free(); this.world = undefined; this.events = undefined; this.handles.clear(); this.colliderStates.clear(); }
  reset() {
    this.dispose();
    this.time = 0;
    this.bodies = new Simulation(this.definition).bodies;
  }
  private ensureWorld() {
    if (this.world) return this.world;
    const R = physicsEngine();
    const world = new R.World({ x: 0, y: 0, z: 0 });
    this.world = world;
    this.events = new R.EventQueue(true);
    world.numSolverIterations = 8;
    for (const b of this.bodies) {
      const d = b.definition;
      const desc = d.motion === 'fixed' ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true);
      const body = world.createRigidBody(desc.setTranslation(...b.position.toArray()).setRotation(b.orientation));
      body.setLinvel(b.velocity, false); body.setAngvel(b.angularVelocity, false);
      const collider = R.ColliderDesc.cuboid(d.dimensions[0]/2, d.dimensions[1]/2, d.dimensions[2]/2).setFriction(0).setRestitution(0).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS);
      if (d.motion !== 'fixed') collider.setMass(d.mass);
      this.colliderStates.set(world.createCollider(collider, body).handle, b);
      this.handles.set(d.id, body);
    }
    return world;
  }
  updateForces() {
    for (const b of this.bodies) {
      b.force.set(...b.definition.gravity).multiplyScalar(b.definition.mass);
      for (const a of b.definition.actions) if (this.time < a.duration - 1e-12) b.force.add(new Vector3(...a.vector));
    }
  }
  step(seconds = 1 / 120) {
    if (!Number.isFinite(seconds) || seconds <= 0 || !this.bodies.length) return;
    const world = this.ensureWorld();
    const end = this.time + seconds;
    while (this.time < end - 1e-12) {
      let dt = Math.min(1 / 120, end - this.time);
      for (const b of this.bodies) for (const a of b.definition.actions) if (a.duration > this.time + 1e-12) dt = Math.min(dt, a.duration - this.time);
      this.updateForces();
      for (const b of this.bodies) {
        const body = this.handles.get(b.definition.id)!;
        b.reaction.set(0,0,0);
        if (b.definition.motion === 'fixed') continue;
        body.resetForces(false); body.resetTorques(false);
        body.addForce(b.force, true);
        const torque = new Vector3();
        for (const a of b.definition.actions) if (this.time < a.duration - 1e-12) torque.add(new Vector3(...a.offset).applyQuaternion(b.orientation).cross(new Vector3(...a.vector)));
        body.addTorque(torque, true);
      }
      world.timestep = dt;
      world.step(this.events);
      // Contact-force events include the internal solver substeps. The signed
      // vector follows collider1’s outward normal; its reaction has the opposite sign.
      this.events!.drainContactForceEvents(event => {
        const force = event.totalForce();
        const first = this.colliderStates.get(event.collider1()), second = this.colliderStates.get(event.collider2());
        first?.reaction.sub(new Vector3(force.x, force.y, force.z));
        second?.reaction.add(new Vector3(force.x, force.y, force.z));
      });
      for (const b of this.bodies) {
        const body = this.handles.get(b.definition.id)!;
        if (b.definition.motion === 'fixed') continue;
        b.position.copy(body.translation()); b.orientation.copy(body.rotation()).normalize();
        b.velocity.copy(body.linvel()); b.angularVelocity.copy(body.angvel());
        b.momentum.copy(b.angularVelocity).applyQuaternion(b.orientation.clone().invert()).multiply(b.inertia).applyQuaternion(b.orientation);
      }
      this.time += dt;
    }
    this.time = end;
    this.updateForces();
    for (const b of this.bodies) if (b.definition.motion !== 'fixed') { b.trail.push(b.position.toArray()); if (b.trail.length > 240) b.trail.shift(); }
  }
  document(source: SpatialDocument): SpatialDocument {
    const states = new Map(this.bodies.map(b => [b.definition.id, b]));
    const update = (node: SpatialNode): SpatialNode => {
      const b = states.get(node.id);
      if (!b) return node.children?.length ? { ...node, children: node.children.map(update) } : node;
      const euler = new Euler().setFromQuaternion(b.orientation);
      const transform = { ...node.transform, position: b.position.toArray(), rotation: [euler.x, euler.y, euler.z] as [number, number, number] };
      return { ...node, transform, worldTransform: transform, bounds: boundsFromTransformedBox(transform) };
    };
    return { ...source, nodes: source.nodes.map(update), renderNodes: source.renderNodes.map(update) };
  }
}
