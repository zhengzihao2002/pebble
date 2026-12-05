import { Check } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { GoalDismissButton } from './GoalDismissButton';

export function GoalReachedActions({ name, onRecord, onDismiss }: {
  name: string;
  onRecord?: () => void;
  onDismiss?: () => void;
}) {
  const { d } = useTranslation();
  return (
    <div className="pb-goal-complete">
      <span className="pb-goal-done"><Check size={15} aria-hidden="true" />{d.goalCard.goalReached}</span>
      {(onRecord || onDismiss) && (
        <div className="pb-goal-complete-actions">
          {onRecord && <button type="button" className="pill pb-goal-record" onClick={onRecord}>{d.addTxn.title}</button>}
          {onDismiss && <GoalDismissButton name={name} onClick={onDismiss} />}
        </div>
      )}
    </div>
  );
}
