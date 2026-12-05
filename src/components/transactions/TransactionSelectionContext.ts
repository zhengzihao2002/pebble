import { createContext } from 'react';
import type { LedgerRecord } from '@/types';

export const TransactionSelectionContext = createContext<{
  active: boolean;
  ids: ReadonlySet<string>;
  startOrClear: () => void;
  handleRow: (row: LedgerRecord | null, modified: boolean) => boolean;
} | null>(null);
