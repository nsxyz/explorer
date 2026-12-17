import { parsePhysicsProperties, PHYSICS_PROPERTIES, type PhysicsProperties } from './physicsParser';
import { DEFORMATION_PROPERTIES } from './deformation';
import { GRID_PROPERTIES } from './boxGrid';
import { parseSurfaceAttachment } from './surfaceAttachment';
import { SURFACE_PROPERTIES } from './boxShellParser';
import { parseRepeatDeclaration } from './repeatParser';
import { parseContentDeclaration } from './contentParser';
import { parseGeometryDeclaration } from './geometryParser';
import { parseMaterialDeclaration, SUPPORTED_MATERIAL_KEYS } from './materialParser';
import { parsePropertyDeclarations } from './propertyParser';
import { parseReferenceDeclaration } from './referenceParser';
import { parseTransformDeclaration } from './transformParser';
import { parseModelDeclaration } from './modelParser';
import type {
  NsxyzDslContentSpec,
  NsxyzDslGeometrySpec,
  NsxyzDslMaterialSpec,
  NsxyzDslReferenceSpec,
  NsxyzDslTransformSpec,
} from './types';

export const SUPPORTED_OBJECT_PROPERTIES = new Set([
  ...PHYSICS_PROPERTIES,
  ...SUPPORTED_MATERIAL_KEYS,
  ...SURFACE_PROPERTIES,
  ...GRID_PROPERTIES,
  ...DEFORMATION_PROPERTIES,
  'box-shell',
  'self-origin',
  'surface',
  'view-point',
  'light-source',
  'light-intensity',
  'light-color',
  'light-distance',
  'geometry',
  'box-radius',
  'puff',
  'operation',
  'rotation',
  'rotate',
  'ref',
  'ref-scale',
  'repeat',
  'repeat-gap',
  'repeat-edge',
  'content-kind',
  'content-text',
  'content-text-uri',
  'content-url',
  'content-url-uri',
  'model',
  'model-preview',
  'model-detail',
  'model-fit',
  'model-align',
  'reset-axes',
]);

export interface NsxyzDslObjectPropertiesSpec {
  physics: PhysicsProperties;
  selfOrigin?: import('./types').SpatialObject['selfOrigin'];
  gridDeclarations?: import('./propertyParser').NsxyzDslPropertyDeclaration[];
  surface?: import('./surfaceAttachment').SurfaceAttachment;
  surfaceDeclarations?: import('./propertyParser').NsxyzDslPropertyDeclaration[];
  boxShell?: import('./types').NsxyzDslBoxShellSpec | null;
  repeat?: import('./types').NsxyzDslRepeatSpec;
  light?: import('./types').NsxyzDslLightSpec;
  viewPoint?: boolean;
  material: NsxyzDslMaterialSpec;
  geometry: NsxyzDslGeometrySpec;
  transform: NsxyzDslTransformSpec;
  reference: NsxyzDslReferenceSpec;
  content: NsxyzDslContentSpec;
  model: import('./types').NsxyzDslModelSpec;
  diagnostics: string[];
}

export function parseObjectProperties(source: string): NsxyzDslObjectPropertiesSpec {
  const { declarations, diagnostics } = parsePropertyDeclarations(source);
  const repeat = parseRepeatDeclaration(declarations, diagnostics);
  const material = parseMaterialDeclaration(declarations.filter(d => d.property !== 'observable' || !d.value.includes(',')));
  const geometry = parseGeometryDeclaration(declarations);
  const transform = parseTransformDeclaration(declarations);
  const reference = parseReferenceDeclaration(declarations);
  const content = parseContentDeclaration(declarations);
  const model = parseModelDeclaration(declarations);
  const unsupportedDiagnostics = declarations
    .filter(({ property }) => !SUPPORTED_OBJECT_PROPERTIES.has(property))
    .map(
      ({ property }) => `Ignoring unsupported object property "${property}".`,
    );

  const marker = declarations.filter(({ property }) => property === 'view-point').at(-1);
  if (marker && !['true', 'false'].includes(marker.value)) diagnostics.push('view-point must be true or false.');

  const lightValue = declarations.filter(d => d.property === 'light-source').at(-1)?.value;
  if (lightValue !== undefined && !['true', 'false', 'point'].includes(lightValue)) diagnostics.push('light-source must be true, false, or point.');
  const enabled = lightValue === 'true' || lightValue === 'point';
  const numericLight = (key: string, fallback: number) => {
    const raw = declarations.filter(d => d.property === key).at(-1)?.value;
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) { diagnostics.push(`${key} must be a finite non-negative number.`); return fallback; }
    return value;
  };
  const intensity = numericLight('light-intensity', 10);
  const distance = numericLight('light-distance', 0);
  const colorDeclaration = declarations.filter(d => d.property === 'light-color').at(-1);
  const lightMaterial = parseMaterialDeclaration(colorDeclaration ? [{ ...colorDeclaration, property: 'color' }] : []);
  diagnostics.push(...lightMaterial.diagnostics);
  if (!enabled && declarations.some(d => d.property.startsWith('light-') && d.property !== 'light-source')) diagnostics.push('Light options require light-source: true or point.');

  const originValue = declarations.filter(d => d.property === 'self-origin').at(-1)?.value;
  const selfOrigin = originValue === undefined || originValue === 'inside' || originValue === 'outside' || originValue === 'auto' ? originValue : 'invalid';
  if (selfOrigin === 'invalid') diagnostics.push('self-origin requires inside, outside, or auto.');

  return {
    physics: parsePhysicsProperties(declarations),
    selfOrigin,
    gridDeclarations: declarations.filter(d => GRID_PROPERTIES.includes(d.property)),
    surfaceDeclarations: declarations.filter(d => d.property === 'box-shell' || d.property === 'observable' || SURFACE_PROPERTIES.includes(d.property)),
    surface: parseSurfaceAttachment(declarations, diagnostics),
    repeat,
    light: enabled ? { intensity, distance, color: lightMaterial.color ?? '#ffffff' } : undefined,
    viewPoint: marker?.value === 'true',
    material,
    geometry,
    transform,
    reference,
    content,
    model,
    diagnostics: [
      ...diagnostics,
      ...material.diagnostics,
      ...geometry.diagnostics,
      ...transform.diagnostics,
      ...reference.diagnostics,
      ...content.diagnostics,
      ...model.diagnostics,
      ...unsupportedDiagnostics,
    ],
  };
}
