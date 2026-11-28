'use client';

import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { formatCurrency, formatDate } from '@/lib/format';
import { callMutation } from '@/lib/actions/callAction';
import { replaceTransactionTextAction } from '@/lib/actions/pebble';
import { translateActionError } from '@/lib/i18n/actionErrors';
import { useQuietSync } from '@/components/offline/QuietSyncProvider';
import { SegmentedControl } from '@/components/kit/SegmentedControl';
import {
  MAX_FIND_LENGTH, MAX_REPLACEMENT_LENGTH, replaceInDescription, validReplaceInput, type ReplaceScope,
} from '@/lib/descriptionReplace';
import { parseDescription } from '@/lib/transactionDescription';
import type { Transaction } from '@/types';

interface Review {
  key: string;
  excluded: Set<string>;
  confirming: boolean;
  error: string | null;
  done: { changed: number; skipped: number } | null;
}
const FRESH = { excluded: new Set<string>(), confirming: false, error: null, done: null };

/** Rows drawn in the preview; every selected match is still changed. */
const MAX_PREVIEW_ROWS = 150;

interface Props {
  /** What is typed in the search field: the text to find. */
  find: string;
  transactions: Transaction[];
  loadState: 'idle' | 'loading' | 'ready' | 'error';
  loadError: string | null;
  /** Quiet Sync is paused: the ledger cannot be loaded or changed right now. */
  paused: boolean;
  showAmounts: boolean;
  onBusy: (busy: boolean) => void;
  /** Called after rows changed, so the palette reloads what it searches. */
  onApplied: () => void;
}

const escapeForRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every occurrence of `find` in `text` wrapped in <mark> (display only). */
function marked(text: string, find: string, matchCase: boolean): React.ReactNode {
  if (!find) return text;
  const parts = text.split(new RegExp(`(${escapeForRegExp(find)})`, matchCase ? 'g' : 'gi'));
  return parts.map((part, i) => (i % 2 === 1 ? <mark key={i} className="pb-shell-mark">{part}</mark> : part));
}

/**
 * Find & replace inside the search bar: the search field is "Find", this adds
 * "Replace with", where to look (titles, descriptions or both), a before →
 * after preview of every transaction that would change, a checkbox on each,
 * and a confirm step. Nothing is written until the second press. The text is
 * recomputed on the server from what is stored then, with the same function
 * that draws this preview (descriptionReplace.ts).
 */
export function FindReplacePanel({ find, transactions, loadState, loadError, paused, showAmounts, onBusy, onApplied }: Props) {
  const { d, t, locale } = useTranslation();
  const { refreshAfterSave } = useQuietSync();
  const x = d.ux.shell.replace;
  const [replacement, setReplacement] = useState('');
  const [scope, setScope] = useState<ReplaceScope>('both');
  const [matchCase, setMatchCase] = useState(false);
  const [busy, setBusy] = useState(false);
  // The review (unchecked rows, the confirm step, any message) belongs to one
  // search + replacement + options. When any of them changes the review is
  // simply a fresh one: derived from the key, not reset by an effect.
  const key = JSON.stringify([find, replacement, scope, matchCase]);
  const [state, setState] = useState<Review>({ key, ...FRESH });
  const review = state.key === key ? state : { key, ...FRESH };
  const { excluded, confirming, error, done } = review;
  const update = (patch: Partial<Omit<Review, 'key'>>) => setState({ ...review, ...patch });

  const ready = find.length > 0 && validReplaceInput(find, replacement);
  const { matches, emptyTitle, tooLong } = useMemo(() => {
    const out: { txn: Transaction; next: string; count: number }[] = [];
    let empty = 0, long = 0;
    if (!ready) return { matches: out, emptyTitle: 0, tooLong: 0 };
    for (const txn of transactions) {
      const result = replaceInDescription(txn.description, find, replacement, { scope, matchCase });
      if (result.kind === 'change') out.push({ txn, next: result.next, count: result.count });
      else if (result.kind === 'emptyTitle') empty++;
      else if (result.kind === 'tooLong') long++;
    }
    return { matches: out, emptyTitle: empty, tooLong: long };
  }, [transactions, find, replacement, scope, matchCase, ready]);

  const chosen = matches.filter((m) => !excluded.has(m.txn.id));
  const setExcluded = (next: Set<string>) => update({ excluded: next, confirming: false });
  const toggle = (id: string) => {
    const next = new Set(excluded);
    if (next.has(id)) next.delete(id); else next.add(id);
    setExcluded(next);
  };
  const allChosen = chosen.length === matches.length && matches.length > 0;

  const apply = async () => {
    if (busy || chosen.length === 0) return;
    if (!confirming) { update({ confirming: true }); return; }
    setBusy(true); onBusy(true); update({ error: null });
    const result = await callMutation(replaceTransactionTextAction, {
      find, replacement, scope, matchCase,
      expenseIds: chosen.filter((m) => m.txn.type === 'expense').map((m) => m.txn.id),
      incomeIds: chosen.filter((m) => m.txn.type === 'income').map((m) => m.txn.id),
    });
    setBusy(false); onBusy(false);
    if (!result.ok) { update({ confirming: false, error: translateActionError(d, locale, result) }); return; }
    update({ confirming: false, done: { changed: result.changed, skipped: result.skipped } });
    onApplied();
    void refreshAfterSave('transaction', { refreshCurrent: false });
  };

  const status = !find ? x.enterFind
    : !ready ? t(x.tooLongInput, { max: MAX_FIND_LENGTH })
    : loadState === 'loading' || loadState === 'idle' ? (paused ? d.ux.offline.quietSync.needsLive : d.palette.searching)
    : loadState === 'error' ? (loadError ?? d.palette.searchFailed)
    : matches.length === 0 ? (scope === 'title' ? x.noMatchTitle : scope === 'description' ? x.noMatchDescription : x.noMatchBoth)
    : '';

  return (
    <div className="pb-fr">
      <div className="pb-fr-fields">
        <label className="pb-fr-label" htmlFor="pb-fr-with">{x.withLabel}</label>
        <input id="pb-fr-with" className="pb-fr-input" value={replacement} maxLength={MAX_REPLACEMENT_LENGTH}
          onChange={(e) => setReplacement(e.target.value.replace(/[\r\n]+/g, ' '))}
          placeholder={x.withPlaceholder} autoComplete="off" spellCheck={false} />
        <div className="pb-fr-options">
          <SegmentedControl
            options={[
              { value: 'both', label: x.scopeBoth },
              { value: 'title', label: x.scopeTitles },
              { value: 'description', label: x.scopeDescriptions },
            ]}
            value={scope} onChange={(v) => setScope(v as ReplaceScope)} ariaLabel={x.scopeLabel}
          />
          <label className="pb-fr-check">
            <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
            {x.matchCase}
          </label>
        </div>
      </div>

      {status && <p role="status" className="pb-shell-pal-status">{status}</p>}
      {done && (
        <p role="status" className="pb-fr-done">
          {t(done.changed === 1 ? x.doneOne : x.done, { count: done.changed })}
          {done.skipped > 0 && ` ${t(x.doneSkipped, { count: done.skipped })}`}
        </p>
      )}
      {error && <p role="alert" className="pb-shell-pal-status pb-shell-pal-status-err">{error}</p>}

      {matches.length > 0 && (
        <>
          <div className="pb-fr-bar">
            <label className="pb-fr-check">
              <input type="checkbox" checked={allChosen}
                onChange={() => setExcluded(allChosen ? new Set(matches.map((m) => m.txn.id)) : new Set())} />
              {t(matches.length === 1 ? x.matchesOne : x.matches, { count: matches.length })}
            </label>
            <span className="pb-fr-note">
              {emptyTitle > 0 && t(x.skippedEmptyTitle, { count: emptyTitle })}
              {emptyTitle > 0 && tooLong > 0 && ' '}
              {tooLong > 0 && t(x.skippedTooLong, { count: tooLong })}
            </span>
          </div>
          <ul className="pb-fr-list">
            {matches.slice(0, MAX_PREVIEW_ROWS).map(({ txn, next }) => {
              const before = parseDescription(txn.description);
              const after = parseDescription(next);
              const titleChanged = before.title !== after.title;
              const descChanged = before.description !== after.description;
              const on = !excluded.has(txn.id);
              return (
                <li key={txn.id}>
                  <label className={`pb-fr-row${on ? '' : ' is-off'}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(txn.id)} />
                    <span className="pb-fr-text">
                      <span className="pb-fr-meta">
                        <span className="pb-tnum">{formatDate(txn.date, locale)}</span>
                        {showAmounts && <> · <span className="font-mono-tab">{(txn.amount > 0 ? '+' : '') + formatCurrency(txn.amount)}</span></>}
                      </span>
                      {titleChanged && (
                        <span className="pb-fr-diff">
                          <span className="pb-fr-before">{marked(before.title, find, matchCase)}</span>
                          <ArrowRight size={12} aria-hidden="true" />
                          <span className="pb-fr-after">{after.title}</span>
                        </span>
                      )}
                      {descChanged && (
                        <span className="pb-fr-diff pb-fr-diff-desc">
                          <span className="pb-fr-before">{marked(before.description, find, matchCase)}</span>
                          <ArrowRight size={12} aria-hidden="true" />
                          <span className="pb-fr-after">{after.description || x.emptied}</span>
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {matches.length > MAX_PREVIEW_ROWS && (
            <p className="pb-fr-note pb-fr-more">{t(x.showingFirst, { shown: MAX_PREVIEW_ROWS, count: matches.length })}</p>
          )}
          <div className="pb-fr-actions">
            <button type="button" className={confirming ? 'btn-primary pb-fr-confirm' : 'btn-primary'} onClick={apply}
              disabled={busy || chosen.length === 0}>
              {busy ? x.applying
                : t(confirming ? (chosen.length === 1 ? x.confirmOne : x.confirm) : (chosen.length === 1 ? x.applyOne : x.apply), { count: chosen.length })}
            </button>
            {confirming && !busy && <button type="button" className="pill" onClick={() => update({ confirming: false })}>{x.cancel}</button>}
          </div>
        </>
      )}
    </div>
  );
}
