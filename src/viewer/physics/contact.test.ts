import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { initializePhysics } from './engine';
import { Simulation } from './simulation';
import { createSpatialDocument } from '../model/createSpatialDocument';
beforeAll(initializePhysics);
const simulations: Simulation[] = [];
afterEach(() => simulations.splice(0).forEach(s => s.dispose()));
const floor = '"Experiment/Floor/+0+4/+0+20c/+0+4":"body: fixed; color: gray"';
const block = '"Experiment/Block/+1+40c/+2+40c/+1+40c":"body: rigid; mass: 2; color: orange"';
function setup(body = block, extra = '', support = floor) {
  const document = createSpatialDocument(['"Experiment/+0+4/+0+4/+0+4":""', support, body, extra].join('\n'));
  expect(document.diagnostics).toEqual([]);
  const simulation = new Simulation(document.physics!); simulations.push(simulation);
  return { simulation, document, box: simulation.bodies.find(b => b.definition.name.endsWith('/Block'))!, floor: simulation.bodies.find(b => b.definition.motion === 'fixed')! };
}
describe('contact and support', () => {
  it('drops onto a fixed floor and balances weight with an upward reaction', () => {
    const { simulation, box, floor, document } = setup();
    const authored = document.renderNodes.map(n => [...n.transform.position]);
    simulation.step(3);
    expect(box.position.y).toBeCloseTo(.4, 2);
    expect(box.velocity.length()).toBeLessThan(.02);
    expect(box.force.y).toBeCloseTo(-19.62, 5);
    expect(box.reaction.y).toBeCloseTo(19.62, 1);
    expect(floor.reaction.y).toBeCloseTo(-19.62, 1);
    expect(floor.position.toArray()).toEqual([2, .1, 2]);
    expect(document.renderNodes.map(n => n.transform.position)).toEqual(authored);
    simulation.reset();
    expect(simulation.time).toBe(0);
    expect(simulation.bodies.find(b => b.definition.name.endsWith('/Block'))!.position.y).toBe(2.2);
    expect(simulation.bodies.every(b => b.reaction.length() === 0)).toBe(true);
    simulation.step(3);
    expect(simulation.bodies.find(b => b.definition.name.endsWith('/Block'))!.position.y).toBeCloseTo(.4, 2);
  });
  it('allows horizontal sliding without friction and clears reaction after leaving support', () => {
    const { simulation, box } = setup(block.replace('/+2+40c/', '/+20c+40c/'), '"Experiment/+Block":"action: force; vector: 4,0,0; duration: 1"');
    simulation.step(1);
    expect(box.velocity.x).toBeCloseTo(2, 3);
    simulation.step(.25);
    expect(box.velocity.x).toBeCloseTo(2, 3);
    expect(box.reaction.y).toBeCloseTo(19.62, 1);
    simulation.step(3);
    expect(box.position.y).toBeLessThan(0);
    expect(box.reaction.length()).toBe(0);
  });
  it('supports dynamic boxes on other dynamic boxes', () => {
    const lower = block.replace('/Block/', '/Lower/').replace('/+2+40c/', '/+20c+40c/');
    const { simulation, box } = setup(block.replace('/+2+40c/', '/+60c+40c/'), lower);
    simulation.step(3);
    expect(box.position.y).toBeCloseTo(.8, 2);
    expect(box.reaction.y).toBeCloseTo(19.62, 1);
    expect(simulation.bodies.find(b => b.definition.motion === 'fixed')!.reaction.y).toBeCloseTo(-39.24, 1);
  });
  it('handles an initially rotated box instead of just clamping its center height', () => {
    const { simulation, box } = setup(block.replace('color: orange', 'color: orange; rotation: 0,0,20'));
    simulation.step(4);
    expect(box.position.y).toBeGreaterThan(.38);
    expect(box.position.y).toBeLessThan(.49);
    expect(box.velocity.length()).toBeLessThan(.03);
  });
  it('reports reactions in world axes for a rotated component', () => {
    const source = ['"Experiment/+0+4/+0+4/+0+4":"gravity: 0,-9.81,0; rotation: 0,0,90"', floor, block].join('\n');
    const document = createSpatialDocument(source);
    expect(document.diagnostics).toEqual([]);
    const simulation = new Simulation(document.physics!); simulations.push(simulation);
    simulation.step(3);
    const box = simulation.bodies.find(b => b.definition.motion === 'dynamic')!;
    expect(box.position.x).toBeCloseTo(-.4, 2);
    expect(box.reaction.x).toBeCloseTo(-19.62, 1);
    expect(box.reaction.y).toBeCloseTo(0, 3);
  });
  it('does not make ordinary scene geometry collidable implicitly', () => {
    const { simulation, box } = setup(block, '', floor.replace('body: fixed;', ''));
    simulation.step(1);
    expect(box.position.y).toBeLessThan(0);
    expect(box.reaction.length()).toBe(0);
  });
  it('has no sustained bounce after a level impact', () => {
    const { simulation, box } = setup();
    let maxUp = 0, maxHeightAfterContact = 0;
    let touched = false;
    for (let i = 0; i < 360; i++) { simulation.step(); maxUp = Math.max(maxUp, box.velocity.y); if (box.reaction.length() > 0) touched = true; if (touched) maxHeightAfterContact = Math.max(maxHeightAfterContact, box.position.y); }
    // Zero restitution still permits tiny penetration-correction velocities.
    expect(maxUp).toBeLessThan(.1);
    expect(maxHeightAfterContact).toBeLessThan(.405);
  });
  it('rejects fixed mass declarations and force actions on supports', () => {
    const invalid = createSpatialDocument(floor.replace('body: fixed', 'body: fixed; mass: 2'));
    expect(invalid.diagnostics.some(d => d.message.includes('do not declare mass'))).toBe(true);
    const doc = createSpatialDocument(['"Experiment/+0+4/+0+4/+0+4":""', floor, '"Experiment/+Floor":"action: force; vector: 0,1,0; duration: 1"'].join('\n'));
    expect(doc.diagnostics.some(d => d.message.includes('fixed supports'))).toBe(true);
  });
});
