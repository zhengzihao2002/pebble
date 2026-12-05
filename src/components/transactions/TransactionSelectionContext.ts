import { createContext } from 'react';
import type { LedgerRecord } from '@/types';

export const TransactionSelectionContext = createContext<{
  active: boolean;
  ids: ReadonlySet<string>;
  handleRow: (row: LedgerRecord | null, modified: boolean) => boolean;
} | null>(null);

/** Keyboard activation also fires button clicks, with a click count of zero. */
export function isBatchSelectionClick(event: { detail: number; metaKey: boolean; ctrlKey: boolean }) {
  if (event.detail === 0) return false;
  const usesCommand = /^(Mac|iPhone|iPad|iPod)/i.test(navigator.platform);
  return usesCommand ? event.metaKey : event.ctrlKey;
}
