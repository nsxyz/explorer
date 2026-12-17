import { createNsxyzDslDeclarationParser, parseNsxyzDslDocument } from '../nsxyzdsl/parser';
import { canonicalNamespacePath } from '../nsxyzdsl/pathParser';

export interface SecondaryTransactionSourceDeclaration {
  source: string;
}
export interface ComposeTransactionSecondaryStream {
  declarations: readonly SecondaryTransactionSourceDeclaration[] | string;
  id?: string;
}

function declarationSources(declarations: readonly SecondaryTransactionSourceDeclaration[] | string): string[] {
  if (typeof declarations === 'string') {
    return declarations
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  }

  return declarations.map((declaration) => declaration.source.trim()).filter(Boolean);
}

function primaryDeclarationNamespaces(primaryNsxyzDslSource: string): Set<string> {
  const parsed = parseNsxyzDslDocument(primaryNsxyzDslSource);
  const namespaces = new Set<string>();

  (parsed.value ?? []).forEach((object) => {
    if (object.declarationOnly && object.namespace.length > 0) {
      namespaces.add(canonicalNamespacePath(object.namespace));
    }
  });

  return namespaces;
}

function namedInstanceIdentity(namespace: readonly string[]): string | undefined {
  return namespace.length > 0 ? `instance:${canonicalNamespacePath([...namespace])}` : undefined;
}

function primaryNamedInstanceIdentities(primaryNsxyzDslSource: string): Set<string> {
  const parsed = parseNsxyzDslDocument(primaryNsxyzDslSource);
  return new Set((parsed.value ?? [])
    .filter((object) => !object.declarationOnly)
    .map((object) => namedInstanceIdentity(object.namespace))
    .filter((identity): identity is string => identity !== undefined));
}

function namespaceIsPrimaryConsumer(namespace: readonly string[], primaryNamespaces: ReadonlySet<string>): boolean {
  if (namespace.length === 0) {
    return true;
  }

  return namespace.some((_, index) => primaryNamespaces.has(canonicalNamespacePath(namespace.slice(0, index + 1))));
}

function tenantDeclarations(lines: readonly string[], primaryNamespaces: ReadonlySet<string>): Array<{
  line: string;
  identity?: string;
}> {
  const parseDeclaration = createNsxyzDslDeclarationParser();
  return lines.flatMap((line, index) => {
    const parsed = parseDeclaration(line, index + 1);
    const declaration = parsed.value;
    if (!parsed.ok || !declaration || declaration.declarationOnly || !declaration.box || !namespaceIsPrimaryConsumer(declaration.namespace, primaryNamespaces)) return [];
    return [{ line, identity: namedInstanceIdentity(declaration.namespace) }];
  });
}

export function composeTransactionSources(
  primaryNsxyzDslSource: string,
  secondaryStreams: readonly ComposeTransactionSecondaryStream[],
): string {
  const primary = primaryNsxyzDslSource;
  const primaryNamespaces = primaryDeclarationNamespaces(primaryNsxyzDslSource);
  const occupiedIdentities = primaryNamedInstanceIdentities(primaryNsxyzDslSource);
  const composedSecondarySources = secondaryStreams.flatMap((stream) => {
    const lines = declarationSources(stream.declarations);

    const declarations = tenantDeclarations(lines, primaryNamespaces);
    const tenantIdentities = new Set(declarations
      .map(({ identity }) => identity)
      .filter((identity): identity is string => identity !== undefined));
    const blockedIdentities = new Set([...tenantIdentities].filter((identity) => occupiedIdentities.has(identity)));

    tenantIdentities.forEach((identity) => occupiedIdentities.add(identity));
    return declarations.flatMap(({ line, identity }) => identity && blockedIdentities.has(identity) ? [] : [line]);
  });

  return [primary, composedSecondarySources.join('\n')]
    .filter((source) => source.trim().length > 0)
    .join('\n');
}
