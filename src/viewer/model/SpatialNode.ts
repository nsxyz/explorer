import type { NsxyzDslBoxSpec, NsxyzDslContentSpec, NsxyzDslMaterialSpec, NsxyzDslModelSpec } from '../nsxyzdsl/types';
import type { SpatialGeometry } from './geometry';
import type { SpatialTransform } from './transform';

export interface SpatialBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface SpatialNode {
  surfaceVisibility?: { transform: SpatialTransform; observable?: import('../nsxyzdsl/types').NsxyzDslObservable };
  modelCsgOperations?: import('./csg').CsgOperationNode[];
  /** World-space half spaces; points with nonnegative signed distance remain visible. */
  clippingPlanes?: import('./clipping').ClipPlane[];
  light?: import('../nsxyzdsl/types').NsxyzDslLightSpec;
  id: string;
  source: string;
  box: NsxyzDslBoxSpec;
  bounds: SpatialBounds;
  material: NsxyzDslMaterialSpec;
  content?: NsxyzDslContentSpec;
  model?: NsxyzDslModelSpec;
  geometry: SpatialGeometry;
  transform: SpatialTransform;
  localTransform?: SpatialTransform;
  worldTransform?: SpatialTransform;
  namespacePath?: string;
  parentNamespacePath?: string;
  renderable?: boolean;
  unionGroupId?: string;
  csgExpressionId?: string;
  csgConsumed?: boolean;
  children?: SpatialNode[];
  metadata?: Record<string, unknown>;
}
