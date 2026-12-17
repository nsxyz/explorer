import { createNsxyzDslDeclarationParser } from '../nsxyzdsl/parser';
import type { ParseDiagnostic } from '../nsxyzdsl/types';
import type { NsxyzDslTransaction, PrimaryHistoricalBaselineNsxyzDsl, RejectedTransaction, SecondaryKeyReference } from './types';

// Remote transaction transport/validation can append either slash-prefixed
// zero/equal filler or a terminal equals marker with optional zero filler on
// the final axis size. This filler must not be stored as part of the renderable spatial
// declaration path. Keep this path-scoped: memo/content values may legitimately
// contain "=" and should not use this cleanup rule.
const TRAILING_FILLER_PATTERN = /\/[0=]+$/;
const TERMINAL_AXIS_SIZE_FILLER_PATTERN = /(?<prefix>\+\d+(?:[dcm])?\+)(?<size>[1-9]\d*?)(?<unit>[dcm])?0*=$/;
const MAX_MEMO_PREVIEW_LENGTH = 120;

function transactionFallbackId(transaction: NsxyzDslTransaction, index: number): string {
  return transaction.id ?? [transaction.time, trimTransactionPathFiller(transaction.to), index].join(':');
}

function previewMemo(memo: string): string {
  const compact = memo.replace(/\s+/g, ' ').trim();
  return compact.length > MAX_MEMO_PREVIEW_LENGTH
    ? `${compact.slice(0, MAX_MEMO_PREVIEW_LENGTH - 1)}…`
    : compact;
}

export function trimTransactionPathFiller(path: string): string {
  return path
    .trim()
    .replace(TRAILING_FILLER_PATTERN, '')
    .replace(TERMINAL_AXIS_SIZE_FILLER_PATTERN, '$<prefix>$<size>$<unit>');
}

export function trimTransactionMemoFiller(memo: string): string {
  return memo.trim();
}

export function normalizeNsxyzDslTransaction(transaction: NsxyzDslTransaction): NsxyzDslTransaction {
  const destination = transaction.to ?? '';

  return {
    ...transaction,
    // Base64 public keys can end in text that resembles terminal path filler
    // (for example, "+1d+10="). Keep them raw so node discovery can identify
    // secondary-key references before any spatial-path normalization occurs.
    to: transaction.recipientKind === 'tenant' ? destination : trimTransactionPathFiller(destination),
  };
}

export function normalizeNsxyzDslTransactions(transactions: readonly NsxyzDslTransaction[]): NsxyzDslTransaction[] {
  return transactions.map(normalizeNsxyzDslTransaction);
}

function isPlainHttpUrlMemo(memo: string): boolean {
  try {
    const url = new URL(memo);
    return memo.trim() === memo && (url.protocol === 'http:' || url.protocol === 'https:');
  } catch {
    return false;
  }
}

function encodeNsxyzDslContentValue(value: string): string {
  return encodeURIComponent(value);
}

function memoToContentProperties(memo: string): string {
  if (isPlainHttpUrlMemo(memo)) {
    return `content-kind: url; content-url-uri: ${encodeNsxyzDslContentValue(memo)}`;
  }

  return `content-kind: text; content-text-uri: ${encodeNsxyzDslContentValue(memo)}`;
}

function diagnosticsToReasons(diagnostics: readonly ParseDiagnostic[]): string[] {
  return diagnostics.map((diagnostic) => `Line ${diagnostic.line}: ${diagnostic.message}`);
}

function quoteNsxyzDslDeclaration(path: string, properties: string): string {
  return `"${path}" : "${properties.replace(/"/g, '\\"')}"`;
}

interface TransactionsToNsxyzDslSourceOptions {
  publicKey?: string;
}

export function transactionsToNsxyzDslSource(
  transactions: readonly NsxyzDslTransaction[],
  options: TransactionsToNsxyzDslSourceOptions = {},
): PrimaryHistoricalBaselineNsxyzDsl & {
  secondaryKeys: SecondaryKeyReference[];
} {
  const parseDeclaration = createNsxyzDslDeclarationParser();
  const validDeclaration = (result: ReturnType<typeof parseDeclaration>) => result.ok && result.diagnostics.length === 0 && !!result.value && (result.value.declarationOnly || !!result.value.box);
  const accepted: string[] = [];
  const rejected: RejectedTransaction[] = [];
  const secondaryKeys: SecondaryKeyReference[] = [];
  const publicKey = options.publicKey?.trim();


  transactions.forEach((transaction, index) => {
    if (publicKey && transaction.from !== publicKey) {
      return;
    }

    const memo = trimTransactionMemoFiller(transaction.memo ?? '');
    const rawDestination = transaction.to ?? '';
    if (transaction.recipientKind === 'tenant') {
      return secondaryKeys.push({
        publicKey: rawDestination,
        sourceTransactionId: transactionFallbackId(transaction, index),
        memoPreview: previewMemo(`${rawDestination}: ${memo}`),
      });
    }
    const path = trimTransactionPathFiller(rawDestination);
    const id = transactionFallbackId(transaction, index);

    if (!path) {
      return;
    }

    let source = quoteNsxyzDslDeclaration(path, memo);
    let parsed = parseDeclaration(source, index + 1);
    // An explicit box is structural. Never turn a bad instance into a
    // namespace default (or a content card on a conflicting recipient).
    if (!validDeclaration(parsed) && memo && !/(?:^|;)\s*xyz\s*:/.test(memo)) {
      source = quoteNsxyzDslDeclaration(path, memoToContentProperties(memo));
      parsed = parseDeclaration(source, index + 1);
    }

    if (validDeclaration(parsed)) {
      accepted.push(source);
      return;
    }

    const reasons = diagnosticsToReasons(parsed.diagnostics);
    rejected.push({
      id,
      memoPreview: previewMemo(`${path}: ${memo}`),
      reasons: reasons.length > 0 ? reasons : ['Transaction path and memo did not form valid spatial declaration coordinates, namespaces, or properties.'],
    });
  });

  return {
    source: accepted.join('\n'),
    rejected,
    secondaryKeys,
  };
}
