import type { ParseDiagnostic } from '../nsxyzdsl/types';
import type { CsgExpression } from './csg';
import type { SpatialNode } from './SpatialNode';

export interface SpatialDocument {
  physics?: import('../physics/compilePhysics').PhysicsDefinition;
  id: string;
  nodes: SpatialNode[];
  renderNodes: SpatialNode[];
  csgExpressions: CsgExpression[];
  diagnostics: ParseDiagnostic[];
}
