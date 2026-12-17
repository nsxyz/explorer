export type AxisName = 'x' | 'y' | 'z';

export interface NsxyzDslAxisSpec {
  axis: AxisName;
  offset: number | 'end';
  size: number | 'fill';
}

export interface NsxyzDslBoxSpec {
  /** Dimensions on these axes are unresolved until parent layout is available. */
  fillAxes?: AxisName[];
  /** Offsets resolved as parent extent minus fixed size. */
  endAxes?: AxisName[];
  source: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

export interface NsxyzDslPathSpec {
  /** Explicit +Body action address; optional point is in the component frame. */
  actionTarget?: { point?: [number, number, number] };
  source: string;
  namespace: string[];
  box?: NsxyzDslBoxSpec;
  canonicalPath: string;
  isDeclarationOnly: boolean;
}

export type NsxyzDslGeometryKind = 'box' | 'cylinder' | 'cone' | 'sphere';
export type NsxyzDslCsgOperation = 'union' | 'subtraction' | 'intersection';

export interface NsxyzDslGeometrySpec {
  deformation?: import('./deformation').DeformationSpec;
  kind: NsxyzDslGeometryKind;
  diagnostics: string[];
  declared?: boolean;
  kindDeclared?: boolean;
  'box-radius'?: number;
  puff?: number;
  operation?: NsxyzDslCsgOperation;
}


export type NsxyzDslObservable = false | '+x' | '-x' | '+y' | '-y' | '+z' | '-z';

export interface NsxyzDslMaterialSpec {
  texture?: string;
  observable?: NsxyzDslObservable;
  color?: string | number;
  metalness?: number;
  roughness?: number;
  diagnostics: string[];
}

export interface NsxyzDslTransformSpec {
  rotation: [number, number, number];
  diagnostics: string[];
  declared?: boolean;
}

export type NsxyzDslModelFit = 'contain' | 'stretch';
export type NsxyzDslModelAlign = 'center' | 'floor';

export interface NsxyzDslModelSpec {
  previewSource?: string;
  detailSource?: string;
  source?: string;
  fit: NsxyzDslModelFit;
  align: NsxyzDslModelAlign;
  declared?: boolean;
  sourceDeclared?: boolean;
  fitDeclared?: boolean;
  alignDeclared?: boolean;
  /** Imported-model XYZ Euler correction in radians, applied before fitting. */
  reorientation?: [number, number, number];
  reorientationDeclared?: boolean;
  diagnostics: string[];
}

export type NsxyzDslContentSpec =
  | { kind?: undefined; diagnostics: string[] }
  | { kind: 'text'; text: string; diagnostics: string[] }
  | { kind: 'url'; url: string; diagnostics: string[] };

export interface NsxyzDslReferenceSpec {
  /** Source position of the explicit ref; retained across property-only patches. */
  declaredAt?: number;
  targetPath?: string;
  scale?: boolean;
  diagnostics: string[];
}

export interface NsxyzDslLightSpec {
  intensity: number;
  color: string | number;
  distance: number;
}

export interface NsxyzDslRepeatSpec {
  edge?: 'whole' | 'clip';
  axes: AxisName[];
  gap: number;
  invalid?: boolean;
}

export type SurfaceFace = 'top' | 'right' | 'bottom' | 'left' | 'front' | 'back';
export interface SurfacePanelSpec { thickness: number; color: string | number }
export interface NsxyzDslBoxShellSpec {
  origin?: 'inside' | 'outside';
  sizing?: 'inside' | 'outside';
  faces: Record<SurfaceFace, SurfacePanelSpec | null>;
  observable: Partial<Record<SurfaceFace, NsxyzDslObservable | true>>;
  invalid?: boolean;
}

export interface SpatialObject {
  physics?: import('./physicsParser').PhysicsProperties;
  selfOrigin?: 'inside' | 'outside' | 'auto' | 'invalid';
  boxGrid?: import('./boxGrid').BoxGridSpec | null;
  cell?: import('./boxGrid').CellSpec | null;
  gridDeclarations?: import('./propertyParser').NsxyzDslPropertyDeclaration[];
  surface?: import('./surfaceAttachment').SurfaceAttachment;
  surfaceDeclarations?: import('./propertyParser').NsxyzDslPropertyDeclaration[];
  boxShell?: NsxyzDslBoxShellSpec | null;
  repeat?: NsxyzDslRepeatSpec;
  light?: NsxyzDslLightSpec;
  viewPoint?: boolean;
  id: string;
  source: string;
  path: NsxyzDslPathSpec;
  namespace: string[];
  box?: NsxyzDslBoxSpec;
  material: NsxyzDslMaterialSpec;
  geometry: NsxyzDslGeometrySpec;
  transform: NsxyzDslTransformSpec;
  reference: NsxyzDslReferenceSpec;
  content: NsxyzDslContentSpec;
  model: NsxyzDslModelSpec;
  declarationOnly: boolean;
  lineNumber: number;
  unionGroupId?: string;
}

export interface ParseDiagnostic {
  line: number;
  message: string;
  source: string;
}

export interface ParseResult<T> {
  ok: boolean;
  value?: T;
  diagnostics: ParseDiagnostic[];
}
