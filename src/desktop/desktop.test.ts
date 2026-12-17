import { describe, expect, it } from 'vitest';
import { disposeModel } from '../viewer/performance/modelResources';
import { BufferGeometry, Mesh, MeshStandardMaterial, Group, Texture } from 'three';
describe('minimal desktop viewer', () => {
    it('disposes shared model resources once across multiple scene nodes', () => { const geometry = new BufferGeometry(), texture = new Texture(), material = new MeshStandardMaterial({ map: texture }); const scene = new Group(); scene.add(new Mesh(geometry, material), new Mesh(geometry, material)); let g = 0, m = 0, t = 0; geometry.addEventListener('dispose', () => g++); material.addEventListener('dispose', () => m++); texture.addEventListener('dispose', () => t++); disposeModel({ scenes: [scene, scene] }); expect([g, m, t]).toEqual([1, 1, 1]); });
});
