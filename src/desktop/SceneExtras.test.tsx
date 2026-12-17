// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { useThree } from '@react-three/fiber';
import { createSpatialDocument } from '../viewer/model/createSpatialDocument';
import { FitScene } from './SceneExtras';

vi.mock('@react-three/fiber', () => ({ useThree: vi.fn() }));
afterEach(cleanup);

it.each([884, 280])('fits a newly loaded box once after orbit controls mount at width %i', width => {
  const size = { width, height: 764 };
  const camera = new PerspectiveCamera(45, width / size.height);
  const target = new Vector3();
  const controls = { object: camera, target, update: vi.fn(() => camera.lookAt(target)) };
  const state = { camera, size, invalidate: vi.fn(), controls: null as typeof controls | null };
  vi.mocked(useThree).mockReturnValue(state);
  const box = createSpatialDocument('"Block/+0+2/+0+1/+0+1" : "color: blue"');
  const view = render(<FitScene document={box} request={0} />);
  state.controls = controls;
  view.rerender(<FitScene document={box} request={0} />);
  expect(target.toArray()).toEqual([1, 0.5, 0.5]);
  camera.updateMatrixWorld();
  const corners = [];
  for (const x of [0, 2]) for (const y of [0, 1]) for (const z of [0, 1]) {
    const corner = new Vector3(x, y, z).project(camera);
    corners.push(Math.abs(corner.x), Math.abs(corner.y));
  }
  expect(Math.max(...corners)).toBeGreaterThan(0.5);
  expect(Math.max(...corners)).toBeLessThan(0.8);
  const edited = createSpatialDocument('"Block/+0+4/+0+1/+0+1" : ""');
  view.rerender(<FitScene document={edited} request={0} />);
  expect(controls.update).toHaveBeenCalledTimes(1);
  view.rerender(<FitScene document={edited} request={1} />);
  expect(target.x).toBe(2);
  view.rerender(<FitScene key="another-scene" document={box} request={1} />);
  expect(target.x).toBe(1);
  expect(controls.update).toHaveBeenCalledTimes(3);
});
