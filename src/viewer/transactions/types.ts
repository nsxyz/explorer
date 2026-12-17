export interface NsxyzDslTransaction {
  time: number;
  nonce?: number;
  from?: string;
  to: string;
  recipientKind: 'tenant' | 'spatial';
  amount: number | string;
  fee: number;
  memo: string;
  id?: string;
}

export interface PrimaryHistoricalBaselineNsxyzDsl {
  source: string;
  rejected: RejectedTransaction[];
}

export interface RejectedTransaction {
  id: string;
  memoPreview: string;
  reasons: string[];
}

export interface SecondaryKeyReference {
  publicKey: string;
  sourceTransactionId: string;
  memoPreview: string;
}
