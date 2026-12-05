import { createContext } from 'react';
import type { Transaction } from '@/types';

export const TransactionSelectionContext = createContext<{
  active: boolean;
  ids: ReadonlySet<string>;
  startOrClear: () => void;
  toggle: (row: Transaction) => void;
} | null>(null);
