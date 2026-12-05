'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownRight, ArrowUpRight, CalendarCheck } from 'lucide-react';
import { chargeNextRecurringAction, skipNextRecurringAction, type SkipNextRecurringResult } from '@/lib/actions/pebble';
import { callMutation } from '@/lib/actions/callAction';
import type { FailureKind } from '@/lib/actions/failureKind';
import { useQuietSync } from '@/components/offline/QuietSyncProvider';
import { quietSyncIsPaused } from '@/lib/offline/quietSync';
import { ActionError } from '@/components/shared/ActionError';
import { CloseSoon } from '@/components/shared/CloseSoon';
import { ModalCloseButton } from '@/components/shared/ModalCloseButton';
import { ModalFrame } from '@/components/shared/ModalFrame';
import { LoadingOverlay } from '@/components/shared/Spinner';
import { formatCurrency, formatDate } from '@/lib/format';
import { expandScheduledText } from '@/lib/recurring/textShortcuts';
import { descriptionTitle } from '@/lib/transactionDescription';
import { translateActionError } from '@/lib/i18n/actionErrors';
import { useTranslation } from '@/lib/i18n/useTranslation';
import type { ChargeNextPlan } from '@/lib/recurring/chargeNext';
import type { RecurringRule } from '@/types';

type Outcome = Extract<SkipNextRecurringResult, { ok: true }>;

interface ChargeNextDialogProps {
  rule: RecurringRule;
  /** The plan the person is being shown. Frozen when the dialog opens: the
      occurrence confirmed here is the one sent as expectedOccurrence. */
  plan: ChargeNextPlan;
  mode: 'charge' | 'skip';
  onClose: () => void;
  /** Called once the server confirms, before the dialog closes. */
  onComplete: (rule: RecurringRule, result: Outcome, mode: 'charge' | 'skip') => void;
}

/** Review the exact occurrence before recording or skipping it. */
export function ChargeNextDialog({ rule, plan, mode, onClose, onComplete }: ChargeNextDialogProps) {
  const { d, t, locale } = useTranslation();
  const router = useRouter();
  const { refreshAfterSave } = useQuietSync();
  const x = rule.kind === 'income' ? { ...d.ux.scheduled, ...d.ux.scheduled.incomeCharge } : d.ux.scheduled;
  const skipping = mode === 'skip';
  const [textDateBasis, setTextDateBasis] = useState<'processed' | 'scheduled' | null>(null);
  const needsTextDateChoice = !skipping && plan.early && expandScheduledText(rule.description, plan.transactionDate) !== rule.description;
  const [descriptionOverride, setDescriptionOverride] = useState<string | undefined>();
  const [transactionDate, setTransactionDate] = useState<string>(plan.transactionDate);
  const defaultDescription = expandScheduledText(rule.description, textDateBasis === 'scheduled' ? plan.occurrenceDate : transactionDate || plan.transactionDate);
  const description = descriptionOverride ?? defaultDescription;
  const invalid = !skipping && (!transactionDate || (descriptionOverride !== undefined && !descriptionOverride.trim()));
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<FailureKind | undefined>(undefined);

  const isIncome = rule.kind === 'income';
  const KindIcon = isIncome ? ArrowUpRight : ArrowDownRight;
  const title = descriptionTitle(rule.description);
  const occurrence = formatDate(plan.occurrenceDate, locale);

  const confirm = async () => {
    if (saving || done || invalid || (needsTextDateChoice && !textDateBasis && descriptionOverride === undefined)) return;
    setSaving(true);
    setError(null);
    const deferPageRefresh = quietSyncIsPaused();
    const occurrence = { id: rule.id, expectedOccurrence: plan.occurrenceDate, deferPageRefresh };
    const result = skipping ? await callMutation(skipNextRecurringAction, occurrence)
      : await callMutation(chargeNextRecurringAction, {
        ...occurrence,
        textDateBasis: textDateBasis ?? 'processed',
        expectedTransactionDate: plan.transactionDate,
        descriptionOverride,
        transactionDateOverride: transactionDate === plan.transactionDate ? undefined : transactionDate,
      });
    if (result.ok) await refreshAfterSave(skipping ? 'schedule' : 'transaction', { refreshCurrent: deferPageRefresh });
    setSaving(false);
    if (!result.ok) {
      const code = (result as { code?: string }).code;
      const stale = !code && result.kind === 'validation';
      setError(stale ? (skipping ? x.skip.stale : x.chargeStale) : translateActionError(d, locale, result));
      setErrorKind(result.kind);
      // A stale request writes nothing, so nothing revalidated: the
      // cards behind this dialog still show the old Next line. Fetch the
      // current schedules so they are right when the dialog is closed.
      if (stale && !quietSyncIsPaused()) router.refresh();
      return;
    }
    onComplete(rule, result, mode);
    setDone(true);
  };

  return (
    <ModalFrame onClose={onClose} busy={saving} labelledBy="charge-next-title" maxWidth={440}>
      {(close) => (
        <>
          {done && !saving && <CloseSoon close={close} />}
          {saving && <LoadingOverlay label={skipping ? x.skip.saving : x.chargeOverlay} />}

          <div className="pb-modal-head">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 id="charge-next-title" className="font-display" style={{ fontSize: '1.2rem', fontWeight: 600 }}>{skipping ? x.skip.title : x.chargeTitle}</h2>
              <ModalCloseButton onClick={close} disabled={saving} />
            </div>
          </div>

          <div className="pb-modal-body themed-scroll">
            <div className="pb-sched-charge-rule">
              <span className={`pb-sched-chip ${isIncome ? 'is-in' : 'is-out'}`} aria-hidden="true">
                <KindIcon size={18} strokeWidth={2.25} />
              </span>
              <div className="pb-sched-charge-who">
                {/* rule.description is USER DATA - rendered as stored. */}
                <span className="pb-sched-row-title">{title}</span>
                <span className="font-mono-tab pb-sched-charge-amt" style={{ color: isIncome ? 'var(--income)' : 'var(--expense)' }}>
                  {formatCurrency(rule.amount)}
                </span>
              </div>
            </div>

            {!skipping && <p className="pb-sched-charge-intro">{x.chargeIntro}</p>}

            <div className="pb-sched-charge-facts">
              <p className="pb-sched-charge-what pb-tnum">
                <CalendarCheck size={15} aria-hidden="true" />{t(skipping ? x.skip.what : x.chargeWhat, { date: occurrence })}
              </p>
              <p className="pb-tnum">
                {plan.nextAfter && !plan.finishesRule
                  ? t(skipping ? x.skip.next : x.chargeThenNext, { date: formatDate(plan.nextAfter, locale) })
                  : skipping ? x.skip.last : x.chargeLast}
              </p>
            </div>
            {needsTextDateChoice && <fieldset className="pb-sched-shortcut-options" disabled={saving}>
              <legend>{x.shortcutDateQuestion}</legend>
              {(['processed', 'scheduled'] as const).map(basis => {
                const date = basis === 'processed' ? transactionDate || plan.transactionDate : plan.occurrenceDate;
                return <label key={basis}>
                  <input type="radio" name="shortcut-date" value={basis} checked={textDateBasis === basis} onChange={() => { setTextDateBasis(basis); setDescriptionOverride(undefined); }} />
                  <strong>{basis === 'processed' ? x.shortcutDateToday : x.shortcutDateScheduled} · {formatDate(date, locale)}</strong>
                  <span className="pb-sched-shortcut-text">{expandScheduledText(rule.description, date)}</span>
                </label>;
              })}
              <p>{x.shortcutDateNote}</p>
            </fieldset>}

            {!skipping && <fieldset className="pb-sched-shortcut-options" disabled={saving || done}>
              <legend>{locale === 'zh' ? '仅编辑本次交易' : 'This transaction only'}</legend>
              <label>
                <span>{locale === 'zh' ? '描述' : 'Description'}</span>
                <textarea rows={3} maxLength={2000} value={description}
                  onChange={event => setDescriptionOverride(event.target.value)} />
              </label>
              <label>
                <span>{locale === 'zh' ? '入账日期' : 'Transaction date'}</span>
                <input type="date" value={transactionDate} onChange={event => setTransactionDate(event.target.value)} />
              </label>
            </fieldset>}
          </div>

          <div className="pb-modal-foot">
            <ActionError message={error} kind={errorKind} onRetry={() => void confirm()} busy={saving} />
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={close} disabled={saving} className="pill pb-sched-charge-btn">{x.chargeCancel}</button>
              <button type="button" onClick={() => void confirm()} disabled={saving || done || invalid || (needsTextDateChoice && !textDateBasis && descriptionOverride === undefined)} className="btn-primary pb-sched-charge-btn" style={{ opacity: saving ? 0.6 : 1 }}>
                {skipping ? (saving ? x.skip.saving : x.skip.confirm) : (saving ? x.chargeCharging : x.chargeConfirm)}
              </button>
            </div>
          </div>
        </>
      )}
    </ModalFrame>
  );
}
