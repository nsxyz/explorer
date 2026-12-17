import type { AxisName, NsxyzDslAxisSpec, NsxyzDslBoxSpec, ParseDiagnostic, ParseResult, SpatialObject } from './types';
import { composePropertyDeclarations, parsePropertyDeclarations, type NsxyzDslPropertyDeclaration } from './propertyParser';
import { parseObjectProperties, SUPPORTED_OBJECT_PROPERTIES } from './objectDeclarationParser';
import { parseNsxyzDslPath, parsePathAxisSpec, parsePathBoxSpec, parsePathNumber } from './pathParser';

const DECLARATION_PATTERN = /^\s*"(?<box>[^"]+)"\s*:\s*"(?<properties>[^"]*)"\s*$/;

export function parseCompactNumber(raw: string): number {
  return parsePathNumber(raw);
}

export function parseAxisSpec(raw: string, axis: AxisName): NsxyzDslAxisSpec {
  return parsePathAxisSpec(raw, axis);
}

export function parseBoxSpec(source: string): NsxyzDslBoxSpec {
  return parsePathBoxSpec(source);
}

interface DeclarationSnapshot { declarations: NsxyzDslPropertyDeclaration[]; referenceLine?: number }

/** An isolated parse, without prior declarations. Use a stream parser for patches. */
export function parseNsxyzDslDeclaration(line: string, lineNumber = 1): ParseResult<SpatialObject> {
  return parseDeclaration(line, lineNumber);
}

/** Each caller owns its history, so tenants and independent documents cannot leak state. */
export function createNsxyzDslDeclarationParser() {
  const history = new Map<string, DeclarationSnapshot>();
  return (line: string, lineNumber = 1) => parseDeclaration(line, lineNumber, history);
}

function parseDeclaration(line: string, lineNumber: number, history?: Map<string, DeclarationSnapshot>): ParseResult<SpatialObject> {
  const match = line.match(DECLARATION_PATTERN);
  const diagnostics: ParseDiagnostic[] = [];

  if (!match?.groups) {
    return {
      ok: false,
      diagnostics: [
        {
          line: lineNumber,
          source: line,
          message: 'Declaration must look like "+2d+4d/+0d+6d/+1d+3d" : "geometry: box; color: blue; metalness: 0.1".',
        },
      ],
    };
  }

  try {
    let path = parseNsxyzDslPath(match.groups.box);
    const updates = parsePropertyDeclarations(match.groups.properties);
    // Coordinates belong to this line alone. Resolve them before choosing a
    // history stream so a memo box cannot become an inherited default.
    const coordinates = updates.declarations.filter(d => d.property === 'xyz');
    if (coordinates.length) {
      if (coordinates.length !== 1) throw Error('Specify xyz only once per declaration.');
      if (path.actionTarget || !path.isDeclarationOnly || !path.namespace.length) {
        throw Error('xyz requires a namespace without coordinates or an action target.');
      }
      const axes = coordinates[0].value;
      // Parse only a box, never a path supplied by the memo.
      let box: NsxyzDslBoxSpec;
      try {
        box = parsePathBoxSpec(axes);
      } catch (error) {
        throw Error(`Invalid xyz box. ${error instanceof Error ? error.message : 'Expected X/Y/Z axes.'}`);
      }
      path = { ...path, canonicalPath: path.canonicalPath + axes, box, isDeclarationOnly: false };
      updates.declarations = updates.declarations.filter(d => d.property !== 'xyz');
    }
    const action = path.actionTarget || updates.declarations.some(d => d.property === 'action');
    const identity = !action && path.namespace.length ? `${path.isDeclarationOnly ? 'defaults' : 'instance'}:${path.namespace.join('/')}` : undefined;
    const previous = identity ? history?.get(identity) : undefined;
    for (const declaration of updates.declarations) {
      if (declaration.property === 'all' && declaration.value !== 'unset') throw Error('all only supports unset.');
      if (declaration.value === 'unset' && declaration.property !== 'all' && !SUPPORTED_OBJECT_PROPERTIES.has(declaration.property)) throw Error(`Cannot unset unsupported property "${declaration.property}".`);
    }
    const declarations = action ? updates.declarations : composePropertyDeclarations(previous?.declarations ?? [], updates.declarations);
    const properties = parseObjectProperties(declarations.map(d => `${d.property}: ${d.value}`).join('; '));
    properties.diagnostics.unshift(...updates.diagnostics);
    const referenceLine = properties.reference.targetPath
      ? updates.declarations.some(d => d.property === 'ref' || d.property === 'all') ? lineNumber : previous?.referenceLine ?? lineNumber
      : undefined;
    properties.reference.declaredAt = referenceLine;
    if (/(?:^|;)\s*action\s*:/.test(match.groups.properties) && !properties.physics.action) throw Error('Invalid action declaration.');
    if (path.actionTarget) {
      if (!properties.physics.action) throw Error('An explicit +Body target requires action: force.');
      const hasPointProperty = /(?:^|;)\s*point\s*:/.test(match.groups.properties);
      if (path.actionTarget.point) {
        if (hasPointProperty) throw Error('Choose path coordinates or a named point, not both.');
        properties.physics.action.point = path.actionTarget.point;
      }
    }
    if (properties.physics.action && !path.actionTarget) throw Error('Actions must address an explicit +Body target.');
    if (properties.physics.body && path.isDeclarationOnly) throw Error('body requires a concrete box declaration.');
    if (properties.physics.gravity && path.isDeclarationOnly) throw Error('gravity requires a concrete component declaration.');


    if (identity && properties.diagnostics.length === 0) history?.set(identity, { declarations, referenceLine });
    return {
      ok: true,
      value: {
        id: properties.physics.action ? `action-${lineNumber}` : path.namespace.length > 0 ? path.canonicalPath : `node-${lineNumber}`,
        source: line,
        physics: properties.physics,
        path,
        namespace: path.namespace,
        box: path.box,
        gridDeclarations: properties.gridDeclarations,
        surfaceDeclarations: properties.surfaceDeclarations,
        selfOrigin: properties.selfOrigin,
        surface: properties.surface,
        repeat: properties.repeat,
        light: properties.light,
        material: properties.material,
        geometry: properties.geometry,
        transform: properties.transform,
        reference: properties.reference,
        content: properties.content,
        model: properties.model,
        viewPoint: properties.viewPoint,
        declarationOnly: path.isDeclarationOnly,
        lineNumber,
      },
      diagnostics: properties.diagnostics.map((message) => ({ line: lineNumber, source: line, message })),
    };
  } catch (error) {
    diagnostics.push({
      line: lineNumber,
      source: line,
      message: error instanceof Error ? error.message : 'Unknown parse error.',
    });

    return { ok: false, diagnostics };
  }
}

export function parseNsxyzDslDocument(source: string): ParseResult<SpatialObject[]> {
  const parseDeclaration = createNsxyzDslDeclarationParser();
  const objects: SpatialObject[] = [];
  const diagnostics: ParseDiagnostic[] = [];

  source
    .split('\n')
    .map((line, index) => ({ line, lineNumber: index + 1 }))
    .filter(({ line }) => line.trim().length > 0)
    .forEach(({ line, lineNumber }) => {
      const result = parseDeclaration(line, lineNumber);

      diagnostics.push(...result.diagnostics);

      if (result.ok && result.value) {
        objects.push({ ...result.value, id: result.value.namespace.length > 0 ? result.value.id : `node-${objects.length + 1}` });
      }
    });

  return {
    ok: diagnostics.length === 0,
    value: objects,
    diagnostics,
  };
}
