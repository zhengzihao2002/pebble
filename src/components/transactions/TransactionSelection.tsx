'use client';

import { useContext, useEffect, useState, type ReactNode } from 'react';
import { CheckSquare, Pencil, Trash2, X } from 'lucide-react';
import type { Account } from '@/lib/data/mappers';
import type { LedgerRecord, Transaction } from '@/types';
import { useQuietSync } from '@/components/offline/QuietSyncProvider';
import { ModalFrame } from '@/components/shared/ModalFrame';
import { ModalCloseButton } from '@/components/shared/ModalCloseButton';
import { callMutation } from '@/lib/actions/callAction';
import { changeTransactionsAction } from '@/lib/actions/pebble';
import { formatCurrency } from '@/lib/format';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { translateActionError } from '@/lib/i18n/actionErrors';
import { quietSyncIsPaused } from '@/lib/offline/quietSync';
import { usePebbleStore } from '@/store/usePebbleStore';
import { TransactionSelectionContext } from './TransactionSelectionContext';

export function TransactionSelectionButton() {
  const selection = useContext(TransactionSelectionContext);
  const { locale } = useTranslation();
  if (!selection) return null;
  const zh = locale === 'zh';
  return (
    <div className="pb-txn-selection-entry">
      <button type="button" className="pill" aria-pressed={selection.active} onClick={selection.startOrClear}
        title={zh ? '也可以按住 ⌘ 或 Ctrl 点按交易' : 'You can also ⌘-click or Ctrl-click a transaction'}>
        <CheckSquare size={16} aria-hidden="true" />{zh ? '多选交易' : 'Select transactions'}
      </button>
    </div>
  );
}

export function TransactionSelection({ children, accounts, transactions }: {
  children: ReactNode;
  accounts: Account[];
  transactions: Transaction[];
}) {
  const { d, locale } = useTranslation();
  const zh = locale === 'zh';
  const privateOn = usePebbleStore(state => state.privacyOn);
  const { refreshAfterSave } = useQuietSync();
  const [selectionMode, setSelectionMode] = useState(false);
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());
  const [review, setReview] = useState<'edit' | 'delete' | null>(null);
  const [date, setDate] = useState('');
  const [accountId, setAccountId] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const selected = transactions.filter(row => ids.has(row.id));
  const active = selectionMode || ids.size > 0;
  const includesPaidPurchase = selected.some(row => row.type === 'expense' && row.creditCardPayoff);
  const activeAccounts = accounts.filter(account => account.status === 'active' && !account.isGhost);
  const totals = selected.reduce((sum, row) => {
    const cents = Math.round(Math.abs(row.amount) * 100);
    if (row.type === 'income') sum.income += cents;
    else sum.expense += cents;
    return sum;
  }, { income: 0, expense: 0 });

  const clear = () => {
    setIds(new Set());
    setSelectionMode(false);
    setNotice('');
  };

  useEffect(() => {
    if (!active || review || busy) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        setIds(new Set());
        setSelectionMode(false);
        setNotice('');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active, review, busy]);

  const toggle = (row: Transaction) => {
    if (busy || review) return;
    if (!ids.has(row.id) && ids.size >= 100) {
      setNotice(zh ? '每次最多选择 100 笔' : 'Select up to 100 at a time.');
      return;
    }
    setNotice('');
    setIds(previous => {
      const next = new Set(previous);
      if (next.has(row.id)) next.delete(row.id);
      else next.add(row.id);
      return next;
    });
  };

  const handleRow = (row: LedgerRecord | null, modified: boolean) => {
    if (modified || selectionMode) {
      if (modified) setSelectionMode(false);
      if (row && row.type !== 'adjustment') toggle(row);
      else setNotice(zh ? '请选择支出或收入交易。' : 'Select an expense or income transaction.');
      return true;
    }
    if (active || notice) clear();
    return false;
  };

  const run = async () => {
    if (!review || !selected.length || busy || includesPaidPurchase || (review === 'edit' && !accountId && !date)) return;
    setBusy(true);
    const deferPageRefresh = quietSyncIsPaused();
    const result = await callMutation(changeTransactionsAction, {
      rows: selected.map(({ id, type, date, accountId }) => ({ id, type, date, accountId })),
      change: review === 'delete' ? { kind: 'delete' } : { kind: 'edit', accountId: accountId || undefined, date: date || undefined },
      deferPageRefresh,
    });
    if (result.ok && result.applied.length) {
      await refreshAfterSave('transaction', { refreshCurrent: deferPageRefresh });
      setIds(new Set(result.failures.map(row => row.id)));
      setSelectionMode(false);
    }
    if (!result.ok) setNotice(translateActionError(d, locale, result));
    else if (result.failures.length) {
      const counts = zh
        ? `已处理 ${result.applied.length} 笔，${result.failures.length} 笔未更改。`
        : `${result.applied.length} applied. ${result.failures.length} unchanged.`;
      setNotice(`${counts} ${translateActionError(d, locale, result.failures[0].failure)}`);
    } else setNotice(zh ? `已处理 ${result.applied.length} 笔交易。` : `${result.applied.length} transactions ${review === 'delete' ? 'deleted' : 'updated'}.`);
    setBusy(false);
    setReview(null);
  };

  const startReview = (mode: 'edit' | 'delete') => {
    setDate('');
    setAccountId('');
    setReview(mode);
  };
  const count = zh ? `已选 ${selected.length} 笔` : `${selected.length} selected`;

  return (
    <TransactionSelectionContext.Provider value={{ active, ids, handleRow, startOrClear: () => {
      if (!busy && !review) {
        if (active) clear();
        else setSelectionMode(true);
      }
    } }}>
      {children}
      {(active || notice) && (
        <section className="pb-txn-selection card" aria-label={zh ? '所选交易' : 'Selected transactions'}>
          <div className="pb-txn-selection-head">
            <div aria-live="polite"><strong>{count}</strong>
              {selected.length > 0 && !privateOn && <div className="pb-txn-selection-totals font-mono-tab">
                <span>{zh ? '净额' : 'Net'} <strong>{formatCurrency((totals.income - totals.expense) / 100)}</strong></span>
                <span>{zh ? '收入' : 'In'} {formatCurrency(totals.income / 100)}</span>
                <span>{zh ? '支出' : 'Out'} {formatCurrency(totals.expense / 100)}</span>
              </div>}
            </div>
            <button type="button" className="pill" onClick={clear} disabled={busy} aria-label={zh ? '清除选择' : 'Clear selection'}><X size={17} /></button>
          </div>
          {!selected.length && active && <p>{zh ? '点按交易以选择。' : 'Tap a transaction to select it.'}</p>}
          {notice && <p role="status">{notice}</p>}
          {includesPaidPurchase && <p>{zh ? '已结清的交易可计入合计。请取消选择这些交易后再批量编辑或删除。' : 'Paid purchases count toward the total. Deselect them to edit or delete the other transactions.'}</p>}
          {selected.length > 0 && <div className="pb-txn-selection-actions">
            <button type="button" className="pill" onClick={() => startReview('edit')} disabled={busy || includesPaidPurchase}>
              <Pencil size={14} />{zh ? '批量编辑' : 'Edit selected'}
            </button>
            <button type="button" className="pill pb-txn-selection-delete" onClick={() => startReview('delete')} disabled={busy || includesPaidPurchase}>
              <Trash2 size={14} />{zh ? '批量删除' : 'Delete selected'}
            </button>
          </div>}
        </section>
      )}
      {review && <ModalFrame onClose={() => setReview(null)} busy={busy} labelledBy="pb-txn-batch-title" maxWidth={460}>
        {close => <>
          <div className="pb-modal-head pb-txn-selection-head">
            <h2 id="pb-txn-batch-title">{review === 'delete' ? zh ? '删除所选交易？' : 'Delete selected transactions?' : zh ? '编辑所选交易' : 'Edit selected transactions'}</h2>
            <ModalCloseButton onClick={close} disabled={busy} />
          </div>
          <div className="pb-modal-body themed-scroll">
            {review === 'delete' ? <p>{zh ? `永久删除这 ${selected.length} 笔交易？这会更改账户余额。` : `Permanently delete these ${selected.length} transactions? This will change account balances.`}</p> :
              <div className="pb-txn-batch-fields">
                <p>{count}</p>
                <label>{zh ? '账户' : 'Account'}
                  <select value={accountId} onChange={event => setAccountId(event.target.value)} disabled={busy}>
                    <option value="">{zh ? '保持原账户' : 'Keep existing accounts'}</option>
                    {activeAccounts.filter(account => account.kind !== 'credit' || selected.every(row => row.type === 'expense')).map(account =>
                      <option key={account.id} value={account.id}>{account.name}{account.last4 ? ` · ${account.last4}` : ''}</option>)}
                  </select>
                </label>
                <label>{zh ? '交易日期（留空保留原日期）' : 'Transaction date (leave blank to keep dates)'}
                  <input type="date" value={date} onChange={event => setDate(event.target.value)} disabled={busy} />
                </label>
              </div>}
          </div>
          <div className="pb-modal-foot pb-txn-selection-actions">
            <button type="button" className="pill" onClick={close} disabled={busy}>{zh ? '取消' : 'Cancel'}</button>
            <button type="button" className={review === 'delete' ? 'pill pb-txn-selection-delete' : 'btn-primary'}
              disabled={busy || !selected.length || (review === 'edit' && !date && !accountId)} onClick={() => void run()}>
              {busy ? zh ? '处理中…' : 'Applying…' : review === 'delete' ? zh ? '确认删除' : 'Delete permanently' : zh ? '应用更改' : 'Apply changes'}
            </button>
          </div>
        </>}
      </ModalFrame>}
    </TransactionSelectionContext.Provider>
  );
}
