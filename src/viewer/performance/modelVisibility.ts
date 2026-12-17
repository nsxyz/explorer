import { Box3, Frustum, Matrix4, Sphere, Vector3, type Camera, type PerspectiveCamera } from 'three';
const matrix = new Matrix4();
const frustum = new Frustum();
const sphere = new Sphere();
const center = new Vector3();
const box = new Box3(new Vector3(-.5, -.5, -.5), new Vector3(.5, .5, .5));

/** Uses the declared fitted box, including rotation, before the asset exists. */
export function modelScreenPixels(camera: Camera, worldMatrix: Matrix4, height: number, margin = 1) {
  camera.updateMatrixWorld();
  matrix.copy(camera.projectionMatrix);
  matrix.elements[0] /= margin; matrix.elements[5] /= margin;
  matrix.multiply(camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(matrix);
  box.getBoundingSphere(sphere).applyMatrix4(worldMatrix);
  if (!frustum.intersectsSphere(sphere)) return 0;
  const perspective = camera as PerspectiveCamera;
  if (!perspective.isPerspectiveCamera) return height * sphere.radius * Math.abs(camera.projectionMatrix.elements[5]);
  center.copy(sphere.center).applyMatrix4(camera.matrixWorldInverse);
  const distance = Math.max(.0001, -center.z - sphere.radius);
  return Math.min(height * 4, height * sphere.radius / (distance * Math.tan(perspective.fov * Math.PI / 360)));
}
export type ModelTier = 'none' | 'preview' | 'standard' | 'detail';
