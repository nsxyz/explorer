import type RAPIER from '@dimforge/rapier3d-compat';
let engine: typeof RAPIER | undefined;
let initialization: Promise<void> | undefined;
/** Load WASM only for physics scenes. A failed initialization can be retried. */
export function initializePhysics(): Promise<void> {
  return initialization ??= import('@dimforge/rapier3d-compat').then(async module => {
    await module.default.init();
    engine = module.default;
  }).catch(error => { initialization = undefined; throw error; });
}
export function physicsReady() { return Boolean(engine); }
export function physicsEngine(): typeof RAPIER {
  if (!engine) throw Error('Physics engine is not initialized.');
  return engine;
}
