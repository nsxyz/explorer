export interface NsxyzDslPropertyDeclaration {
  property: string;
  value: string;
  source: string;
}

export function parsePropertyDeclarations(source: string): { declarations: NsxyzDslPropertyDeclaration[]; diagnostics: string[] } {
  const declarations: NsxyzDslPropertyDeclaration[] = [];
  const diagnostics: string[] = [];

  source
    .split(';')
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .forEach((declaration) => {
      const [rawProperty, ...rawValueParts] = declaration.split(':');
      const property = rawProperty.trim();
      const value = rawValueParts.join(':').trim();

      if (!property || !value) {
        if (property === 'xyz' || property === 'self-origin' || property === 'surface' || property === 'box-shell' || property.startsWith('box-shell-') || property.startsWith('observable-')) declarations.push({ property, value, source: declaration });
        diagnostics.push(`Ignoring malformed declaration "${declaration}".`);
        return;
      }

      declarations.push({ property, value, source: declaration });
    });

  return { declarations, diagnostics };
}

const PROPERTY_ALIASES = new Map<string, string>([
  ['rotate', 'rotation'], ['content-text-uri', 'content-text'], ['content-url-uri', 'content-url'],
  ['flare', 'taper'], ['pinch', 'bulge'], ['compress', 'stretch'], ['jog', 'offset'],
]);

/** Aliases address the same local override, including when it is unset. */
export function propertyIdentity(property: string): string {
  return PROPERTY_ALIASES.get(property) ?? property;
}

/** Fold explicit local properties; no inherited or reference values are copied. */
export function composePropertyDeclarations(
  previous: readonly NsxyzDslPropertyDeclaration[],
  updates: readonly NsxyzDslPropertyDeclaration[],
): NsxyzDslPropertyDeclaration[] {
  const result = new Map(previous.map(declaration => [propertyIdentity(declaration.property), declaration]));
  for (const declaration of updates) {
    if (declaration.property === 'all' && declaration.value === 'unset') { result.clear(); continue; }
    const identity = propertyIdentity(declaration.property);
    result.delete(identity);
    if (declaration.value !== 'unset') result.set(identity, declaration);
  }
  return [...result.values()];
}
