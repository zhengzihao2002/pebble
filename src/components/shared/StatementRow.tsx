'use client';
import { canSeePartnerBalances } from '@/lib/partner';
import { usePartnerView } from '@/components/partner/PartnerViewContext';

import { RollingAmount, RollingMoneyText } from '@/components/shared/RollingAmount';
import { useContext, useEffect, useState, type KeyboardEvent } from 'react';
import { Banknote, SlidersHorizontal, CircleHelp, CreditCard, Landmark, Coins } from 'lucide-react';
import type { CategoryMeta, LedgerRecord } from '@/types';
import type { Account } from '@/lib/data/mappers';
import { formatCurrency, formatDate } from '@/lib/format';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { categoryLabel } from '@/lib/i18n/enumLabels';
import { highlight as markHits } from '@/components/transactions/highlight';
import { BalanceFigure } from '@/components/transactions/BalanceFigure';
import { isBatchSelectionClick, TransactionSelectionContext } from '@/components/transactions/TransactionSelectionContext';
import { TransactionIcon } from './TransactionIcon';

// Rows are selectable text now that long-press is gone, so a drag that ends
// inside the row would otherwise fire onClick and open the modal mid-selection.
const hasTextSelection = () =>
  typeof window !== 'undefined' && (window.getSelection()?.toString().length ?? 0) > 0;

interface StatementRowProps {
  txn: LedgerRecord;
  /** Every account's balance after this record, keyed by account id. */
  balancesAfter: Record<string, number>;
  /** Needed for names and ordering - accounts are user data, not a fixed pair. */
  accounts: Account[];
  totalBalanceAfter: number;
  onOpenDetail: (txn: LedgerRecord) => void;
  categoryMeta: CategoryMeta;
  // Everything below is OPTIONAL and off by default, so the CSV import's
  // read-only preview (which passes none of them) renders exactly as before.
  /** Show the date in the subtitle. Off inside a day group, whose header already says it. */
  showDate?: boolean;
  /** Trimmed, lower-cased search text to mark in the title and subtitle. */
  highlight?: string;
  /**
   * Keyboard-operable: the row becomes role=button with tabIndex 0, Enter or
   * Space opens it, and Up/Down move between rows of the same list. Off for
   * the import preview, whose rows open nothing.
   */
  keyboard?: boolean;
  /**
   * Desktop ledger layout. Adds an account column and a separate
   * balance-after column; the grid itself is switched on by a container
   * query on the surrounding statement (.pb-txn-stmt), so a narrow card keeps
   * the two-line row with no JS.
   */
  ledger?: boolean;
  /** Account lens: also show this account's own running balance, and a Total line in the breakdown. */
  lensAccountId?: string;
}

export function StatementRow({
  txn, balancesAfter, accounts, totalBalanceAfter, onOpenDetail, categoryMeta,
  showDate = true, highlight, keyboard = false, ledger = false, lensAccountId,
}: StatementRowProps) {
  const { d, t, locale } = useTranslation();
  const partner = usePartnerView();
  const balancesVisible = !partner || ledger && canSeePartnerBalances(partner.data.permissions);
  const amountVisible = !partner || partner.data.permissions.amounts === true;

  // Adjustments have no category. They are manual balance corrections, so
  // they get their own icon and a neutral treatment rather than being coloured
  // as income or spending.
  const selection = useContext(TransactionSelectionContext);
  const selectable = txn.type !== 'adjustment';
  const selected = selectable && selection?.ids.has(txn.id);
  const isAdjustment = txn.type === 'adjustment';
  const meta = isAdjustment ? undefined : categoryMeta[txn.category];
  // No category at all: only a not-yet-imported row in the CSV import preview,
  // since stored transactions always have one. A neutral question mark until a
  // category is chosen, rather than the income banknote.
  const uncategorised = !isAdjustment && !txn.category;
  const Icon = isAdjustment ? SlidersHorizontal : uncategorised ? CircleHelp : (meta ? meta.icon : Banknote);
  const isIncome = txn.type === 'income';

  // txn.category is either a real category NAME (user data) or one of the
  // two income literals - categoryLabel() handles both, translating only
  // the latter.
  const categoryText = isAdjustment ? d.txn.balanceAdjustment : uncategorised ? (partner ? d.partner.censored : '') : categoryLabel(d, txn.category);

  const accentColor = isAdjustment || uncategorised
    ? 'var(--ink-soft)'
    : (isIncome ? 'var(--income)' : (meta ? meta.color : 'var(--ink-soft)'));
  const accentBg = isAdjustment || uncategorised
    ? 'var(--mist)'
    : (isIncome ? 'var(--income-soft)' : `${meta ? meta.color : '#999999'}20`);
  // Green for money in, red for money out, grey for corrections.
  const amountColor = isAdjustment
    ? 'var(--ink-soft)'
    : (isIncome ? 'var(--income)' : 'var(--expense)');
  const amountPrefix = isAdjustment ? (txn.amount > 0 ? '+' : '') : (isIncome ? '+' : '');

  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  // Touch has no hover. Tapping the balance line expands the same per-account
  // figures inline instead - inline rather than in a popover because a popover
  // anchored to a tap lands under the finger that opened it.
  const [expanded, setExpanded] = useState(false);

  // ONE MECHANISM PER DEVICE. Touch browsers synthesise mouseenter and
  // mousemove on tap but never fire mouseleave, so the tooltip appeared,
  // stuck, and flickered against the inline expansion. Gating on a real
  // pointer rather than trying to suppress the synthetic events: a mouse
  // hovers, a finger taps, and neither gets the other's behaviour.
  //
  // Resolved in an effect, not during render: matchMedia does not exist on
  // the server, and reading it while rendering would mismatch hydration.
  const [canHover, setCanHover] = useState(false);
  useEffect(() => {
    setCanHover(window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  }, []);

  // Shown when the balance is non-zero, OR when this is the account the record
  // itself belongs to.
  //
  // The second clause is the point: a transaction that takes an account to
  // exactly zero must still list it, because zero IS the result of what just
  // happened. On the NEXT record, if that account is not involved, it drops
  // off - a zero for an untouched account carries no information, and with
  // several accounts the list would be mostly zeroes.
  //
  // Shared by both displays so they cannot disagree about what is worth
  // showing.
  const nonZeroAccounts = accounts.filter(
    (a) => Math.abs(balancesAfter[a.id] ?? 0) >= 0.005 || a.id === txn.accountId,
  );

  const lensAccount = lensAccountId ? accounts.find((a) => a.id === lensAccountId) : undefined;
  const payoff = txn.type === 'expense' ? txn.creditCardPayoff : undefined;
  const shadow = payoff !== undefined && lensAccountId === payoff.cardId;
  const payer = accounts.find((a) => a.id === txn.accountId);
  const account = payoff ? accounts.find((a) => a.id === payoff.cardId) : payer;
  const accountName = partner && !partner.data.permissions.accounts ? d.partner.censored : account?.name ?? payoff?.cardName ?? txn.paymentMethod;
  const RowAccountIcon = payoff || account?.kind === 'credit' ? CreditCard : account?.kind === 'bank' ? Landmark : Coins;
  const restParts: string[] = [];
  if (txn.type === 'expense' && txn.tag) restParts.push(txn.tag);
  if (payoff) restParts.push(shadow
    ? t(d.ux.transactions.cardPaidFrom, { account: payer?.name ?? txn.paymentMethod })
    : accountName);
  if (showDate) restParts.push(formatDate(txn.date, locale));

  // "Near the mouse," offset so the tooltip doesn't sit directly under the
  // cursor, with a clamp so it doesn't get cut off near a screen edge. The
  // height grows with the number of accounts listed (a fixed 76px estimate
  // let a long list run past the bottom edge).
  const updateHoverPos = (e: React.MouseEvent<HTMLDivElement>) => {
    const lines = Math.max(1, nonZeroAccounts.length) + (lensAccount ? 1 : 0);
    const TOOLTIP_W = 170, TOOLTIP_H = 24 + lines * 19, OFFSET = 14;
    let x = e.clientX + OFFSET;
    let y = e.clientY + OFFSET;
    if (typeof window !== 'undefined') {
      if (x + TOOLTIP_W > window.innerWidth) x = e.clientX - TOOLTIP_W - OFFSET;
      if (y + TOOLTIP_H > window.innerHeight) y = e.clientY - TOOLTIP_H - OFFSET;
    }
    setHoverPos({ x, y });
  };

  const open = (modified = false) => {
    if (!modified && hasTextSelection()) return;
    if (!selection?.handleRow(txn, modified)) onOpenDetail(txn);
  };

  // Enter or Space opens the row, like a button. Up/Down move between rows of
  // the same list, so a long statement can be walked without Tab-ing through
  // every row. Ignored while a key is held inside a nested control.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const list = e.currentTarget.closest('.pb-txn-stmt');
      if (!list) return;
      const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-pb-row]'));
      const i = rows.indexOf(e.currentTarget);
      const next = rows[e.key === 'ArrowDown' ? i + 1 : i - 1];
      if (next) { e.preventDefault(); next.focus(); }
    }
  };

  const titleText = txn.description.split('\n')[0] || (isAdjustment ? d.txn.balanceAdjustment : '');
  const restText = restParts.join(' · ');
  const hasSubtitle = categoryText !== '' || restText !== '';

  const tile = (
    <div className="pb-transaction-icon-tile" style={{
      width: 36, height: 36, borderRadius: '0.65rem', flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      backgroundColor: accentBg,
    }}>
      <TransactionIcon description={isAdjustment ? undefined : txn.description} fallback={<Icon size={16} style={{ color: accentColor }} />} />
    </div>
  );
  // The highlight marks sit one level inside the ellipsis elements, so the
  // AppShell truncation tooltip still finds them and the text is unchanged.
  const text = (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: '0.87rem', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {markHits(titleText, highlight)}
      </div>
      {/* Category · tag · date. The category part is its own span so the
          wide ledger, which gives the category a column of its own, can
          drop it here (CSS) instead of saying it twice. */}
      {hasSubtitle && (
        <div
          className={`pb-txn-srow-sub${restText === '' ? ' pb-txn-srow-sub-catonly' : ''}`}
          style={{ fontSize: '0.75rem', color: 'var(--ink-soft)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
        >
          {categoryText !== '' && (
            <span className="pb-txn-srow-subcat">{markHits(categoryText, highlight)}{restText !== '' ? ' · ' : ''}</span>
          )}
          {markHits(restText, highlight)}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="txn-row-interactive"
      data-batch-selected={selected || undefined}
      style={{ borderBottom: '1px solid var(--line)' }}
    >
    <div
      onClick={event => open(isBatchSelectionClick(event))}
      aria-pressed={keyboard && selectable && selection?.active ? Boolean(selected) : undefined}
      role={keyboard ? 'button' : undefined}
      tabIndex={keyboard ? 0 : undefined}
      onKeyDown={keyboard ? onKeyDown : undefined}
      data-pb-row={keyboard ? '' : undefined}
      className={ledger ? `pb-txn-srow-main${lensAccount ? ' pb-txn-srow-lens' : ''}` : undefined}
      style={ledger ? { cursor: 'pointer' } : {
        display: 'flex', alignItems: 'center', gap: '0.85rem',
        padding: '0.85rem 1.5rem',
        cursor: 'pointer',
      }}
    >
      {ledger ? <div className="pb-txn-srow-lead">{tile}{text}</div> : <>{tile}{text}</>}
      {/* Ledger only, shown only on the widest statement: the category with
          its colour dot (identity only - the label says it in words).
          Category names are USER DATA; income literals are translated. */}
      {ledger && (
        <div className="pb-txn-srow-cat">
          <span className="pb-txn-srow-catdot" aria-hidden="true" style={{ backgroundColor: isAdjustment || uncategorised ? 'var(--ink-faint)' : accentColor }} />
          <span>{markHits(categoryText, highlight)}</span>
        </div>
      )}
      {/* Ledger only, and shown only once the statement is wide enough: the
          account the record belongs to. Names are USER DATA. Hidden under the
          lens, where every row is the same account. */}
      {ledger && !lensAccount && (
        <div className="pb-txn-srow-acct">
          <RowAccountIcon size={13} aria-hidden="true" />
          <span>{accountName}</span>
        </div>
      )}
      {/* stopPropagation: the row opens the detail modal, so without it a tap
          here would expand the balances AND open the modal over them. */}
      <div
        className={ledger ? 'pb-txn-srow-money' : undefined}
        style={{ textAlign: 'right', flexShrink: 0, cursor: 'pointer' }}
        onClick={canHover || !balancesVisible ? undefined : (e) => {
          if (selection && (selection.active || isBatchSelectionClick(e))) return;
          e.stopPropagation();
          if (!hasTextSelection()) setExpanded((v) => !v);
        }}
        onMouseEnter={balancesVisible && canHover ? updateHoverPos : undefined}
        onMouseMove={balancesVisible && canHover ? updateHoverPos : undefined}
        onMouseLeave={canHover ? () => setHoverPos(null) : undefined}
      >
        <div className="font-mono-tab" style={{ fontSize: '0.87rem', fontWeight: 600, color: amountColor, whiteSpace: 'nowrap' }}>
          {amountVisible ? <>{amountPrefix}<RollingAmount value={formatCurrency(txn.amount)} /></> : <span className="pb-partner-censored" aria-label={d.partner.censored}>—</span>}
        </div>
        {/* Account lens: this account's own running balance, above the
            unchanged total line. */}
        {balancesVisible && lensAccount && (
          <div className="pb-txn-srow-lensbal" style={{ fontSize: '0.72rem', color: 'var(--ink)', whiteSpace: 'nowrap', marginTop: 1 }}>
            {/* The gap is the name's own margin: a space inside the clipped
                inline-block was swallowed ("Ally Savings$15,675.72"). A card
                reads as owed, like the rest of its statement. */}
            {!shadow && (
              <>
                <span className="pb-txn-srow-lensname">{lensAccount.name}</span>
                <BalanceFigure value={balancesAfter[lensAccount.id] ?? 0} owed={lensAccount.kind === 'credit'} className="pb-txn-srow-lensfig" />
              </>
            )}
          </div>
        )}
        <div className={`font-mono-tab${ledger ? ' pb-txn-srow-balline' : ''}`} style={{ fontSize: '0.72rem', color: 'var(--ink-soft)', whiteSpace: 'nowrap', marginTop: 1 }}>
          {balancesVisible ? <RollingMoneyText value={t(d.txn.balanceAfter, { amount: formatCurrency(totalBalanceAfter) })} />
            : <span aria-label={d.partner.censored}>—</span>}
        </div>
        {/* The same figure without the "Bal" prefix, for the ledger's
            "Balance after" column (one or the other is displayed). */}
        {ledger && (
          <div className="font-mono-tab pb-txn-srow-balcell">{balancesVisible ? <RollingAmount value={formatCurrency(totalBalanceAfter)} /> : <span aria-label={d.partner.censored}>—</span>}</div>
        )}
      </div>

      </div>

      {/* Same 0fr -> 1fr technique as .collapsible-rows elsewhere. Hibernated
          accounts are listed too: a historical row may reference one, and
          hiding it would leave an unexplained figure. */}
      {balancesVisible && <div
        style={{
          display: 'grid',
          gridTemplateRows: expanded ? '1fr' : '0fr',
          transition: 'grid-template-rows 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        <div style={{ overflow: 'hidden', minHeight: 0 }}>
          {/* In the ledger the padding follows the rows' own (narrower on a
              phone), from CSS; the import preview keeps its 1.5rem. */}
          <div
            className={ledger ? 'pb-txn-srow-break' : undefined}
            style={{ padding: ledger ? undefined : '0 1.5rem 0.8rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}
          >
            {nonZeroAccounts.length === 0 && (
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-soft)' }}>{d.txn.noAccountBalances}</div>
            )}
            {nonZeroAccounts.map((a) => (
              <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.75rem' }}>
                <span style={{ color: 'var(--ink-soft)' }}>{a.name}</span>
                <span className="font-mono-tab" style={{ color: 'var(--ink)', fontWeight: 600 }}>
                  <RollingAmount value={formatCurrency(balancesAfter[a.id] ?? 0)} />
                </span>
              </div>
            ))}
            {balancesVisible && lensAccount && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.75rem', borderTop: '1px solid var(--line)', paddingTop: '0.3rem' }}>
                <span style={{ color: 'var(--ink-soft)' }}>{d.ux.transactions.total}</span>
                <span className="font-mono-tab" style={{ color: 'var(--ink)', fontWeight: 600 }}><RollingAmount value={formatCurrency(totalBalanceAfter)} /></span>
              </div>
            )}
          </div>
        </div>
      </div>}

      {balancesVisible && hoverPos && (
        <div
          style={{
            position: 'fixed', left: hoverPos.x, top: hoverPos.y, zIndex: 100, pointerEvents: 'none',
            backgroundColor: 'var(--mist)', border: '1px solid var(--line)', borderRadius: '0.6rem',
            padding: '0.55rem 0.75rem', boxShadow: 'var(--shadow)', minWidth: 150,
          }}
        >
          {/* Account NAMES are USER DATA and are never translated - unlike the
              old fixed Checking/Cash pair, which came from the dictionary.
              Closed accounts still appear here: a historical row references
              one, and hiding it would leave an unexplained figure. */}
          {nonZeroAccounts.length === 0 && (
            <div style={{ fontSize: '0.72rem', color: 'var(--ink-soft)' }}>{d.txn.noAccountBalances}</div>
          )}
          {nonZeroAccounts.map((a, i) => (
            <div
              key={a.id}
              style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.72rem', marginTop: i === 0 ? 0 : 4 }}
            >
              <span style={{ color: 'var(--ink-soft)' }}>{a.name}</span>
              <span className="font-mono-tab" style={{ color: 'var(--ink)', fontWeight: 600 }}>
                <RollingAmount value={formatCurrency(balancesAfter[a.id] ?? 0)} />
              </span>
            </div>
          ))}
          {balancesVisible && lensAccount && (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.72rem', marginTop: 6, paddingTop: 5, borderTop: '1px solid var(--line)' }}>
              <span style={{ color: 'var(--ink-soft)' }}>{d.ux.transactions.total}</span>
              <span className="font-mono-tab" style={{ color: 'var(--ink)', fontWeight: 600 }}><RollingAmount value={formatCurrency(totalBalanceAfter)} /></span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
