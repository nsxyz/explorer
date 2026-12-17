import type { NsxyzDslBoxSpec, NsxyzDslCsgOperation, NsxyzDslGeometrySpec } from '../nsxyzdsl/types';

export interface SpatialGeometry {
  deformation?: import('../nsxyzdsl/deformation').DeformationSpec;
  deformationFrames?: import('./deformation').DeformationFrame[];
  partitionGrid?: import('../nsxyzdsl/boxGrid').GridLayout;
  kind: NsxyzDslGeometrySpec['kind'];
  dimensions: [number, number, number];
  'box-radius'?: number;
  puff?: number;
  operation?: NsxyzDslCsgOperation;
}

export function geometryFromBox(box: NsxyzDslBoxSpec, spec: NsxyzDslGeometrySpec): SpatialGeometry {
  return {
    kind: spec.kind,
    ...(spec.deformation ? { deformation: spec.deformation } : {}),
    dimensions: [box.width, box.height, box.depth],
    ...(spec['box-radius'] === undefined ? {} : { 'box-radius': spec['box-radius'] }),
    ...(spec.puff === undefined ? {} : { puff: spec.puff }),
    ...(spec.operation === undefined ? {} : { operation: spec.operation }),
  };
}
