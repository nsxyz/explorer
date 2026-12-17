import { transactionsToNsxyzDslSource } from '../viewer/transactions/transactionNsxyzDsl';
import { composeTransactionSources } from '../viewer/transactions/composeTransactionSources';
import type { RejectedTransaction } from '../viewer/transactions/types';
import type { NodeHistory } from './NetworkControls';
export type TenantKey = { publicKey: string };
export type TenantHistory = { reference: TenantKey; history: NodeHistory };
export type NetworkSource = { primarySource: string; rejected: RejectedTransaction[]; streams: { declarations: string }[]; source: string; skipped: number; tenantKeys: TenantKey[]; nestedTenantKeys: number };
export function canonicalKey(value: string): string {
  const text = value.trim();
  if (!text || text.length > 4096 || btoa(atob(text)) !== text) throw Error('Invalid tenant identity');
  return text;
}
export function normalizedTransaction(entry: NodeHistory['entries'][number]) {
  return { ...entry.transaction, id: entry.id };
}
export function networkSource(history: NodeHistory, tenants: TenantHistory[] = []): NetworkSource {
  const mapped = transactionsToNsxyzDslSource(history.entries.map(normalizedTransaction), { publicKey: history.key });
  let skipped = mapped.rejected.length, nestedTenantKeys = 0;
  const refs = new Map<string, TenantKey>();
  for (const ref of mapped.secondaryKeys) {
    try { const publicKey = canonicalKey(ref.publicKey); if (publicKey !== history.key) refs.set(publicKey, { publicKey }); }
    catch { skipped++; }
  }
  if (refs.size > 64) throw Error('This scene references more than 64 tenant keys; it was not partially loaded.');
  const streams = tenants.map(({ reference, history: tenant }) => {
    const expected = refs.get(reference.publicKey);
    if (!expected || tenant.key !== reference.publicKey) throw Error('Tenant does not belong to this scene');
    if (tenant.chain !== history.chain || tenant.network !== history.network || tenant.tip !== history.tip) throw Error('Tenant network or tip changed; refresh the scene');
    const result = transactionsToNsxyzDslSource(tenant.entries.map(normalizedTransaction), { publicKey: tenant.key });
    skipped += result.rejected.length;
    nestedTenantKeys += result.secondaryKeys.length;
    return { declarations: result.source };
  });
  const source = composeTransactionSources(mapped.source, streams);
  if (new TextEncoder().encode(source).length > 8 * 1024 * 1024) throw Error('Composed scene exceeds 8 MiB');
  return { primarySource: mapped.source, rejected: mapped.rejected, streams, source, skipped, tenantKeys: [...refs.values()], nestedTenantKeys };
}
