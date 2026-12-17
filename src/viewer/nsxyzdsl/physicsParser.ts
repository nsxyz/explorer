import type { NsxyzDslPropertyDeclaration } from './propertyParser';
export type Triple = [number, number, number];
export const NAMED_POINTS = ['center', 'left', 'right', 'bottom', 'top', 'front', 'back'] as const;
export type NamedPoint = typeof NAMED_POINTS[number];
export interface ForceAction { vector: Triple; point: NamedPoint | Triple; duration: number }
export interface PhysicsProperties { body?: { mass: number; motion: 'dynamic' | 'fixed' }; gravity?: Triple; action?: ForceAction }
export const PHYSICS_PROPERTIES = ['body', 'mass', 'gravity', 'action', 'vector', 'point', 'duration'];

export function parsePhysicsProperties(declarations: NsxyzDslPropertyDeclaration[]): PhysicsProperties {
  const values = new Map(declarations.map(d => [d.property, d.value]));
  const has = (key: string) => values.has(key);
  const number = (raw: string): number => {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()) || !Number.isFinite(Number(raw))) {
      throw Error('Physics values must be finite numbers.');
    }
    return Number(raw);
  };
  const triple = (raw: string): Triple => {
    const parts = raw.split(',');
    if (parts.length !== 3) throw Error('Physics vectors require three comma-separated values.');
    return parts.map(number) as Triple;
  };
  const result: PhysicsProperties = {};
  if (has('action')) {
    if (values.get('action') !== 'force') throw Error('Only action: force is supported.');
    if (declarations.some(d => !['action', 'vector', 'point', 'duration'].includes(d.property))) throw Error('Action declarations cannot also declare geometry, body properties, or defaults.');
    if (!has('vector') || !has('duration')) throw Error('A force action requires vector and duration.');
    const duration = number(values.get('duration')!);
    if (duration <= 0) throw Error('Action duration must be positive seconds.');
    const point = values.get('point') ?? 'center';
    if (!NAMED_POINTS.includes(point as NamedPoint)) throw Error('Use a named point or specify coordinates in the action path.');
    result.action = { vector: triple(values.get('vector')!), duration, point: point as NamedPoint };
    return result;
  }
  if (['vector', 'point', 'duration'].some(has)) throw Error('vector, point, and duration require action: force.');
  if (has('body')) {
    if (!['rigid', 'fixed'].includes(values.get('body')!)) throw Error('body must be rigid or fixed.');
    if (values.get('body') === 'fixed') {
      if (has('mass')) throw Error('Fixed bodies do not declare mass.');
      result.body = { mass: 0, motion: 'fixed' };
    } else {
      if (!has('mass')) throw Error('A rigid body requires mass in kilograms.');
      const mass = number(values.get('mass')!);
      if (mass <= 0) throw Error('Mass must be positive kilograms.');
      result.body = { mass, motion: 'dynamic' };
    }
  } else if (has('mass')) throw Error('mass requires body: rigid on the same declaration.');
  if (has('gravity')) result.gravity = triple(values.get('gravity')!);
  return result;
}
