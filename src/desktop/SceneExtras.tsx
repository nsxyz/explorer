import { useEffect, useRef } from 'react';
import { PerspectiveCamera } from 'three';
import { useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlType } from 'three-stdlib';
import type { SpatialDocument } from '../viewer/model/SpatialDocument';
import { sceneBoundsFromNodes } from '../viewer/scene/cameraScale';
import { nodesForRoomSizing } from '../viewer/scene/roomSizing';

export function FitScene({ document, request }: { document: SpatialDocument; request: number }) {
  const { camera, controls, invalidate, size } = useThree();
  // The host mounts one camera per loaded scene. Editing changes the document only.
  const handled = useRef(-1);
  useEffect(() => {
    if (handled.current === request) return;
    const orbit = controls as OrbitControlType | null;
    if (!orbit?.target || orbit.object !== camera || !(camera instanceof PerspectiveCamera) || !size.width || !size.height) return;
    const bounds = sceneBoundsFromNodes(nodesForRoomSizing(document));
    handled.current = request;
    if (!bounds) return;
    const { minX, maxX, minY, maxY, minZ, maxZ } = bounds;
    orbit.target.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);

    // Fit the bounding sphere inside the narrower canvas dimension with room for controls.
    const radius = Math.max(0.005, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2);
    const slope = Math.tan(camera.getEffectiveFOV() * Math.PI / 360) * Math.min(1, size.width / size.height);
    const distance = radius / Math.sin(Math.atan(0.76 * slope));
    camera.position.set(1.1, 0.8, 1.1).setLength(distance).add(orbit.target);
    orbit.update();
    invalidate();
  }, [document, request, camera, controls, invalidate, size.width, size.height]);
  return null;
}
